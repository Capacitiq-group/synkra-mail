package krypto

// argon_test.go — fix-list item 18: timing parity + concurrency cap.

import (
	"context"
	"sync/atomic"
	"testing"
	"time"
)

func TestBurnArgonTakesComparableTime(t *testing.T) {
	start := time.Now()
	BurnArgon()
	burn := time.Since(start)
	start2 := time.Now()
	_ = VerifyPassword(HashPassword("some-password"), "wrong")
	real := time.Since(start2)
	// The dummy run must be in the same ballpark (within 4x) — a much
	// faster unknown-account reply would leak account existence.
	if burn < real/4 || burn > real*4+50*time.Millisecond {
		t.Fatalf("timing leak: burn=%v verify=%v", burn, real)
	}
	if burn < 10*time.Millisecond {
		t.Fatalf("burn too cheap (%v) — not argon2 work", burn)
	}
}

func TestArgonSlotCap(t *testing.T) {
	var running, peak int32
	done := make(chan struct{})
	for i := 0; i < 8; i++ {
		go func() {
			release, err := AcquireArgonSlot(context.Background())
			if err != nil {
				t.Error(err)
				done <- struct{}{}
				return
			}
			n := atomic.AddInt32(&running, 1)
			for {
				old := atomic.LoadInt32(&peak)
				if n <= old || atomic.CompareAndSwapInt32(&peak, old, n) {
					break
				}
			}
			time.Sleep(20 * time.Millisecond)
			atomic.AddInt32(&running, -1)
			release()
			done <- struct{}{}
		}()
	}
	for i := 0; i < 8; i++ {
		<-done
	}
	if peak > 16 {
		t.Fatalf("peak concurrent argon2 = %d, cap 16", peak)
	}
}
