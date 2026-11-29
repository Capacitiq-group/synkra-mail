package smtpin

// dnsbl_test.go — fix-list item 19: DNSBL verdicts + malware hook.

import (
	"context"
	"net"
	"testing"
)

func TestDNSBLHitAndCache(t *testing.T) {
	prev := dnsblLookup
	queries := 0
	dnsblLookup = func(ctx context.Context, fqdn string) ([]net.IP, error) {
		queries++
		if queries == 1 {
			// Listed on the first zone for this test IP.
			return []net.IP{net.ParseIP("127.0.0.4")}, nil
		}
		return nil, &net.DNSError{Err: "nxdomain", IsNotFound: true}
	}
	t.Cleanup(func() { dnsblLookup = prev })
	ip := net.ParseIP("192.0.2.55")
	if hit := dnsblHit(context.Background(), ip); hit != dnsblZones[0] {
		t.Fatalf("hit = %q, want %q", hit, dnsblZones[0])
	}
	// Cached: the second call performs no lookups.
	if hit := dnsblHit(context.Background(), ip); hit != dnsblZones[0] {
		t.Fatalf("cache hit = %q", hit)
	}
	if queries != 1 {
		t.Fatalf("lookups = %d, want 1 (cache)", queries)
	}
}

func TestDNSBLCleanIP(t *testing.T) {
	prev := dnsblLookup
	dnsblLookup = func(ctx context.Context, fqdn string) ([]net.IP, error) {
		return nil, &net.DNSError{Err: "nxdomain", IsNotFound: true}
	}
	t.Cleanup(func() { dnsblLookup = prev })
	if hit := dnsblHit(context.Background(), net.ParseIP("198.51.100.7")); hit != "" {
		t.Fatalf("clean ip hit = %q", hit)
	}
}

func TestMalwareHook(t *testing.T) {
	SetMalwareHook(func(ctx context.Context, raw []byte) bool { return true })
	t.Cleanup(func() { SetMalwareHook(nil) })
	s := &Server{}
	av := s.verifyAuth(context.Background(), []byte("raw"), nil, "helo", "")
	if !av.Malware {
		t.Fatal("hook verdict not applied")
	}
	SetMalwareHook(nil)
	av = s.verifyAuth(context.Background(), []byte("raw"), nil, "helo", "")
	if av.Malware {
		t.Fatal("nil hook must not flag malware")
	}
}
