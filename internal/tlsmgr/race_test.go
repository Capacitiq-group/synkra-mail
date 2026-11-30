package tlsmgr

import (
	"crypto/tls"
	"sync"
	"testing"
	"time"
)

// Fix-list v2 N16: handshakes (GetCertificate) and reloads (Load) touched
// certMod/keyMod without a shared lock — `go test -race` with a concurrent
// reload catches it. This test is the CI race-detector trigger.
func TestConcurrentHandshakeAndReload(t *testing.T) {
	dir := t.TempDir()
	certFile, keyFile := writeCert(t, dir, "test")
	e := For(certFile, keyFile)
	if err := e.Load(); err != nil {
		t.Fatalf("load: %v", err)
	}
	hello := &tls.ClientHelloInfo{}

	var wg sync.WaitGroup
	stop := make(chan struct{})
	for i := 0; i < 4; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for {
				select {
				case <-stop:
					return
				default:
					if _, err := e.GetCertificate(hello); err != nil {
						t.Errorf("GetCertificate: %v", err)
						return
					}
				}
			}
		}()
	}
	deadline := time.Now().Add(300 * time.Millisecond)
	for time.Now().Before(deadline) {
		if err := e.Reload(); err != nil {
			t.Fatalf("reload: %v", err)
		}
	}
	close(stop)
	wg.Wait()
}
