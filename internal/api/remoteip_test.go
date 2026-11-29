package api

// remoteip_test.go — fix-list item 15: the login IP gate cannot be spoofed
// by a client-controlled X-Forwarded-For first entry.

import (
	"net/http/httptest"
	"testing"

	"synkra.email/mail/internal/config"
)

func TestRemoteIPNotSpoofable(t *testing.T) {
	cfg := &config.Config{TrustedProxy: true}

	// A client-injected XFF first entry is ignored: the rightmost entry is
	// the one the trusted proxy appended.
	r := httptest.NewRequest("POST", "/login", nil)
	r.RemoteAddr = "203.0.113.9:44321"
	r.Header.Set("X-Forwarded-For", "1.2.3.4, 198.51.100.7")
	if got := (&Server{Cfg: cfg}).remoteIP(r); got != "198.51.100.7" {
		t.Fatalf("rightmost XFF = %q, want the proxy-appended hop", got)
	}

	// A private rightmost hop (multi-proxy chain) fails closed to the socket.
	r.Header.Set("X-Forwarded-For", "1.2.3.4, 10.0.0.2")
	if got := (&Server{Cfg: cfg}).remoteIP(r); got != "203.0.113.9" {
		t.Fatalf("private rightmost = %q, want the socket address", got)
	}

	// X-Real-IP set by the proxy wins over XFF.
	r.Header.Set("X-Real-IP", "198.51.100.99")
	if got := (&Server{Cfg: cfg}).remoteIP(r); got != "198.51.100.99" {
		t.Fatalf("X-Real-IP = %q", got)
	}

	// Without TrustedProxy the header is never read at all.
	cfg2 := &config.Config{}
	r2 := httptest.NewRequest("POST", "/login", nil)
	r2.RemoteAddr = "203.0.113.9:44321"
	r2.Header.Set("X-Forwarded-For", "6.6.6.6")
	if got := (&Server{Cfg: cfg2}).remoteIP(r2); got != "203.0.113.9" {
		t.Fatalf("untrusted XFF used: %q", got)
	}

	// Malformed client garbage never becomes an IP.
	r3 := httptest.NewRequest("POST", "/login", nil)
	r3.RemoteAddr = "203.0.113.9:44321"
	r3.Header.Set("X-Forwarded-For", "not-an-ip")
	if got := (&Server{Cfg: cfg}).remoteIP(r3); got != "203.0.113.9" {
		t.Fatalf("garbage XFF = %q", got)
	}
}
