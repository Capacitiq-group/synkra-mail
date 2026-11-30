package outbound

// MTA-STS (RFC 8460) enforcement for outbound delivery — fix-list item 26.
//
// A domain publishes a policy as a DNS TXT record (`_mta-sts.<domain>`, an
// `id` used for cache freshness) plus an HTTPS policy file at
// https://mta-sts.<domain>/.well-known/mta-sts.txt. In `enforce` mode the
// sending MTA must use STARTTLS with a verified certificate against the
// policy's MX list — no cleartext, no unverified fallback, and MX hosts
// outside the policy list are refused. In `testing` mode the policy is only
// observed (log line), matching the RFC's rollout semantics. Policy fetch
// failures mean "no usable policy" and delivery proceeds as before (RFC 8460
// allows exactly this soft behaviour on infrastructure errors).
//
// DANE (RFC 7672) is deliberately deferred: honouring TLSA records without a
// DNSSEC-validating resolver is worse than not honouring them (an attacker
// can strip the TLSA answer). Go's stub resolver does not validate DNSSEC.
// Enforce-mode MTA-STS closes the same downgrade for publishing domains.
// See DECISIONS.md.

import (
	"context"
	"fmt"
	"io"
	"net"
	"net/http"
	"strings"
	"sync"
	"time"
)

// stsCacheEntry: the fetched policy plus its expiry (max_age, capped at 24h
// so an abandoned domain stops being enforced within a day).
type stsCacheEntry struct {
	policy   *stsPolicy
	fetchErr error // negative caching: don't hammer a broken policy host
	expires  time.Time
}

type stsPolicy struct {
	mode   string // testing | enforce
	mx     []string
	maxAge int // seconds, as published
}

const (
	stsDNSName    = "_mta-sts." // + domain
	stsHost       = "mta-sts."  // + domain
	stsPath       = "/.well-known/mta-sts.txt"
	stsMaxAgeCap  = 24 * time.Hour
	stsFetchLimit = 64 * 1024
	stsCacheMax   = 20000 // fix-list v2 N12: bounded policy cache
)

var (
	stsMu    sync.Mutex
	stsCache = map[string]*stsCacheEntry{}
	// stsHTTPClient is injectable for tests (fake policy server).
	// Fix-list v2 N12: admin-adjacent (DNS-directed) fetches get the vetted
	// dialer — private/CAPTIVE addresses refused — and no redirects.
	stsHTTPClient = &http.Client{
		Timeout:   15 * time.Second,
		Transport: &http.Transport{DialContext: vettedDialContext},
		CheckRedirect: func(req *http.Request, via []*http.Request) error {
			return http.ErrUseLastResponse
		},
	}

	// stsLookupTXT is injectable for tests.
	stsLookupTXT = net.LookupTXT
)

func rcptDomainOf(rcptTo string) string {
	if i := strings.LastIndexByte(rcptTo, '@'); i >= 0 {
		return strings.ToLower(strings.TrimSuffix(rcptTo[i+1:], "."))
	}
	return ""
}

// stsEnforced reports whether the recipient domain currently enforces an
// MTA-STS policy. Cached per domain (RFC 8460 6: the id TXT record gates
// re-fetching; we cache by expiry = min(max_age, 24h)).
func stsEnforced(domain string) bool {
	if domain == "" {
		return false
	}
	p := stsPolicyFor(context.Background(), domain)
	return p != nil && p.mode == "enforce"
}

// stsPolicyFor returns the domain's live policy, or nil.
func stsPolicyFor(ctx context.Context, domain string) *stsPolicy {
	stsMu.Lock()
	ce, hit := stsCache[domain]
	stsMu.Unlock()
	if hit && time.Now().Before(ce.expires) {
		return ce.policy
	}
	p, err := stsFetch(ctx, domain)
	now := time.Now()
	age := stsMaxAgeCap
	if p != nil && p.maxAge > 0 {
		age = time.Duration(p.maxAge) * time.Second
		if age > stsMaxAgeCap {
			age = stsMaxAgeCap
		}
	} else {
		age = 10 * time.Minute // negative cache: don't re-probe every delivery
	}
	stsMu.Lock()
	// Fix-list v2 N12: the cache never pruned — one entry per recipient
	// domain ever seen grows without bound. Sweep expired entries at the cap.
	if len(stsCache) >= stsCacheMax {
		nowSweep := time.Now()
		for d, e := range stsCache {
			if nowSweep.After(e.expires) {
				delete(stsCache, d)
			}
		}
		if len(stsCache) >= stsCacheMax {
			stsCache = map[string]*stsCacheEntry{}
		}
	}
	stsCache[domain] = &stsCacheEntry{policy: p, fetchErr: err, expires: now.Add(age)}
	stsMu.Unlock()
	return p
}

// stsFetch does the TXT probe + the HTTPS policy fetch per RFC 8460 3.2/3.3.
func stsFetch(ctx context.Context, domain string) (*stsPolicy, error) {
	tctx, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()
	txts, err := stsLookupTXT(stsDNSName + domain)
	if err != nil || len(txts) == 0 {
		return nil, nil // no record: no policy (the common case)
	}
	var id string
	for _, t := range txts {
		if strings.HasPrefix(strings.TrimSpace(t), "v=STS1") {
			for _, f := range strings.Fields(t) {
				if strings.HasPrefix(f, "id=") {
					id = strings.TrimPrefix(f, "id=")
				}
			}
		}
	}
	if id == "" {
		return nil, nil
	}
	url := "https://" + stsHost + domain + stsPath
	req, rerr := http.NewRequestWithContext(tctx, http.MethodGet, url, nil)
	if rerr != nil {
		return nil, nil
	}
	resp, herr := stsHTTPClient.Do(req)
	if herr != nil {
		// Infrastructure failure: no policy this round (soft, RFC 8460 6.2).
		return nil, herr
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("mta-sts policy fetch: HTTP %d", resp.StatusCode)
	}
	// Fix-list v2 N12: a single Read truncated multi-chunk responses, i.e.
	// a policy could parse as something shorter and wrong. Read to EOF with
	// a cap instead.
	policyBody, rerr := io.ReadAll(io.LimitReader(resp.Body, stsFetchLimit+1))
	if rerr != nil {
		return nil, rerr
	}
	if len(policyBody) > stsFetchLimit {
		return nil, fmt.Errorf("mta-sts policy oversized")
	}
	return parseSTSPolicy(string(policyBody))
}

// parseSTSPolicy parses the key:value policy file (RFC 8460 3.2).
func parseSTSPolicy(s string) (*stsPolicy, error) {
	p := &stsPolicy{}
	for _, line := range strings.Split(s, "\n") {
		line = strings.TrimSuffix(line, "\r")
		if i := strings.IndexByte(line, ':'); i > 0 {
			k := strings.TrimSpace(line[:i])
			v := strings.TrimSpace(line[i+1:])
			switch k {
			case "version":
				if v != "STSv1" {
					return nil, fmt.Errorf("mta-sts version %q unsupported", v)
				}
			case "mode":
				p.mode = v
			case "max_age":
				fmt.Sscanf(v, "%d", &p.maxAge)
			case "mx":
				p.mx = append(p.mx, strings.TrimSuffix(strings.ToLower(v), "."))
			}
		}
	}
	if p.mode != "testing" && p.mode != "enforce" {
		return nil, fmt.Errorf("mta-sts mode %q invalid", p.mode)
	}
	if p.mode == "enforce" && len(p.mx) == 0 {
		return nil, fmt.Errorf("mta-sts enforce policy without mx lines")
	}
	return p, nil
}

// stsMXAllowed: RFC 8460 6.1 — an enforce policy restricts delivery to its
// listed MX names (wildcard suffix match, "*.example.com").
func stsMXAllowed(p *stsPolicy, host string) bool {
	host = strings.ToLower(strings.TrimSuffix(host, "."))
	for _, m := range p.mx {
		if m == host {
			return true
		}
		if strings.HasPrefix(m, "*.") {
			suffix := strings.TrimPrefix(m, "*")
			if strings.HasSuffix(host, suffix) {
				return true
			}
		}
	}
	return false
}
