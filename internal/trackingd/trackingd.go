// Package trackingd: the isolated tracking service (Section 9.1).
//
// It is a deliberately dumb, stateless public endpoint pair:
//
//	GET /o/{pixel_id}.gif?s={sig}   — 1×1 open pixel
//	GET /c/{link_id}?u={b64}&s={sig} — click redirect
//
// It verifies HMAC signatures (no enumeration / open-redirect abuse), posts
// the event to the mail core's internal endpoint, then serves. It holds NO
// database credentials and can be blocked or rate-limited without touching
// mail flow.
package trackingd

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"github.com/google/uuid"
	"html"
	"log"
	"net"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"

	"github.com/go-chi/chi/v5"

	"synkra.email/mail/internal/krypto"
	"synkra.email/mail/internal/outbound"
)

const pixelGIF = "\x47\x49\x46\x38\x39\x61\x01\x00\x01\x00\x80\x00\x00\x00\x00\x00\xff\xff\xff\x21\xf9\x04\x01\x00\x00\x00\x00\x2c\x00\x00\x00\x00\x01\x00\x01\x00\x00\x02\x02\x44\x01\x00\x3b"

type Service struct {
	CoreInternalURL string // e.g. http://127.0.0.1:8080/api/v1/internal/tracking/events
	Secret          []byte
	HTTP            *http.Client
	// TrustedProxy: the deployment runs behind a proxy we control, so proxy
	// IP headers are usable (fix-list item 28).
	TrustedProxy bool
	// ipSalt derives from Secret (lazily); events gates the event posts.
	ipSalt string
	events *eventLimiter
}

func New(coreInternalURL string, secret []byte) *Service {
	return &Service{
		CoreInternalURL: coreInternalURL,
		Secret:          secret,
		HTTP:            &http.Client{Timeout: 5 * time.Second},
		events:          newEventLimiter(),
	}
}

func (s *Service) Routes() http.Handler {
	r := chi.NewRouter()
	r.Get("/o/{pixel}.gif", s.handleOpen)
	r.Get("/o/{pixel}", s.handleOpen)
	r.Get("/c/{link}", s.handleClick)
	r.Get("/u/{token}", s.handleUnsubscribe)
	r.Post("/u/{token}", s.handleUnsubscribe)
	r.Get("/healthz", func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(200)
		_, _ = w.Write([]byte("ok"))
	})
	return r
}

// handleOpen / handleClick: event posts are deduped and rate-limited at the
// tracker (fix-list item 28) — a replayed pixel URL used to spawn an
// unbounded goroutine per request and flood open_event.
func (s *Service) handleOpen(w http.ResponseWriter, r *http.Request) {
	pixel := chi.URLParam(r, "pixel")
	sig := r.URL.Query().Get("s")
	if !outbound.VerifyPixelSig(s.Secret, pixel, sig) {
		http.Error(w, "bad signature", http.StatusForbidden)
		return
	}
	ip := s.clientIP(r)
	if s.events.allow("open:"+pixel, ip) {
		// Fire-and-forget: the pixel must never block on core availability.
		go s.postEvent("open", pixel, clientFamily(r.UserAgent()), s.ipHash(ip))
	}
	w.Header().Set("Content-Type", "image/gif")
	w.Header().Set("Cache-Control", "no-store, no-cache, must-revalidate, private")
	_, _ = w.Write([]byte(pixelGIF))
}

func (s *Service) handleClick(w http.ResponseWriter, r *http.Request) {
	link := chi.URLParam(r, "link")
	u := r.URL.Query().Get("u")
	sig := r.URL.Query().Get("s")
	target, err := base64.RawURLEncoding.DecodeString(u)
	if err != nil || len(target) == 0 {
		http.Error(w, "bad target", http.StatusBadRequest)
		return
	}
	if !outbound.VerifyClickSig(s.Secret, link, string(target), sig) {
		http.Error(w, "bad signature", http.StatusForbidden)
		return
	}
	// Open-redirect guard: only http(s) targets (Section 9.1).
	t := string(target)
	parsed, perr := url.Parse(t)
	if perr != nil || (parsed.Scheme != "http" && parsed.Scheme != "https") {
		http.Error(w, "bad target scheme", http.StatusBadRequest)
		return
	}
	ip := s.clientIP(r)
	if s.events.allow("click:"+link+"|"+t, ip) {
		go s.postEvent("click", link, clientFamily(r.UserAgent()), s.ipHash(ip))
	}
	http.Redirect(w, r, t, http.StatusFound)
}

// handleUnsubscribe: one-click list unsubscribe (register §12e). The token is
// HMAC-signed by the core; the tracker verifies and forwards without holding
// database credentials, then answers with a plain HTML page.
//
// Fix-list item 27: mail scanners and link expanders fire GETs; a GET must
// never unsubscribe anyone (RFC 8058 5: the automatic action is POST only).
// GET renders a confirmation page with a POST form; POST performs the
// unsubscribe — and the success page says "Unsubscribed" only when the core
// actually confirmed the suppression write.
func (s *Service) handleUnsubscribe(w http.ResponseWriter, r *http.Request) {
	token := chi.URLParam(r, "token")
	sig := r.URL.Query().Get("s")
	orgID, mailboxID, rcpt, ok := outbound.VerifyUnsubscribeSig(s.Secret, token, sig)
	if !ok {
		http.Error(w, "bad signature", http.StatusForbidden)
		return
	}
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	if r.Method != http.MethodPost {
		// Confirmation page: the human clicks "Confirm unsubscribe"; scanners
		// stop here. The form posts the same signed URL (RFC 8058 style).
		_, _ = w.Write([]byte("<!doctype html><html><head><meta charset=\"utf-8\"><title>Confirm unsubscribe</title></head>" +
			"<body style=\"font-family:sans-serif;max-width:28rem;margin:4rem auto\">" +
			"<h1>Confirm unsubscribe</h1><p>Do you want to stop receiving this mailing list at <b>" +
			html.EscapeString(rcpt) + "</b>?</p>" +
			"<form method=\"post\" action=\"" + html.EscapeString(r.URL.Path) + "?s=" + html.EscapeString(sig) + "\">" +
			"<button type=\"submit\">Confirm unsubscribe</button></form>" +
			"<p>If you did not request this, ignore this page.</p></body></html>"))
		return
	}
	if !s.postUnsubscribe(orgID, mailboxID, rcpt) {
		// The suppression was NOT written: never claim success.
		w.WriteHeader(http.StatusBadGateway)
		_, _ = w.Write([]byte("<!doctype html><html><head><meta charset=\"utf-8\"><title>Try again</title></head>" +
			"<body style=\"font-family:sans-serif;max-width:28rem;margin:4rem auto\">" +
			"<h1>Not unsubscribed yet</h1><p>We could not record the request. " +
			"Please try again in a moment.</p></body></html>"))
		return
	}
	_, _ = w.Write([]byte("<!doctype html><html><head><meta charset=\"utf-8\"><title>Unsubscribed</title></head>" +
		"<body style=\"font-family:sans-serif;max-width:28rem;margin:4rem auto\">" +
		"<h1>Unsubscribed</h1><p>This address has been removed from the mailing list. " +
		"We are sorry to see you go.</p></body></html>"))
}

// postUnsubscribe forwards the signed suppression request to the core and
// reports whether the core CONFIRMED the write (fix-list item 27).
func (s *Service) postUnsubscribe(orgID, mailboxID uuid.UUID, rcpt string) bool {
	payload := map[string]any{
		"kind":       "unsubscribe",
		"org_id":     orgID.String(),
		"mailbox_id": mailboxID.String(),
		"rcpt":       rcpt,
	}
	body, _ := json.Marshal(payload)
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, s.CoreInternalURL, bytes.NewReader(body))
	if err != nil {
		log.Printf("[tracker] unsubscribe request build: %v", err)
		return false
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-Synkra-Tracker-Signature", krypto.HMACSign([]byte(s.Secret), string(body)))
	resp, err := s.HTTP.Do(req)
	if err != nil {
		// A swallowed error here means the user believes they unsubscribed
		// but the suppression was never written (audit sweep: silent failures).
		log.Printf("[tracker] unsubscribe post: %v", err)
		return false
	}
	defer resp.Body.Close()
	if resp.StatusCode/100 != 2 {
		log.Printf("[tracker] unsubscribe post rejected: status=%d", resp.StatusCode)
		return false
	}
	return true
}

// postEvent signs and posts the event to the core internal endpoint.
func (s *Service) postEvent(kind, id, clientFamily, ipHash string) {
	payload := map[string]any{
		"kind":          kind,
		"id":            id,
		"occurred_at":   time.Now().UTC(),
		"client_family": clientFamily,
		"ip_hash":       ipHash,
	}
	body, _ := json.Marshal(payload)
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, s.CoreInternalURL, bytes.NewReader(body))
	if err != nil {
		log.Printf("[tracker] build request: %v", err)
		return
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-Synkra-Tracker-Signature", krypto.HMACSign(s.Secret, string(body)))
	resp, err := s.HTTP.Do(req)
	if err != nil {
		log.Printf("[tracker] post %s event: %v", kind, err)
		return
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		log.Printf("[tracker] core rejected %s event: %s", kind, resp.Status)
	}
}

// clientFamily: coarse UA family (no fingerprinting — Section 9.3).
func clientFamily(ua string) string {
	if ua == "" {
		return ""
	}
	l := strings.ToLower(ua)
	switch {
	case strings.Contains(l, "googleimageproxy"), strings.Contains(l, "apple"):
		if strings.Contains(l, "mail") {
			return "apple-mail"
		}
	case strings.Contains(l, "firefox"), strings.Contains(l, "gecko/"):
		return "firefox"
	case strings.Contains(l, "chrome"), strings.Contains(l, "crios"):
		return "chrome"
	case strings.Contains(l, "safari"):
		return "safari"
	case strings.Contains(l, "outlook"):
		return "outlook"
	}
	return firstToken(ua)
}

func firstToken(s string) string {
	parts := strings.Fields(s)
	if len(parts) == 0 {
		return ""
	}
	return parts[0]
}

// ipHash: salted hash, never the raw IP (Section 9.3).
// Fix-list item 28: the salt derives from the deployment secret (the old
// "ip-salt-v1" constant let anyone re-link hashes across deployments), and
// the IP comes from the same trusted-proxy logic as the core API — the raw
// client-controlled X-Forwarded-For first entry was spoofable.
func (s *Service) ipHash(ip string) string {
	if ip == "" {
		return ""
	}
	if s.ipSalt == "" {
		s.ipSalt = krypto.HMACSign(s.Secret, "ip-salt-v2")
	}
	return krypto.HMACSign([]byte(s.ipSalt), ip)[:16]
}

// clientIP mirrors the core API's remoteIP rule: X-Real-IP / the rightmost
// X-Forwarded-For entry are trusted only when the deployment runs behind a
// trusted proxy (fix-list item 28); otherwise the socket address.
func (s *Service) clientIP(r *http.Request) string {
	if s.TrustedProxy {
		if real := strings.TrimSpace(r.Header.Get("X-Real-IP")); real != "" {
			if net.ParseIP(real) != nil {
				return real
			}
		}
		if fwd := r.Header.Get("X-Forwarded-For"); fwd != "" {
			parts := strings.Split(fwd, ",")
			candidate := strings.TrimSpace(parts[len(parts)-1])
			if ip := net.ParseIP(candidate); ip != nil && !ip.IsPrivate() && !ip.IsLoopback() && !ip.IsUnspecified() {
				return candidate
			}
		}
	}
	host := r.RemoteAddr
	if i := strings.LastIndex(host, ":"); i > 0 {
		return host[:i]
	}
	return host
}

// eventLimiter: per-pixel/link dedupe + per-client rate limit (fix-list
// item 28). Maps are bounded by a sweep so replay floods cannot grow memory.
type eventLimiter struct {
	mu     sync.Mutex
	seen   map[string]time.Time // "open:<pixel>" | "click:<link|target>" → last post
	hits   map[string]int       // client IP → events in the current window
	window time.Duration
	perIP  int
	tick   int
}

func newEventLimiter() *eventLimiter {
	return &eventLimiter{
		seen:   map[string]time.Time{},
		hits:   map[string]int{},
		window: 10 * time.Second,
		perIP:  60,
	}
}

// allow reports whether the event should be posted: false when the same
// open/click was just recorded (duplicate fetches from preview panes and
// scanners) or when the client exceeded its small per-window budget.
func (l *eventLimiter) allow(key, ip string) bool {
	now := time.Now()
	l.mu.Lock()
	defer l.mu.Unlock()
	l.tick++
	if l.tick%10_000 == 0 { // bounded-memory sweep
		for k, t := range l.seen {
			if now.Sub(t) > l.window {
				delete(l.seen, k)
			}
		}
		for k := range l.hits {
			delete(l.hits, k)
		}
	}
	if t, ok := l.seen[key]; ok && now.Sub(t) < 60*time.Second {
		return false
	}
	if l.hits[ip] >= l.perIP {
		return false
	}
	l.seen[key] = now
	l.hits[ip]++
	return true
}
