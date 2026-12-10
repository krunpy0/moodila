// Command wanproxy is a lightweight Layer-4 TCP WAN link emulator for load testing.
// It runs on the load-generator CPU set so network delay and client bandwidth shaping
// do not consume the target API/database CPU budget, while keeping real TCP sockets
// and HTTP streams open against the server for realistic WAN durations.
package main

import (
	"context"
	"errors"
	"flag"
	"io"
	"log"
	"math/rand/v2"
	"net"
	"os"
	"os/signal"
	"strconv"
	"sync"
	"syscall"
	"time"
)

type Config struct {
	ListenAddr string
	TargetAddr string
	RTT        time.Duration
	Jitter     time.Duration
	UpMbps     float64
	DownMbps   float64
	ServerMbps float64
}

type rateGate struct {
	mu          sync.Mutex
	bytesPerSec float64
	nextFree    time.Time
}

func newRateGate(mbps float64) *rateGate {
	if mbps <= 0 {
		return nil
	}
	return &rateGate{bytesPerSec: mbps * 1_000_000 / 8}
}

func (g *rateGate) wait(ctx context.Context, n int) error {
	if g == nil || n <= 0 {
		return nil
	}
	dur := time.Duration(float64(n) / g.bytesPerSec * float64(time.Second))
	g.mu.Lock()
	now := time.Now()
	start := g.nextFree
	if start.Before(now) {
		start = now
	}
	finish := start.Add(dur)
	g.nextFree = finish
	g.mu.Unlock()

	waitDur := time.Until(finish)
	if waitDur <= 0 {
		return nil
	}
	timer := time.NewTimer(waitDur)
	defer timer.Stop()
	select {
	case <-ctx.Done():
		return ctx.Err()
	case <-timer.C:
		return nil
	}
}

type frame struct {
	data      []byte
	deliverAt time.Time
}

var chunkPool = sync.Pool{
	New: func() any {
		b := make([]byte, 16*1024)
		return &b
	},
}

type Proxy struct {
	cfg        Config
	serverGate *rateGate
}

func NewProxy(cfg Config) *Proxy {
	return &Proxy{
		cfg:        cfg,
		serverGate: newRateGate(cfg.ServerMbps),
	}
}

func (p *Proxy) Serve(ctx context.Context, ln net.Listener) error {
	var wg sync.WaitGroup
	go func() {
		<-ctx.Done()
		_ = ln.Close()
	}()

	for {
		clientConn, err := ln.Accept()
		if err != nil {
			if ctx.Err() != nil || errors.Is(err, net.ErrClosed) {
				break
			}
			continue
		}
		wg.Add(1)
		go func(c net.Conn) {
			defer wg.Done()
			p.handleConn(ctx, c)
		}(clientConn)
	}
	wg.Wait()
	return nil
}

func setNoDelay(c net.Conn) {
	if tc, ok := c.(*net.TCPConn); ok {
		_ = tc.SetNoDelay(true)
	}
}

func closeWrite(c net.Conn) {
	if tc, ok := c.(*net.TCPConn); ok {
		_ = tc.CloseWrite()
	}
}

func (p *Proxy) handleConn(ctx context.Context, clientConn net.Conn) {
	defer clientConn.Close()
	setNoDelay(clientConn)

	dialer := net.Dialer{Timeout: 10 * time.Second}
	targetConn, err := dialer.DialContext(ctx, "tcp", p.cfg.TargetAddr)
	if err != nil {
		return
	}
	defer targetConn.Close()
	setNoDelay(targetConn)

	connCtx, cancel := context.WithCancel(ctx)
	defer cancel()

	go func() {
		<-connCtx.Done()
		_ = clientConn.SetDeadline(time.Now())
		_ = targetConn.SetDeadline(time.Now())
	}()

	upGate := newRateGate(p.cfg.UpMbps)
	downGate := newRateGate(p.cfg.DownMbps)

	var wg sync.WaitGroup
	wg.Add(2)
	go func() {
		defer wg.Done()
		p.pipe(connCtx, clientConn, targetConn, upGate)
	}()
	go func() {
		defer wg.Done()
		p.pipe(connCtx, targetConn, clientConn, downGate)
	}()
	wg.Wait()
}

func (p *Proxy) sampleOneWayDelay(rng *rand.Rand) time.Duration {
	base := p.cfg.RTT / 2
	jitter := p.cfg.Jitter / 2
	if base <= 0 && jitter <= 0 {
		return 0
	}
	delay := base
	if jitter > 0 {
		offset := time.Duration(rng.Int64N(int64(jitter)*2+1)) - jitter
		delay += offset
	}
	if delay < 0 {
		return 0
	}
	return delay
}

func (p *Proxy) pipe(ctx context.Context, src, dst net.Conn, connGate *rateGate) {
	// Capacity 64 * 16 KiB = 1 MiB in-flight BDP per direction, preventing artificial
	// throughput stalls while still propagating TCP backpressure on slow links.
	ch := make(chan frame, 64)

	var writerWG sync.WaitGroup
	writerWG.Add(1)
	go func() {
		defer writerWG.Done()
		var timer *time.Timer
		defer func() {
			if timer != nil {
				timer.Stop()
			}
		}()

		for f := range ch {
			if waitDur := time.Until(f.deliverAt); waitDur > 0 {
				if timer == nil {
					timer = time.NewTimer(waitDur)
				} else {
					timer.Reset(waitDur)
				}
				select {
				case <-ctx.Done():
					recycleFrame(f.data)
					return
				case <-timer.C:
				}
			}
			_, err := dst.Write(f.data)
			recycleFrame(f.data)
			if err != nil {
				_ = src.SetReadDeadline(time.Now())
				return
			}
		}
		closeWrite(dst)
	}()

	rng := rand.New(rand.NewPCG(rand.Uint64(), rand.Uint64()))
	var lastRead time.Time
	var lastDeliver time.Time
	var flightDelay time.Duration

	bufPtr := chunkPool.Get().(*[]byte)
	readBuf := *bufPtr
	defer chunkPool.Put(bufPtr)

	for {
		n, err := src.Read(readBuf)
		if n > 0 {
			if werr := p.serverGate.wait(ctx, n); werr != nil {
				break
			}
			if werr := connGate.wait(ctx, n); werr != nil {
				break
			}

			now := time.Now()
			if lastRead.IsZero() || now.Sub(lastRead) > 2*time.Millisecond {
				flightDelay = p.sampleOneWayDelay(rng)
			}
			lastRead = now

			deliverAt := now.Add(flightDelay)
			if deliverAt.Before(lastDeliver) {
				deliverAt = lastDeliver
			}
			lastDeliver = deliverAt

			payload := allocFrame(n)
			copy(payload, readBuf[:n])

			select {
			case <-ctx.Done():
				recycleFrame(payload)
				close(ch)
				writerWG.Wait()
				return
			case ch <- frame{data: payload, deliverAt: deliverAt}:
			}
		}
		if err != nil {
			if !errors.Is(err, io.EOF) && ctx.Err() == nil {
				_ = dst.SetWriteDeadline(time.Now())
			}
			break
		}
	}

	close(ch)
	writerWG.Wait()
}

func allocFrame(n int) []byte {
	if n <= 16*1024 {
		p := chunkPool.Get().(*[]byte)
		return (*p)[:n]
	}
	return make([]byte, n)
}

func recycleFrame(b []byte) {
	if cap(b) == 16*1024 {
		full := b[:16*1024]
		chunkPool.Put(&full)
	}
}

func envOrString(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

func envOrFloat(key string, fallback float64) float64 {
	if v := os.Getenv(key); v != "" {
		if f, err := strconv.ParseFloat(v, 64); err == nil && f >= 0 {
			return f
		}
	}
	return fallback
}

func main() {
	listen := flag.String("listen", envOrString("WAN_LISTEN", ":8081"), "TCP address to listen on")
	target := flag.String("target", envOrString("WAN_TARGET", "127.0.0.1:8080"), "Upstream TCP address")
	rttMs := flag.Float64("rtt-ms", envOrFloat("WAN_RTT_MS", 45), "Base round-trip latency in milliseconds")
	jitterMs := flag.Float64("jitter-ms", envOrFloat("WAN_JITTER_MS", 15), "Round-trip jitter (+/- ms)")
	upMbps := flag.Float64("up-mbps", envOrFloat("WAN_UP_MBPS", 3), "Per-connection uplink bandwidth in Mbit/s (0=unlimited)")
	downMbps := flag.Float64("down-mbps", envOrFloat("WAN_DOWN_MBPS", 10), "Per-connection downlink bandwidth in Mbit/s (0=unlimited)")
	serverMbps := flag.Float64("server-mbps", envOrFloat("WAN_SERVER_MBPS", 100), "Aggregate server port bandwidth in Mbit/s (0=unlimited)")
	flag.Parse()

	cfg := Config{
		ListenAddr: *listen,
		TargetAddr: *target,
		RTT:        time.Duration(*rttMs * float64(time.Millisecond)),
		Jitter:     time.Duration(*jitterMs * float64(time.Millisecond)),
		UpMbps:     *upMbps,
		DownMbps:   *downMbps,
		ServerMbps: *serverMbps,
	}

	ln, err := net.Listen("tcp", cfg.ListenAddr)
	if err != nil {
		log.Fatalf("wanproxy listen %s: %v", cfg.ListenAddr, err)
	}
	log.Printf("wanproxy listening on %s -> %s (rtt=%v jitter=+/-%v up=%.1fMbps down=%.1fMbps server=%.1fMbps)",
		cfg.ListenAddr, cfg.TargetAddr, cfg.RTT, cfg.Jitter, cfg.UpMbps, cfg.DownMbps, cfg.ServerMbps)

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	proxy := NewProxy(cfg)
	if err := proxy.Serve(ctx, ln); err != nil {
		log.Fatalf("wanproxy error: %v", err)
	}
}
