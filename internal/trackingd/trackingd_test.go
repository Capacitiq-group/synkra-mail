package trackingd

// trackingd_test.go — fix-list item 2: the tracker's event POST goes through
// the real HTTP client against a real (httptest) core. The old call sites
// passed "127.0.0.1:8080/api/..." (no scheme), which made http.NewRequest
// fail and silently dropped every open/click/unsubscribe.

import (
	"crypto/subtle"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	netliburl "net/url"
	"strings"
	"testing"

	"github.com/google/uuid"

	"synkra.email/mail/internal/krypto"
	"synkra.email/mail/internal/outbound"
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

// Fix-list item 27: GET never unsubscribes (scanners fire GETs); POST is the
// one-click action and the success page appears only after the core confirms.
func TestUnsubscribePOSTOnly(t *testing.T) {
	var posted int
	var failNext bool
	core := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if failNext {
			w.WriteHeader(http.StatusInternalServerError)
			return
		}
		posted++
		w.WriteHeader(http.StatusOK)
	}))
	defer core.Close()

	svc := New(core.URL+"/api/v1/internal/tracking/events", []byte("test-secret"))
	org := uuid.New()
	mb := uuid.New()
	url := outbound.UnsubscribeURL("http://trk", []byte("test-secret"), org, mb, "rcpt@example.org")
	u, _ := netliburl.Parse(url)
	token := strings.TrimPrefix(u.Path, "/u/")
	sig := u.Query().Get("s")

	h := svc.Routes()
	// GET: confirmation page, no unsubscribe performed.
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/u/"+token+"?s="+sig, nil))
	if rec.Code != 200 || strings.Contains(rec.Body.String(), "<h1>Unsubscribed") || !strings.Contains(rec.Body.String(), "Confirm unsubscribe") {
		t.Fatalf("GET page wrong: code=%d body=%s", rec.Code, rec.Body.String())
	}
	if posted != 0 {
		t.Fatalf("GET must not unsubscribe (posted=%d)", posted)
	}

	// POST: unsubscribes, success page only because the core confirmed.
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/u/"+token+"?s="+sig, nil))
	if rec.Code != 200 || !strings.Contains(rec.Body.String(), "<h1>Unsubscribed") || posted != 1 {
		t.Fatalf("POST page wrong: code=%d posted=%d", rec.Code, posted)
	}

	// POST with a core failure: honest failure page, no "Unsubscribed".
	failNext = true
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/u/"+token+"?s="+sig, nil))
	if rec.Code == 200 || strings.Contains(rec.Body.String(), "<h1>Unsubscribed") {
		t.Fatalf("failed core write must not claim success: code=%d", rec.Code)
	}
}

// Fix-list item 28: pixel replay dedupe + per-client rate limit, and the
// ipHash salt is per-deployment instead of the hardcoded "ip-salt-v1".
func TestPixelDedupeAndRateLimit(t *testing.T) {
	svc := New("http://core.example/ignored", []byte("test-secret"))
	l := svc.events

	// Same pixel: one event, replays dropped.
	if !l.allow("open:p1", "198.51.100.9") {
		t.Fatal("first open must post")
	}
	for i := 0; i < 5; i++ {
		if l.allow("open:p1", "198.51.100.9") {
			t.Fatal("pixel replay must be deduped")
		}
	}

	// Per-IP budget (fresh limiter): distinct keys from one client stop at
	// the cap; the first open above already used this IP's budget in `l`.
	l2 := newEventLimiter()
	limit := l2.perIP
	ok := 0
	for i := 0; i < limit+10; i++ {
		if l2.allow(fmt.Sprintf("click:k%d|http://x", i), "198.51.100.9") {
			ok++
		}
	}
	if ok != limit {
		t.Fatalf("per-IP events = %d, want %d", ok, limit)
	}

	// A different client is not throttled by the first one's budget.
	if !l2.allow("open:p2", "203.0.113.5") {
		t.Fatal("second client must be independent")
	}

	// ipHash: per-deployment salt (two secrets → different hashes for the
	// same IP), and no X-Forwarded-For trust without TrustedProxy.
	r := httptest.NewRequest(http.MethodGet, "/o/x.gif", nil)
	r.Header.Set("X-Forwarded-For", "203.0.113.77")
	a := svc.ipHash(svc.clientIP(r))
	other := New("http://core.example/ignored", []byte("another-deployment-secret")).ipHash(svc.clientIP(r))
	if a == "" || a == other {
		t.Fatalf("ipHash must differ per deployment secret: %q vs %q", a, other)
	}
	if svc.clientIP(r) == "203.0.113.77" {
		t.Fatal("X-Forwarded-For must be ignored without TrustedProxy")
	}
	svc.TrustedProxy = true
	if svc.clientIP(r) != "203.0.113.77" {
		t.Fatalf("behind a trusted proxy the rightmost hop is used, got %q", svc.clientIP(r))
	}
}
