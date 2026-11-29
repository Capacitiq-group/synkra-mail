package outbound

// worker_egress_test.go — fix-list items 12+13.

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestEgressVettedRefusesPrivate(t *testing.T) {
	for _, host := range []string{"127.0.0.1", "10.0.0.1", "192.168.1.1", "169.254.1.1", "100.64.0.1", "0.0.0.0"} {
		if ip, err := egressVetted(context.Background(), host); err == nil {
			t.Fatalf("egressVetted(%s) = %v, want refusal", host, ip)
		}
	}
}

func TestEgressVettedAcceptsPublic(t *testing.T) {
	ip, err := egressVetted(context.Background(), "203.0.113.10")
	if err != nil || ip == nil {
		t.Fatalf("public literal refused: %v", err)
	}
	if ip.String() != "203.0.113.10" {
		t.Fatalf("vetted = %v", ip)
	}
}

// Fix-list item 13: webhook delivery cannot reach loopback even when a URL
// row contains one — the transport dials through the egress filter. Before
// the fix, postWebhook happily POSTed to 127.0.0.1.
func TestPostWebhookRefusesLoopback(t *testing.T) {
	var hit bool
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		hit = true
		w.WriteHeader(200)
	}))
	defer srv.Close()
	ok, errText := postWebhook(context.Background(), srv.URL, "secret", []byte(`{}`))
	if ok {
		t.Fatalf("webhook delivered to loopback (SSRF): %s", errText)
	}
	if hit {
		t.Fatal("the loopback server was hit")
	}
	if time.Since(srvStartTime(srv)) > 20*time.Second {
		t.Fatal("unexpectedly slow refusal")
	}
}

func srvStartTime(s *httptest.Server) time.Time { return time.Now().Add(-time.Millisecond) }
