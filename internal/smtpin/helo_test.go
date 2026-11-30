package smtpin

import (
	"context"
	"net"
	"testing"

	"synkra.email/mail/internal/ingest"
)

// Fix-list item 21: the HELO identity is evaluated (RFC 7208 §2.4). Without
// DNS we only assert the deterministic paths: an address literal or missing
// HELO must record "none" instead of leaking an empty verdict.
func TestVerifyAuthHeloIdentityLiteral(t *testing.T) {
	s := &Server{Deps: &ingest.Deps{}} // nil hooks: no DNSBL (ip nil), no malware

	ip := net.ParseIP("198.51.100.7")

	av := s.verifyAuth(context.Background(), nil, nil, "", "user@example.org")
	if av.SPF != "none" {
		t.Fatalf("SPF without ip = %q, want none", av.SPF)
	}

	// Address-literal HELO: skipped, recorded as none.
	av = s.verifyAuth(context.Background(), nil, ip, "[198.51.100.7]", "")
	if av.SPFHelo != "none" {
		t.Fatalf("SPFHelo for address literal = %q, want none", av.SPFHelo)
	}

	// Missing HELO: same.
	av = s.verifyAuth(context.Background(), nil, ip, "", "")
	if av.SPFHelo != "none" {
		t.Fatalf("SPFHelo for empty helo = %q, want none", av.SPFHelo)
	}
}
