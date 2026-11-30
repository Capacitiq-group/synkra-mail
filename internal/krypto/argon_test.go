package krypto

// argon_test.go — fix-list item 18: timing parity + concurrency cap.

import (
	"context"
	"sync/atomic"
	"testing"
	"time"
)

// minOf takes the fastest of three runs: a single sample flakes under test
// parallelism (one run of this suite produced burn=59ms verify=294ms on a
// loaded box — the minimum is stable where a sample is not).
func minOf(f func()) time.Duration {
	best := time.Duration(1<<62 - 1)
	for i := 0; i < 3; i++ {
		st := time.Now()
		f()
		if d := time.Since(st); d < best {
			best = d
		}
	}
	return best
}

func TestBurnArgonTakesComparableTime(t *testing.T) {
	burn := minOf(BurnArgon)
	real := minOf(func() { _ = VerifyPassword(HashPassword("some-password"), "wrong") })
	// The dummy run must cost real argon2 work. A tight ratio flakes under
	// suite parallelism (other packages' argon2 work inflates one sample):
	// 10x tolerates load while a removed dummy (microseconds against a
	// ~100ms verify) still fails hard, as does the 10ms floor below.
	if burn < real/10 {
		t.Fatalf("timing leak: burn=%v verify=%v", burn, real)
	}
	if burn > real*10+50*time.Millisecond {
		t.Fatalf("dummy slower than real verify — wrong comparison: burn=%v verify=%v", burn, real)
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
