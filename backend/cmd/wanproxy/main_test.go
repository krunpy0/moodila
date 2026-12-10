package main

import (
	"bytes"
	"context"
	"crypto/sha256"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"sync"
	"testing"
	"time"
)

func TestWANProxyLatencyBandwidthAndOrdering(t *testing.T) {
	payload := make([]byte, 128*1024)
	for i := range payload {
		payload[i] = byte((i*31 + 7) & 0xff)
	}
	wantHash := sha256.Sum256(payload)

	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/ping" {
			w.WriteHeader(http.StatusOK)
			_, _ = w.Write([]byte("pong"))
			return
		}
		body, err := io.ReadAll(r.Body)
		if err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write(body)
	}))
	defer upstream.Close()

	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	// 60ms RTT (+/- 10ms => minimum 50ms RTT), 4 Mbps downlink (~500 KB/s => 128 KiB takes ~262ms serialization + RTT).
	proxy := NewProxy(Config{
		ListenAddr: ln.Addr().String(),
		TargetAddr: upstream.Listener.Addr().String(),
		RTT:        60 * time.Millisecond,
		Jitter:     10 * time.Millisecond,
		UpMbps:     20,
		DownMbps:   4,
		ServerMbps: 50,
	})

	done := make(chan struct{})
	go func() {
		defer close(done)
		_ = proxy.Serve(ctx, ln)
	}()

	client := &http.Client{Timeout: 5 * time.Second}
	proxyURL := "http://" + ln.Addr().String()

	// Warm up persistent connection so Dial time does not double-count RTT.
	resp, err := client.Get(proxyURL + "/ping")
	if err != nil {
		t.Fatal(err)
	}
	_, _ = io.ReadAll(resp.Body)
	_ = resp.Body.Close()

	// 1. Verify RTT delay on small keep-alive HTTP round-trip.
	start := time.Now()
	resp, err = client.Get(proxyURL + "/ping")
	if err != nil {
		t.Fatal(err)
	}
	gotPing, _ := io.ReadAll(resp.Body)
	_ = resp.Body.Close()
	rttElapsed := time.Since(start)
	if string(gotPing) != "pong" {
		t.Fatalf("unexpected ping body: %q", gotPing)
	}
	if rttElapsed < 45*time.Millisecond {
		t.Fatalf("expected >=45ms WAN RTT delay, got %v", rttElapsed)
	}

	// 2. Verify bandwidth shaping + strict byte ordering across concurrent connections.
	const workers = 4
	var wg sync.WaitGroup
	errs := make(chan error, workers)
	for range workers {
		wg.Add(1)
		go func() {
			defer wg.Done()
			t0 := time.Now()
			r, err := client.Post(proxyURL+"/echo", "application/octet-stream", bytes.NewReader(payload))
			if err != nil {
				errs <- err
				return
			}
			echoed, err := io.ReadAll(r.Body)
			_ = r.Body.Close()
			if err != nil {
				errs <- err
				return
			}
			dur := time.Since(t0)
			if sha256.Sum256(echoed) != wantHash {
				t.Errorf("corrupted or reordered TCP stream")
				return
			}
			// 128 KiB = 1,048,576 bits at 4 Mbps = ~262ms downlink + ~50ms RTT.
			if dur < 220*time.Millisecond {
				t.Errorf("expected bandwidth throttling >=220ms for 128 KiB @ 4 Mbps, got %v", dur)
			}
		}()
	}
	wg.Wait()
	close(errs)
	for err := range errs {
		t.Fatal(err)
	}

	cancel()
	<-done
}
