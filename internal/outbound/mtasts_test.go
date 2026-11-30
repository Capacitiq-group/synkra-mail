package outbound

import (
	"testing"
	"time"
)

// Fix-list item 26: policy parsing and MX matching for MTA-STS enforcement.
func TestParseSTSPolicy(t *testing.T) {
	p, err := parseSTSPolicy("version: STSv1\r\nmode: enforce\r\nmx: mx1.example.com\r\nmx: *.backup.example.com\r\nmax_age: 604800\r\n")
	if err != nil {
		t.Fatalf("parse: %v", err)
	}
	if p.mode != "enforce" || p.maxAge != 604800 || len(p.mx) != 2 {
		t.Fatalf("policy = %+v", p)
	}

	if _, err := parseSTSPolicy("version: STSv1\r\nmode: enforce\r\nmax_age: 60\r\n"); err == nil {
		t.Fatal("enforce without mx lines must be rejected")
	}
	if _, err := parseSTSPolicy("version: STSv2\r\nmode: enforce\r\nmx: a.b\r\nmax_age: 60\r\n"); err == nil {
		t.Fatal("unknown version must be rejected")
	}
}

func TestStsMXAllowed(t *testing.T) {
	p := &stsPolicy{mode: "enforce", mx: []string{"mx1.example.com", "*.backup.example.com"}}
	if !stsMXAllowed(p, "mx1.example.com") || !stsMXAllowed(p, "anything.backup.example.com") {
		t.Fatal("listed / wildcard hosts must be allowed")
	}
	if stsMXAllowed(p, "mx2.example.com") || stsMXAllowed(p, "evilbackup.example.com") {
		t.Fatal("unlisted hosts must be refused")
	}
}

// The DATA phase budget scales with the message instead of one deadline for
// everything (fix-list item 26).
func TestDataPhaseBudget(t *testing.T) {
	base := 60 * time.Second
	if got := dataPhaseBudget(base, 0); got != base {
		t.Fatalf("small message budget = %v", got)
	}
	if got := dataPhaseBudget(base, 5_000_000); got != base+5*60*time.Second {
		t.Fatalf("5MB budget = %v", got)
	}
	if got := dataPhaseBudget(base, 50_000_000); got != 10*time.Minute {
		t.Fatalf("huge message budget = %v, want the 10m cap", got)
	}
}
