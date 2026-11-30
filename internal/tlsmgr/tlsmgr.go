// Package tlsmgr (fix-list item 5): certificate manager that reloads the
// key pair from disk when the files change (certbot renewals) or on SIGHUP,
// exposed as a tls.Config GetCertificate — no more certificates-frozen-at-
// boot, and no restart to pick up a renewal.
package tlsmgr

import (
	"crypto/tls"
	"log"
	"os"
	"sync"
	"time"
)

type entry struct {
	mu       sync.RWMutex
	cert     *tls.Certificate
	certMod  time.Time
	keyMod   time.Time
	certFile string
	keyFile  string
	checked  time.Time
}

var (
	mu     sync.Mutex
	shared = map[string]*entry{}
)

// For returns the shared manager for a certificate/key pair (all listeners
// on the same pair share one manager, so one SIGHUP reloads every server).
func For(certFile, keyFile string) *entry {
	mu.Lock()
	defer mu.Unlock()
	key := certFile + "|" + keyFile
	e, ok := shared[key]
	if !ok {
		e = &entry{certFile: certFile, keyFile: keyFile}
		shared[key] = e
	}
	return e
}

// Load loads the key pair once (call at boot; a hard failure here must stop
// the process — a server without a cert is misconfigured, not degraded).
func (e *entry) Load() error {
	cert, err := tls.LoadX509KeyPair(e.certFile, e.keyFile)
	if err != nil {
		return err
	}
	// Fix-list v2 N16: certMod/keyMod are read by concurrent handshakes —
	// they move under the same mutex as the certificate itself.
	e.mu.Lock()
	if cm, km, serr := modTimes(e.certFile, e.keyFile); serr == nil {
		e.certMod, e.keyMod = cm, km
	}
	e.cert = &cert
	e.mu.Unlock()
	return nil
}

// Reload forces a re-read (SIGHUP path).
func (e *entry) Reload() error { return e.Load() }

// GetCertificate satisfies tls.Config.GetCertificate: it re-reads the files
// when either mtime changed (checked at most once a second to keep the TLS
// handshake cheap), so renewals land without a restart.
func (e *entry) GetCertificate(hello *tls.ClientHelloInfo) (*tls.Certificate, error) {
	e.mu.RLock()
	cert, checked, cm, km := e.cert, e.checked, e.certMod, e.keyMod
	e.mu.RUnlock()
	if cert == nil {
		if err := e.Load(); err != nil {
			return nil, err
		}
		e.mu.RLock()
		cert = e.cert
		e.mu.RUnlock()
	} else if time.Since(checked) > time.Second {
		cmNow, kmNow, err := modTimes(e.certFile, e.keyFile)
		if err == nil && (!cmNow.Equal(cm) || !kmNow.Equal(km)) {
			if rerr := e.Reload(); rerr != nil {
				log.Printf("[tlsmgr] reload failed, serving previous certificate: %v", rerr)
			} else {
				log.Printf("[tlsmgr] certificate reloaded from disk")
			}
		}
		e.mu.Lock()
		e.checked = time.Now()
		e.mu.Unlock()
	}
	e.mu.RLock()
	defer e.mu.RUnlock()
	return e.cert, nil
}

// TLSConfig builds a config around the reloading GetCertificate.
func (e *entry) TLSConfig() *tls.Config {
	return &tls.Config{
		GetCertificate: e.GetCertificate,
		MinVersion:     tls.VersionTLS12,
	}
}

// ReloadAll re-reads every managed pair (SIGHUP in cmd/maild).
func ReloadAll() {
	mu.Lock()
	list := make([]*entry, 0, len(shared))
	for _, e := range shared {
		list = append(list, e)
	}
	mu.Unlock()
	for _, e := range list {
		if err := e.Reload(); err != nil {
			log.Printf("[tlsmgr] SIGHUP reload failed: %v", err)
		} else {
			log.Printf("[tlsmgr] SIGHUP: certificate reloaded")
		}
	}
}

func modTimes(certFile, keyFile string) (time.Time, time.Time, error) {
	ci, err := os.Stat(certFile)
	if err != nil {
		return time.Time{}, time.Time{}, err
	}
	ki, err := os.Stat(keyFile)
	if err != nil {
		return time.Time{}, time.Time{}, err
	}
	return ci.ModTime(), ki.ModTime(), nil
}
