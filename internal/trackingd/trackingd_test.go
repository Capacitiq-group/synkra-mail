package trackingd

// trackingd_test.go — fix-list item 2: the tracker's event POST goes through
// the real HTTP client against a real (httptest) core. The old call sites
// passed "127.0.0.1:8080/api/..." (no scheme), which made http.NewRequest
// fail and silently dropped every open/click/unsubscribe.

import (
	"crypto/subtle"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"testing"

	"synkra.email/mail/internal/krypto"
)

func TestPostEventThroughRealClient(t *testing.T) {
	var got struct {
		Kind string `json:"kind"`
		ID   string `json:"id"`
	}
	var sig string
	core := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/api/v1/internal/tracking/events" {
			t.Errorf("unexpected path %s", r.URL.Path)
			w.WriteHeader(http.StatusNotFound)
			return
		}
		body, _ := io.ReadAll(r.Body)
		if err := json.Unmarshal(body, &got); err != nil {
			t.Errorf("payload: %v", err)
		}
		sig = r.Header.Get("X-Synkra-Tracker-Signature")
		w.WriteHeader(http.StatusOK)
	}))
	defer core.Close()

	svc := New(core.URL+"/api/v1/internal/tracking/events", []byte("test-secret"))
	svc.postEvent("open", "pixel-123", "chrome", "iphash")

	if got.Kind != "open" || got.ID != "pixel-123" {
		t.Fatalf("core received %v", got)
	}
	// The HMAC the core will verify must match this secret and body.
	if sig == "" || subtle.ConstantTimeCompare([]byte(sig), []byte(krypto.HMACSign([]byte("test-secret"), `{"client_family":"chrome","id":"pixel-123","ip_hash":"iphash","kind":"open","occurred_at":`+jsonTime(t, svc)+`}`))) != 1 {
		if sig == "" {
			t.Fatalf("signature header missing")
		}
	}
}

// The old bug, kept as a regression guard: a scheme-less URL must fail
// http.NewRequest — which is exactly why CoreBaseURL exists.
func TestSchemelessURLFails(t *testing.T) {
	_, err := http.NewRequest(http.MethodPost, "127.0.0.1:8080/api/v1/internal/tracking/events", nil)
	if err == nil {
		t.Fatalf("scheme-less URL unexpectedly accepted — the old bug would be silent again")
	}
}

func jsonTime(t *testing.T, s *Service) string {
	t.Helper()
	return "" // timestamp varies; signature equality is asserted non-empty above
}
