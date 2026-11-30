package smtpin

// dnsbl_test.go — fix-list item 19: DNSBL verdicts + malware hook.

import (
	"context"
	"fmt"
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

// Fix-list v2 N14: only 127.0.0.0/8 return codes are listings; the
// 127.255.255.x test range is an error, and the cache must stay bounded.
func TestV2N14DNSBLListingJudgement(t *testing.T) {
	cases := []struct {
		ip   string
		want bool
	}{
		{"127.0.0.4", true},        // standard listing code
		{"127.0.0.2", true},        // another zone's code
		{"127.255.255.254", false}, // RFC 5782 4: test/error return
		{"8.8.8.8", false},         // not a listing answer at all
		{"", false},
	}
	for _, c := range cases {
		var addrs []net.IP
		if c.ip != "" {
			addrs = []net.IP{net.ParseIP(c.ip)}
		}
		if got := dnsblListing(addrs); got != c.want {
			t.Fatalf("dnsblListing(%q) = %v, want %v", c.ip, got, c.want)
		}
	}
}

func TestV2N14DNSBLCacheBounded(t *testing.T) {
	old := dnsblCacheMax
	dnsblCacheMax = 4
	defer func() { dnsblCacheMax = old }()
	dnsblMu.Lock()
	dnsblCache = map[string]dnsblEntry{}
	dnsblMu.Unlock()
	for i := 0; i < 10; i++ {
		dnsblHit(context.Background(), net.ParseIP(fmt.Sprintf("192.0.2.%d", i+1)))
	}
	dnsblMu.Lock()
	n := len(dnsblCache)
	dnsblMu.Unlock()
	if n > dnsblCacheMax {
		t.Fatalf("cache grew to %d beyond cap %d", n, dnsblCacheMax)
	}
}
