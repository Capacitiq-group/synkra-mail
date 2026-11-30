# Synkra Mail — fix-list remediation status

Source list: `upload/synkra-mail-fix-list.md` (43 items). Work is on GitHub, `main`
(`Capacitiq-group/synkra-mail`), commits `7178e53..1dfb0ae` (2026-11-29).
Every fix has the failing-state rationale and a live-verification step in its
commit message; the consolidated table is below.

## Done — with tests (P0)

| # | Item | Fix + test |
|---|------|-----------|
| 1 | Domains offline ~365d after verification | `reverify_started_at` (migration 011); `RouteAddress` accepts `reverify` (mail flows during grace); 60-day disable keyed on flag time; automatic DNS TXT re-check each janitor sweep; owner alert SQL fixed (`InsertDomainRateEvent`, uuid-vs-name param bug) + 24h dedupe. `TestDomainLifecycleKeepsMailFlowing`, `TestDomainRateEventFires` |
| 2 | Tracker cannot reach the core | `cfg.CoreBaseURL()` (scheme qualifies host:port; `SYNKRA_MAIL_CORE_URL` override) used by tracker + in-process tracker. `TestPostEventThroughRealClient`, `TestSchemelessURLFails` |
| 3 | First AXFR deadlocks the DNS server | Zone snapshot under RLock then release; AXFR streams across ≤60 KiB messages (SOA…records…SOA); counter after release. `TestAXFRThenFollowUpQuery`, `TestAXFRStreamsAcrossMessages` |
| 4 | DNS handler panics on zero questions | FORMERR for `len(Question)==0` + recover→SERVFAIL wrapper. `TestZeroQuestionsReturnsFormErr` |
| 5 | No implicit TLS; certs frozen at boot | `internal/tlsmgr` (mtime-based reload + SIGHUP). **Fix-list v2 N2:** the 465/993 implicit-TLS listeners were claimed before they existed — they are now really wired in `cmd/maild/main.go` (prod defaults `:465`/`:993`, guarded by `TLSEnabled`), proven by `TestSubmissionImplicitTLSHandshake` and `TestIMAPImplicitTLSHandshake`. `TestCertificateReloadsOnChange`, `TestReloadAll`, `TestTLSConfigServesHello` |

## Done — with tests (P1)

| # | Item | Fix + test |
|---|------|-----------|
| 6 | Migration jobs all fail | `UnsealSource` reads `password_sealed`. `TestUnsealSourceReadsSealedField` |
| 7 | Migration unrestricted egress | `vettedAddr`: private/CAPTIVE refused, ports 993/143 only, plaintext refused, dial to vetted IP, generic `ErrSourceUnreachable`. `TestVettedAddrRefuses/AcceptsPublic` |
| 8 | Migration org check / routing / autoresponder / lease | Target mailbox org-checked (403); `DeliverDirect` (no RCPT routing, autoresponder skipped); wizard folder-map preserved; heartbeat lease verified; real worker test vs fake IMAP. `TestMigrationWorkerDeliversDirectly`, `TestMigrationJobLease` |
| 9 | Domain takeover by any member | Registrar mutations behind `requireNotImpersonating + requireOrgAdmin`; EPP throttled 5/10min. `TestRegistrarRoutesRequireOrgAdmin`, `TestRegistrarRoutesRefuseImpersonation` (+ found/fixed an EPP nil-panic) |
| 10 | Registrar bugs | NS pair from config (`SYNKRA_MAIL_NS1/NS2`, default ns1/ns2.synkra.email); DB row before registrar call + compensation audit; trial subscription 402-gated + org domain cap; `registrar.Unconfigured` refuses in prod without a key. `TestRegistrarNameserversAndTrialGate` |
| 11 | Billing loses/duplicates money | Paystack webhook (`/api/v1/webhooks/paystack`, HMAC-SHA512, amount+currency re-check, idempotent apply); verify checks amount/currency + idempotent; re-pay refuses when a checkout is live; callback_url set; invoice numbers max+1 under advisory lock; billing money routes owner/admin + no impersonation. `TestNextInvoiceNumberNeverCollides`, `TestPaystackWebhook`. **Deferred: full float64→bigint-cents schema migration** (LineVAT rounds at cents; wire comparisons use exact integer cents) |
| 12 | Egress DNS rebinding | `egressVetted` returns the IP; the dial uses it. `TestEgressVetted*` |
| 13 | Webhook SSRF | Transport-level egress dialer + no redirects; creation parses URLs properly (https, loopback-only http outside prod, `localhost.evil.com` refused). `TestPostWebhookRefusesLoopback`; dev-only `SYNKRA_MAIL_WEBHOOK_ALLOW_LOOPBACK` for integration tests (refused in prod) |
| 14 | Org admin lifts staff pause | Owner resume only lifts `paused_bounces`. `TestOwnerResumeCannotLiftStaffPause` |
| 15 | Login IP gate spoofed | X-Real-IP (proxy-set) wins; rightmost XFF hop; private rightmost hop fails closed to the socket. `TestRemoteIPNotSpoofable` |
| 16 | MFA gaps | TOTP replay guard (window index), single-use recovery codes (login fallback + `POST /me/mfa/recovery-codes`), disable needs password+code, staff sessions require MFA (`requireStaff`), API keys scoped (`read`/`write`, enforced) + 180-day default expiry. `TestMFAHardening`, `TestAPIKeyScopeAndExpiry` |
| 17 | Protocol-port throttle broken | SMTP IP no longer `ip:port`; per-account lockout only after credential proof; indexes on `login_attempt(ip, created_at)`. IMAP stays identity-gated (go-imap exposes no remote addr — documented) |
| 18 | Login timing leak | `BurnArgon` dummy work on unknown/disabled accounts; argon2 semaphore (16) caps concurrent verifications. `TestBurnArgonTakesComparableTime`, `TestArgonSlotCap` |

## Done — with tests (P2 start)

| # | Item | Fix + test |
|---|------|-----------|
| 19 | Inbound filtering empty | DNSBL lookups (zen/spamcop, cached, +6 score), optional malware scanner hook (`SetMalwareHook`), directory-harvest tarpit (1s delay per RCPT after 5 unknowns), per-IP connection fairness (20). `TestDNSBLHitAndCache`, `TestDNSBLCleanIP`, `TestMalwareHook` |
| 20 | Forwarding defers forever | Refused at RCPT (550) instead of accepted-then-451. Live step in commit `1dfb0ae` |

## Remaining (not done in this pass — next message can continue from the pushed tree)

- **20 (full)**: real SRS forwarding instead of refusal.
- **21**: set `helo` from the connection for SPF (verifyAuth already receives it; the session's HELO string needs wiring + a test).
- **22**: multi-recipient DATA retry duplication (per-mailbox Message-ID dedupe).
- **23**: autoresponder backscatter guards (spam/DMARC/bulk checks, `Auto-Submitted` header).
- **24**: bounce-breaker 5.7.x cap.
- **25**: blob GC re-check inside the delete transaction (tombstone/grace).
- **26**: outbound per-phase deadlines + MTA-STS/DANE + TLS-fallback recording.
- **27**: one-click unsubscribe POST-only (RFC 8058) + confirmation page for GET.
- **28**: tracker pixel dedupe/rate limit; per-deployment ipHash salt.
- **29**: webhook "test" ping must actually enqueue a delivery.
- **30**: e-mail verification token delivery + `email_verified_at` enforcement.
- **31**: password policy on invite/org-create (only self-change is enforced today).
- **32**: DNS UDP truncation/EDNS + RRL map pruning.
- **33**: row-level security / composite tenancy constraints.
- **34**: require non-empty impersonation reason + staff MFA step-up.
- **35**: S3 at-rest encryption; `OpenSealedString` refuse non-`enc1` in prod; KMS key prod validation.
- **36**: IMAP pre-login connection cap + idle timeout; incremental `applyAndDiff`.
- **37**: token httpOnly-cookie migration; SW cache per-user + logout clearing; CSP/HSTS + proxy config.
- **38**: Dockerfile EXPOSE/HEALTHCHECK/roles env + `/metrics` export matching alerts.yml.
- **39**: CI: frontend build/lint/test, pinned SHAs, `go test -race`, govulncheck pin.
- **40**: S3 client timeout/hash-verify/retries.
- **41**: prod config guards (registrar+Paystack keys required, no http:// S3, DB sslmode).
- **42**: LAUNCH_READINESS overstated items re-checked with tests.
- **43**: missing-features decision pass (labels, scheduled send, passkeys, TOTP QR …).

## Verification performed

- `go build ./...` + `go vet ./internal/...` clean at `1dfb0ae`.
- Focused suites green: store (lifecycle, rate-event, invoice numbers), api
  (remoteIP), krypto, tlsmgr, dnssvc (all), trackingd, migrator (all incl.
  worker path), outbound (egress/webhook), smtpin (DNSBL/malware), e2e
  (registrar guards, impersonation, billing webhook, MFA hardening, API-key
  scopes, pause reason, phase-12 console) and the earlier full sweep; the two
  regressions that sweep surfaced (webhook validation ordering, billing test)
  were fixed and re-run.
- Full `make check` + a fresh full-e2e pass on the final tree is the one
  remaining gate before release — run `SYNKRA_MAIL_TEST_URL=... make check`.


## Fix-list v2 re-audit (30 Nov 2026) — status

Code-only re-audit by the auditor; items fixed in this pass, one commit each:

| Item | Status | Where proven |
| --- | --- | --- |
| N1 | **fixed + tested** | `cappedListener.Accept` closes over-cap connections and keeps looping (a single client can no longer kill the process); `main.go` never `log.Fatalf`s on temporary listener errors. `TestOverCapDoesNotKillServer`. |
| N2 | **fixed + tested** | Real 465/993 implicit-TLS listeners wired in `cmd/maild/main.go` (guarded by `TLSEnabled`); the status row for audit item 5 above is corrected. `TestSubmissionImplicitTLSHandshake`, `TestIMAPImplicitTLSHandshake`. |
| N3 | **fixed + tested** | Org address create + member set verify every mailbox id belongs to the caller's org inside the transaction. `TestV2N3CrossTenantAddressRefused`. |
| N4 + N11 | **fixed + tested** | Role hierarchy: admins cannot act on owners, role changes are owner-only, the last owner cannot be demoted. `TestV2N4RoleHierarchyMatrix`. |
| N5 + N10 | **fixed + tested** | `orgConsoleGuard` covers every `/org/*` route: admin-only, anti-impersonation, default-deny API-key scopes (GET=read, mutations=write). `TestV2N5ConsoleGuardScopes`. |
| N6 | **fixed** | `genTempPassword` is 16 chars from `crypto/rand` (was `time.Now().UnixNano()` — fully predictable). Reset-link-on-first-login flow remains open (see remaining). |
| N7 | **fixed** | IP allowlist uses the shared trusted-proxy-aware `remoteIP` and fails closed on any parse/lookup error. |
| N8 | **fixed (SSRF part)** | SSO metadata test uses the vetted dialer, refuses redirects, caps the response. SSO is still not enforced at login — documented in DECISIONS.md (build or hide before launch). |
| N9 | **fixed** | Audit rows carry the real impersonation flag (`ac.Impersonating()`, no more hardcoded `false`); a non-empty reason was already required to start impersonation (re-verified). |
| N12 | **fixed + tested indirectly** | MTA-STS fetch: vetted dialer, no redirects, full bounded read (multi-chunk policies no longer truncated), bounded policy cache with expiry sweep. |
| N14 | **fixed + tested** | DNSBL accepts only 127.0.0.0/8 listings, treats 127.255.255.x as an error, cache is bounded with expiry sweep. `TestV2N14DNSBLListingJudgement`, `TestV2N14DNSBLCacheBounded`. |
| N15 | **fixed + tested** | Login lockout counts (email, ip) pairs — third-party failures cannot lock a victim out; partial index added (migration 016). `TestV2N15LockoutIsPerSourceIP`. |
| N16 | **fixed + tested** | tlsmgr modtimes moved under the entry mutex; concurrent handshake+reload test run under `-race`. `TestConcurrentHandshakeAndReload`. |
| N19 | **fixed** | `-healthcheck` loads config, pings Postgres, dials every configured listener; non-zero exit on any failure. |
| N20 | **resolved (removed)** | `deploy/alerts.yml` referenced `synkra_*` metrics that no endpoint exports — deleted per the audit's alternative; decision recorded. |

**Verified without changes:** item 7 (egress vetted dialer used by migrator probe and worker), item 13 (webhook amount/currency match the invoice; signature check from item 11), item 16 (TOTP reuse guard persists the last window per user — `Get/SetTOTPLastWindow`; the v2 audit read a pre-fix snapshot), N21 (Dockerfile `EXPOSE 993` is now truthful after N2).

**Still open:** N6 residual (force-change + emailed reset link), N8 residual (SSO enforcement at login), N17 (tarpit concurrency cap), N18 (signature policy / distribution lists / continuity routing — build or hide), N22 (final read pass: fetch.go, mimeutil internals, oner wire format, migration SQL, console frontend, restore tooling), RLS on tenant tables (item 33 Stage-B), `/metrics` endpoint.
