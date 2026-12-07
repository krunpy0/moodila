package push

import (
	"bytes"
	"crypto/ecdh"
	"crypto/rand"
	"encoding/base64"
	"errors"
	"sync"
	"testing"
)

func TestGenerateAndParseVAPIDKeys(t *testing.T) {
	kp, err := GenerateVAPIDKeys()
	if err != nil {
		t.Fatalf("GenerateVAPIDKeys: %v", err)
	}
	if kp.PublicKey == "" || kp.PrivateKey == "" {
		t.Fatalf("expected non-empty VAPID keypair, got %+v", kp)
	}

	priv, err := ParseVAPIDKeys(kp.PublicKey, kp.PrivateKey)
	if err != nil {
		t.Fatalf("ParseVAPIDKeys: %v", err)
	}
	if priv == nil || priv.D == nil || priv.X == nil || priv.Y == nil {
		t.Fatalf("expected populated ecdsa.PrivateKey, got %+v", priv)
	}

	if _, err := ParseVAPIDKeys("not-a-valid-key", kp.PrivateKey); err == nil {
		t.Fatal("expected error for invalid public key")
	}
}

func TestEncryptAES128GCM_DoesNotMutatePayload(t *testing.T) {
	peerKey, err := ecdh.P256().GenerateKey(rand.Reader)
	if err != nil {
		t.Fatalf("generate peer key: %v", err)
	}
	peerP256dh := base64.RawURLEncoding.EncodeToString(peerKey.PublicKey().Bytes())

	authBytes := make([]byte, 16)
	if _, err := rand.Read(authBytes); err != nil {
		t.Fatalf("generate auth secret: %v", err)
	}
	peerAuth := base64.RawURLEncoding.EncodeToString(authBytes)

	orig := []byte(`{"title":"Moodila","body":"Test notification"}`)
	// Allocate extra capacity so an in-place append(payload, 0x02) would mutate the backing array.
	payload := make([]byte, len(orig), len(orig)+16)
	copy(payload, orig)

	ciphertext, err := encryptAES128GCM(payload, peerP256dh, peerAuth)
	if err != nil {
		t.Fatalf("encryptAES128GCM: %v", err)
	}
	if len(ciphertext) == 0 {
		t.Fatal("expected non-empty ciphertext")
	}
	if !bytes.Equal(payload, orig) {
		t.Fatalf("payload was mutated: got %q, want %q", payload, orig)
	}
	for i, b := range payload[len(orig):cap(payload)] {
		if b != 0 {
			t.Fatalf("payload spare capacity mutated at offset %d: got 0x%02x, want 0x00", i, b)
		}
	}

	// Concurrent encryption sharing the same payload slice with spare capacity must be race-free.
	var wg sync.WaitGroup
	errs := make(chan error, 16)
	for i := 0; i < 16; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			ct, err := encryptAES128GCM(payload, peerP256dh, peerAuth)
			if err != nil {
				errs <- err
				return
			}
			if len(ct) == 0 {
				errs <- errors.New("empty ciphertext")
			}
		}()
	}
	wg.Wait()
	close(errs)

	for err := range errs {
		if err != nil {
			t.Fatalf("concurrent encryptAES128GCM failed: %v", err)
		}
	}
	for i, b := range payload[len(orig):cap(payload)] {
		if b != 0 {
			t.Fatalf("payload spare capacity mutated after concurrent calls at offset %d: got 0x%02x", i, b)
		}
	}
}
