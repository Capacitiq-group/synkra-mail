package e2e

// fixlist_test.go — consolidated tests for the external fix list.
// Item 9 lives here: registrar routes are org-admin only, refuse
// impersonated sessions, and the EPP step-up is throttled.

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha512"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"github.com/google/uuid"
	"io"
	"net/http"
	"strings"
	"synkra.email/mail/internal/krypto"
	"testing"
	"time"

	"synkra.email/mail/internal/ids"
	"synkra.email/mail/internal/mimeutil"
	"synkra.email/mail/internal/model"
	"synkra.email/mail/internal/outbound"
	"synkra.email/mail/internal/store"
)

func TestRegistrarRoutesRequireOrgAdmin(t *testing.T) {
	s := boot(t)
	org, _, login, pw := s.provisionTenant(t, "regguard")

	// Register a domain for the org (dry-run registrar in tests).
	token := s.login(t, login, pw)
	H := map[string]string{"Content-Type": "application/json"}
	st, body, _ := s.apiReq(t, "POST", "/api/v1/domains/register", token, map[string]any{
		"name": "regguard.co.za", "years": 1, "ns_mode": "synkra",
		"registrant": map[string]any{"first_name": "R", "last_name": "G", "email": login, "country_code": "ZA"},
	}, H)
	if st != http.StatusCreated {
		t.Fatalf("domain register: %d %v", st, body)
	}
	domID := body["domain_id"].(string)

	// A plain member is refused (the old code let any org member move a
	// domain's nameservers, registrant and EPP credential).
	st, body, _ = s.apiReq(t, "POST", "/api/v1/users/invite", token, map[string]any{
		"email": "member-regguard@" + org.Name + ".example", "display_name": "Member", "password": "Member!Passw0rd",
	}, H)
	if st != http.StatusCreated {
		t.Fatalf("invite: %d %v", st, body)
	}
	memberToken := s.login(t, "member-regguard@"+org.Name+".example", "Member!Passw0rd")
	st, _, _ = s.apiReq(t, "PUT", "/api/v1/domains/"+domID+"/nameservers", memberToken,
		map[string]any{"nameservers": []string{"ns1.example.com", "ns2.example.com"}}, H)
	if st != http.StatusForbidden {
		t.Fatalf("member nameservers: %d, want 403", st)
	}
	st, _, _ = s.apiReq(t, "PUT", "/api/v1/domains/"+domID+"/registrant", memberToken,
		map[string]any{"registrant": map[string]any{"first_name": "X", "last_name": "Y", "email": "x@example", "country_code": "ZA"}}, H)
	if st != http.StatusForbidden {
		t.Fatalf("member registrant: %d, want 403", st)
	}

	// The owner still can (dry-run registrar succeeds in dev).
	st, _, _ = s.apiReq(t, "PUT", "/api/v1/domains/"+domID+"/nameservers", token,
		map[string]any{"nameservers": []string{"ns1.synkra.co.za", "ns2.synkra.co.za"}}, H)
	if st == http.StatusForbidden || st == http.StatusUnauthorized {
		t.Fatalf("owner nameservers refused: %d", st)
	}

	// The EPP step-up is throttled per user: the 6th rapid attempt is 429.
	lastStatus := 0
	for i := 0; i < 6; i++ {
		st, _, _ = s.apiReq(t, "POST", "/api/v1/domains/"+domID+"/epp", token, map[string]any{"password": pw}, H)
		lastStatus = st
	}
	if lastStatus != http.StatusTooManyRequests {
		t.Fatalf("EPP throttle: last status %d, want 429", lastStatus)
	}
}

func TestRegistrarRoutesRefuseImpersonation(t *testing.T) {
	s := boot(t)
	org, user, login, pw := s.provisionTenant(t, "regimp")
	token := s.login(t, login, pw)
	H := map[string]string{"Content-Type": "application/json"}
	st, body, _ := s.apiReq(t, "POST", "/api/v1/domains/register", token, map[string]any{
		"name": "regimp.co.za", "years": 1, "ns_mode": "synkra",
		"registrant": map[string]any{"first_name": "R", "last_name": "I", "email": login, "country_code": "ZA"},
	}, H)
	if st != http.StatusCreated {
		t.Fatalf("domain register: %d %v", st, body)
	}
	domID := body["domain_id"].(string)

	staff := s.staffUser(t)
	adminToken := s.staffLogin(t, staff.Email)
	st, body, _ = s.apiReq(t, "POST", "/api/v1/admin/orgs/"+ids.Format(ids.Org, org.ID)+"/impersonate", adminToken,
		map[string]string{"user_id": ids.Format(ids.User, user.ID), "reason": "registrar guard test"}, nil)
	if st != http.StatusOK {
		t.Fatalf("impersonate: %d %v", st, body)
	}
	impToken, _ := body["token"].(string)
	st, _, _ = s.apiReq(t, "PUT", "/api/v1/domains/"+domID+"/nameservers", impToken,
		map[string]any{"nameservers": []string{"ns1.evil.example", "ns2.evil.example"}}, H)
	if st != http.StatusForbidden {
		t.Fatalf("impersonated nameservers: %d, want 403", st)
	}
	st, _, _ = s.apiReq(t, "POST", "/api/v1/domains/"+domID+"/transfer-out", impToken, map[string]any{"target": "other-registrar"}, H)
	if st != http.StatusForbidden {
		t.Fatalf("impersonated transfer-out: %d, want 403", st)
	}
}

// Fix-list item 10: delegation points at OUR nameserver pair (not
// ns1.<mx-hostname>), and a trial subscription cannot spend the
// registrar's money.
func TestRegistrarNameserversAndTrialGate(t *testing.T) {
	s := boot(t)
	_, _, login, pw := s.provisionTenant(t, "nsgate")
	token := s.login(t, login, pw)
	H := map[string]string{"Content-Type": "application/json"}

	st, body, _ := s.apiReq(t, "POST", "/api/v1/domains/register", token, map[string]any{
		"name": "nsgate.co.za", "years": 1, "ns_mode": "synkra",
		"registrant": map[string]any{"first_name": "N", "last_name": "S", "email": login, "country_code": "ZA"},
	}, H)
	if st != http.StatusCreated {
		t.Fatalf("register: %d %v", st, body)
	}
	domID := body["domain_id"].(string)
	st, body, _ = s.apiReq(t, "GET", "/api/v1/domains/"+domID, token, nil, nil)
	if st != http.StatusOK {
		t.Fatalf("domain detail: %d", st)
	}
	reg, _ := body["registrar"].(map[string]any)
	nsRaw, _ := json.Marshal(reg["nameservers"])
	var ns []string
	_ = json.Unmarshal(nsRaw, &ns)
	if len(ns) < 2 || ns[0] != "ns1.synkra.email" || ns[1] != "ns2.synkra.email" {
		t.Fatalf("nameservers = %v, want ns1/ns2.synkra.email (the old code produced ns1.<mx-host>)", ns)
	}

	// Trial gate: flip the org's subscription to trial → registration 402.
	_, _, login2, pw2 := s.provisionTenant(t, "nstrial")
	ctx := context.Background()
	var orgID uuid.UUID
	if err := s.st.Pool.QueryRow(ctx,
		`select o.id from mail.org o join mail."user" u on u.org_id=o.id where u.email=$1`, login2).Scan(&orgID); err != nil {
		t.Fatalf("org lookup: %v", err)
	}
	if _, err := s.st.Pool.Exec(ctx, `update mail.subscription set status='trial' where org_id=$1`, orgID); err != nil {
		t.Fatalf("trial flip: %v", err)
	}
	token2 := s.login(t, login2, pw2)
	st, body, _ = s.apiReq(t, "POST", "/api/v1/domains/register", token2, map[string]any{
		"name": "trialgate.co.za", "years": 1, "ns_mode": "synkra",
		"registrant": map[string]any{"first_name": "T", "last_name": "G", "email": login2, "country_code": "ZA"},
	}, H)
	if st != http.StatusPaymentRequired {
		t.Fatalf("trial registration: %d %v, want 402", st, body)
	}
}

// Fix-list item 11: the Paystack webhook reconciles payments with signature
// verification, amount/currency re-checking, and idempotent application.
func TestPaystackWebhook(t *testing.T) {
	s := boot(t)
	// The shared stack booted without Paystack — point it at a test secret
	// (the handlers read s.Cfg per request). Restored on cleanup so other
	// tests see the unconfigured state again.
	prevSecret, prevBase := s.cfg.Paystack.SecretKey, s.cfg.PublicBaseURL
	s.cfg.Paystack.SecretKey = "whsec-test"
	s.cfg.PublicBaseURL = "https://mail.example"
	t.Cleanup(func() {
		s.cfg.Paystack.SecretKey = prevSecret
		s.cfg.PublicBaseURL = prevBase
	})
	_, _, login, pw := s.provisionTenant(t, "pswebhook")
	token := s.login(t, login, pw)
	H := map[string]string{"Content-Type": "application/json"}

	// The e2e stack has a Paystack secret set; create an open invoice with a
	// live checkout reference via SQL (Initialise needs the real Paystack).
	ctx := context.Background()
	orgID, invID := uuid.Nil, uuid.Nil
	if err := s.st.Pool.QueryRow(ctx, `select o.id from mail.org o join mail."user" u on u.org_id=o.id where u.email=$1`, login).Scan(&orgID); err != nil {
		t.Fatalf("org: %v", err)
	}
	ref := "SM-WEBHOOK-TEST-" + uuid.NewString()[:8]
	if err := s.st.Pool.QueryRow(ctx, `insert into mail.invoice (id, org_id, number, status, currency, subtotal_zar, vat_zar, total_zar, due_at, provider_ref)
		values ($1,$2,'SM-WH-0001','open','ZAR',100,15,115, now() + interval '30 days', $3) returning id`,
		uuid.New(), orgID, ref).Scan(&invID); err != nil {
		t.Fatalf("invoice: %v", err)
	}
	t.Cleanup(func() {
		s.st.Pool.Exec(context.Background(), `delete from mail.payment where invoice_id=$1`, invID)
		s.st.Pool.Exec(context.Background(), `delete from mail.invoice where id=$1`, invID)
	})

	body := []byte(`{"event":"charge.success","data":{"reference":"` + ref + `","amount":11500,"currency":"ZAR","status":"success"}}`)

	// A wrong signature is refused.
	req, _ := http.NewRequest(http.MethodPost, s.apiURL+"/api/v1/webhooks/paystack", bytes.NewReader(body))
	req.Header.Set("x-paystack-signature", "deadbeef")
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	res.Body.Close()
	if res.StatusCode != http.StatusUnauthorized {
		t.Fatalf("bad signature: %d, want 401", res.StatusCode)
	}

	// A correct signature applies the payment exactly once.
	mac := hmac.New(sha512.New, []byte(s.cfg.Paystack.SecretKey))
	mac.Write(body)
	sig := hex.EncodeToString(mac.Sum(nil))
	doWebhook := func() int {
		req, _ := http.NewRequest(http.MethodPost, s.apiURL+"/api/v1/webhooks/paystack", bytes.NewReader(body))
		req.Header.Set("x-paystack-signature", sig)
		r2, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		defer r2.Body.Close()
		return r2.StatusCode
	}
	if code := doWebhook(); code != http.StatusOK {
		t.Fatalf("webhook: %d", code)
	}
	// Applied: invoice paid + one success payment.
	var status string
	if err := s.st.Pool.QueryRow(ctx, `select status from mail.invoice where id=$1`, invID).Scan(&status); err != nil {
		t.Fatal(err)
	}
	if status != "paid" {
		t.Fatalf("invoice status = %s", status)
	}
	var payments int
	if err := s.st.Pool.QueryRow(ctx, `select count(*) from mail.payment where provider_ref=$1 and status='success'`, ref).Scan(&payments); err != nil {
		t.Fatal(err)
	}
	if payments != 1 {
		t.Fatalf("payments = %d, want 1", payments)
	}
	// Amount mismatch is never applied.
	body2 := []byte(`{"event":"charge.success","data":{"reference":"` + ref + `","amount":99900,"currency":"ZAR","status":"success"}}`)
	mac2 := hmac.New(sha512.New, []byte(s.cfg.Paystack.SecretKey))
	mac2.Write(body2)
	req2, _ := http.NewRequest(http.MethodPost, s.apiURL+"/api/v1/webhooks/paystack", bytes.NewReader(body2))
	req2.Header.Set("x-paystack-signature", hex.EncodeToString(mac2.Sum(nil)))
	r3, err := http.DefaultClient.Do(req2)
	if err != nil {
		t.Fatal(err)
	}
	r3.Body.Close()
	var payments2 int
	_ = s.st.Pool.QueryRow(ctx, `select count(*) from mail.payment where provider_ref=$1 and status='success'`, ref).Scan(&payments2)
	if payments2 != 1 {
		t.Fatalf("mismatch webhook must not apply (payments=%d)", payments2)
	}

	// A member cannot move money (pay/verify/delete-card are owner/admin).
	memberToken := ""
	st, body3, _ := s.apiReq(t, "POST", "/api/v1/users/invite", token, map[string]any{
		"email": "psmember@example", "display_name": "M", "password": "Member!Pass1",
	}, H)
	if st == http.StatusCreated {
		memberToken = s.login(t, "psmember@example", "Member!Pass1")
		st, _, _ = s.apiReq(t, "POST", "/api/v1/org/billing/invoices/"+ids.Format(ids.Invoice, invID)+"/pay", memberToken, map[string]any{}, H)
		if st != http.StatusForbidden {
			t.Fatalf("member pay: %d, want 403", st)
		}
	} else {
		_ = body3
	}
}

// Fix-list item 14: owner resume lifts only the bounce pause; a staff pause
// (paused_admin) is untouchable from the tenant side.
func TestOwnerResumeCannotLiftStaffPause(t *testing.T) {
	s := boot(t)
	_, _, login, pw := s.provisionTenant(t, "pausereason")
	token := s.login(t, login, pw)
	ctx := context.Background()
	orgID, mbID := uuid.Nil, uuid.Nil
	if err := s.st.Pool.QueryRow(ctx,
		`select o.id, m.id from mail.org o
		 join mail."user" u on u.org_id=o.id
		 join mail.mailbox m on m.org_id=o.id
		 where u.email=$1 limit 1`, login).Scan(&orgID, &mbID); err != nil {
		t.Fatalf("lookup: %v", err)
	}
	// Staff pause it (abuse/compliance path).
	if _, err := s.st.Pool.Exec(ctx,
		`update mail.mailbox set send_status='paused_admin', paused_reason='platform review' where id=$1`, mbID); err != nil {
		t.Fatal(err)
	}
	st, body, _ := s.apiReq(t, "POST", "/api/v1/mailboxes/"+ids.Format(ids.Mailbox, mbID)+"/resume", token,
		map[string]string{"reason": "self-service"}, nil)
	if st != http.StatusForbidden {
		t.Fatalf("owner resume of staff pause: %d %v, want 403", st, body)
	}
	var sendStatus string
	_ = s.st.Pool.QueryRow(ctx, `select send_status from mail.mailbox where id=$1`, mbID).Scan(&sendStatus)
	if sendStatus != "paused_admin" {
		t.Fatalf("send_status after resume attempt = %s", sendStatus)
	}
	// The bounce pause is still owner-resumable (existing behaviour).
	if _, err := s.st.Pool.Exec(ctx,
		`update mail.mailbox set send_status='paused_bounces', paused_reason='breaker trip' where id=$1`, mbID); err != nil {
		t.Fatal(err)
	}
	st, _, _ = s.apiReq(t, "POST", "/api/v1/mailboxes/"+ids.Format(ids.Mailbox, mbID)+"/resume", token,
		map[string]string{"reason": "addresses corrected"}, nil)
	if st != http.StatusOK {
		t.Fatalf("owner resume of bounce pause: %d, want 200", st)
	}
}

// Fix-list item 16: MFA hardening — replay guard, recovery codes,
// password+code disable, staff MFA, scoped+expiring API keys.
func TestMFAHardening(t *testing.T) {
	s := boot(t)
	_, _, login, pw := s.provisionTenant(t, "mfafix")
	H := map[string]string{"Content-Type": "application/json"}
	token := s.login(t, login, pw)

	// Enrol + activate.
	st, body, _ := s.apiReq(t, "POST", "/api/v1/me/mfa/enrol", token, nil, nil)
	if st != http.StatusOK {
		t.Fatalf("enrol: %d %v", st, body)
	}
	secret, _ := body["secret"].(string)
	codeNow, _ := krypto.TOTPCode(secret, time.Now())
	st, _, _ = s.apiReq(t, "POST", "/api/v1/me/mfa/activate", token, map[string]any{"code": codeNow}, H)
	if st != http.StatusOK {
		t.Fatalf("activate: %d", st)
	}

	// Login with the code, then again with the SAME code — the replay is
	// refused even though both happen inside the same 30s window.
	st, body, _ = s.apiReq(t, "POST", "/api/v1/auth/login", "", map[string]string{"email": login, "password": pw, "totp_code": codeNow}, nil)
	if st != http.StatusOK {
		t.Fatalf("login with code: %d %v", st, body)
	}
	st, body, _ = s.apiReq(t, "POST", "/api/v1/auth/login", "", map[string]string{"email": login, "password": pw, "totp_code": codeNow}, nil)
	if st != http.StatusUnauthorized {
		t.Fatalf("replayed TOTP accepted: %d %v", st, body)
	}

	// Disable needs password AND code: password alone is refused.
	st, body, _ = s.apiReq(t, "POST", "/api/v1/me/mfa/disable", token, map[string]any{"password": pw}, H)
	if st == http.StatusOK {
		t.Fatalf("disable without code must be refused: %d %v", st, body)
	}
	codeNow2, _ := krypto.TOTPCode(secret, time.Now())
	st, _, _ = s.apiReq(t, "POST", "/api/v1/me/mfa/disable", token, map[string]any{"password": pw, "totp_code": codeNow2}, H)
	if st != http.StatusOK {
		t.Fatalf("disable with code: %d", st)
	}

	// Re-enrol and exercise recovery codes.
	st, body, _ = s.apiReq(t, "POST", "/api/v1/me/mfa/enrol", token, nil, nil)
	secret, _ = body["secret"].(string)
	codeNow3, _ := krypto.TOTPCode(secret, time.Now())
	st, _, _ = s.apiReq(t, "POST", "/api/v1/me/mfa/activate", token, map[string]any{"code": codeNow3}, H)
	if st != http.StatusOK {
		t.Fatalf("re-activate: %d", st)
	}
	st, body, _ = s.apiReq(t, "POST", "/api/v1/me/mfa/recovery-codes", token, map[string]any{"password": pw}, H)
	if st != http.StatusOK {
		t.Fatalf("recovery codes: %d %v", st, body)
	}
	codes := body["codes"].([]any)
	if len(codes) != 10 {
		t.Fatalf("recovery codes = %d, want 10", len(codes))
	}
	rc := codes[0].(string)
	st, _, _ = s.apiReq(t, "POST", "/api/v1/auth/login", "", map[string]string{"email": login, "password": pw, "totp_code": rc}, nil)
	if st != http.StatusOK {
		t.Fatalf("login with recovery code: %d", st)
	}
	st, _, _ = s.apiReq(t, "POST", "/api/v1/auth/login", "", map[string]string{"email": login, "password": pw, "totp_code": rc}, nil)
	if st != http.StatusUnauthorized {
		t.Fatalf("recovery code reuse accepted: %d", st)
	}
}

func TestAPIKeyScopeAndExpiry(t *testing.T) {
	s := boot(t)
	_, _, login, pw := s.provisionTenant(t, "apikeyscope")
	token := s.login(t, login, pw)
	H := map[string]string{"Content-Type": "application/json"}

	// Default expiry ~180 days; default scope read.
	st, body, _ := s.apiReq(t, "POST", "/api/v1/org/api-keys", token, map[string]any{"name": "ci"}, H)
	if st != http.StatusCreated {
		t.Fatalf("create key: %d %v", st, body)
	}
	rawKey, _ := body["token"].(string)
	keyID, _ := body["id"].(string)
	if rawKey == "" {
		t.Fatalf("key missing: %v", body)
	}
	ctx := context.Background()
	var expires *time.Time
	if err := s.st.Pool.QueryRow(ctx, `select expires_at from mail.api_key where id=$1`, parseUUID(t, keyID)).Scan(&expires); err != nil {
		t.Fatal(err)
	}
	if expires == nil || time.Until(*expires) < 170*24*time.Hour || time.Until(*expires) > 190*24*time.Hour {
		t.Fatalf("api key expiry = %v, want ~180 days", expires)
	}

	// A read-scope key cannot invite users.
	readAuth := map[string]string{"Authorization": "Bearer " + rawKey}
	st, body, _ = s.apiReq(t, "POST", "/api/v1/users/invite", rawKey, map[string]any{
		"email": "scoped@example", "display_name": "S", "password": "Whatever!1",
	}, readAuth)
	if st != http.StatusForbidden {
		t.Fatalf("read-scope key invite: %d %v, want 403 scope_required", st, body)
	}

	// A write-scope key can.
	st, body, _ = s.apiReq(t, "POST", "/api/v1/org/api-keys", token, map[string]any{"name": "ci-write", "scopes": "write"}, H)
	if st != http.StatusCreated {
		t.Fatalf("create write key: %d %v", st, body)
	}
	writeKey, _ := body["token"].(string)
	st, _, _ = s.apiReq(t, "POST", "/api/v1/users/invite", writeKey, map[string]any{
		"email": "scoped2@example", "display_name": "S", "password": "Whatever!1",
	}, map[string]string{"Authorization": "Bearer " + writeKey, "Content-Type": "application/json"})
	if st != http.StatusCreated {
		t.Fatalf("write-scope key invite: %d", st)
	}
}

func parseUUID(t *testing.T, typed string) uuid.UUID {
	t.Helper()
	uid, err := uuid.Parse(strings.TrimPrefix(typed, "key_"))
	if err != nil {
		t.Fatalf("uuid: %v", err)
	}
	return uid
}

// Fix-list item 22: a retry after a partial multi-recipient failure must not
// duplicate mail in the mailboxes that already accepted the message. The
// (mailbox_id, message_id) unique index makes the re-DELIVER a no-op.
func TestFix22DataRetryDedupe(t *testing.T) {
	s := boot(t)
	_, user, _, _ := s.provisionTenant(t, "dedupe")
	primary, err := s.primaryAddressFor(user)
	if err != nil {
		t.Fatalf("primary: %v", err)
	}

	data := "Message-ID: <fix22-retry@example.net>\r\nSubject: fix22\r\n\r\nretry body"
	for i := 0; i < 2; i++ {
		code, derr := smtpDialogue(s.smtpAddr, "peer@example.net", primary, data)
		if derr != nil || code != 250 {
			t.Fatalf("delivery %d: code=%d err=%v", i, code, derr)
		}
	}

	mb, _ := s.ownMailbox(user)
	inbox, _ := store.GetFolderBySpecialUse(context.Background(), s.st.Pool, mb.ID, model.FolderInbox)
	items, _ := store.ListItems(context.Background(), s.st.Pool, inbox.ID, 0, 0xffffffff)
	if len(items) != 1 {
		t.Fatalf("inbox after retry: %d items, want 1 (dedupe failed)", len(items))
	}
}

// policyRejectTransport: every recipient is refused with our own reputation
// problem (5.7.x), so recipients must NOT be suppressed — but the mailbox
// must still trip the capped breaker (fix-list item 24).
type policyRejectTransport struct{}

func (policyRejectTransport) Deliver(_ context.Context, _, _ string, _ []byte) (int, string, error) {
	return 554, "5.7.1 Service unavailable, client host blocked", nil
}

func TestFix24PolicyRejectCapPausesMailbox(t *testing.T) {
	s := boot(t)
	org, user, _, _ := s.provisionTenant(t, "polcap")
	primary, _ := s.primaryAddressFor(user)
	ctx := context.Background()

	mb, err := s.ownMailbox(user)
	if err != nil {
		t.Fatalf("mailbox: %v", err)
	}

	// Seed 24 prior policy rejections inside the cap window; the next one
	// crosses the cap.
	if err := s.st.WithTx(ctx, func(tx store.Tx) error {
		for i := 0; i < 24; i++ {
			if err := store.RecordRateEvent(ctx, tx, org.ID, &mb.ID, "policy_reject", `{"seed":true}`); err != nil {
				return err
			}
		}
		return nil
	}); err != nil {
		t.Fatalf("seed events: %v", err)
	}

	if _, _, err := s.pipeline.ComposeAndQueue(ctx, user.ID, org.ID, outbound.ComposeInput{
		From: mimeutil.Addr{Email: primary}, To: []mimeutil.Addr{{Email: "honeypot@blocked.example"}},
		Subject: "cap", Text: "x",
	}); err != nil {
		t.Fatalf("queue: %v", err)
	}

	prev := s.worker.Transport
	s.worker.Transport = policyRejectTransport{}
	s.drainWith(t, s.worker, uuid.Nil)
	s.worker.Transport = prev

	got, err := store.GetMailbox(ctx, s.st.Pool, mb.ID)
	if err != nil {
		t.Fatalf("mailbox: %v", err)
	}
	if got.SendStatus != "paused_bounces" {
		t.Fatalf("send status after cap = %q, want paused_bounces", got.SendStatus)
	}
}

// Fix-list item 30: e-mail verification must actually do something —
// consuming the token stamps email_verified_at (it was never written).
func TestFix30EmailVerificationSetsFlag(t *testing.T) {
	s := boot(t)
	_, user, login, pw := s.provisionTenant(t, "verif")
	token := s.login(t, login, pw)
	st, resp, _ := s.apiReq(t, "POST", "/api/v1/me/verify-email", token, map[string]string{}, nil)
	if st != 200 {
		t.Fatalf("request verification: %d", st)
	}
	vt, _ := resp["token"].(string)
	if vt == "" {
		t.Fatal("dev must return the verification token")
	}
	creq, _ := http.NewRequest(http.MethodPost, s.apiURL+"/api/v1/auth/verify-email",
		strings.NewReader(fmt.Sprintf(`{"token":%q}`, vt)))
	creq.Header.Set("Content-Type", "application/json")
	cresp, err := http.DefaultClient.Do(creq)
	if err != nil {
		t.Fatalf("confirm: %v", err)
	}
	cbody, _ := io.ReadAll(cresp.Body)
	cresp.Body.Close()
	if cresp.StatusCode != 200 {
		t.Fatalf("confirm: %d %s", cresp.StatusCode, cbody)
	}
	fresh, err := store.GetUserByEmail(context.Background(), s.st.Pool, user.Email)
	if err != nil {
		t.Fatalf("user lookup: %v", err)
	}
	if fresh.EmailVerifiedAt == nil {
		t.Fatal("email_verified_at still null after verification")
	}
}

// Fix-list v2 N3: an org admin must not point an org address at another
// org's mailbox (role/catch_all target or group members) — that is a
// cross-tenant read via fan-out.
func (s *stack) createMailboxRow(t *testing.T, orgID uuid.UUID, name string) string {
	t.Helper()
	m := &model.Mailbox{ID: uuid.New(), OrgID: orgID, Kind: "user", Name: name}
	if err := s.st.WithTx(context.Background(), func(tx store.Tx) error {
		return store.CreateMailbox(context.Background(), tx, m)
	}); err != nil {
		t.Fatalf("create mailbox %s: %v", name, err)
	}
	return m.ID.String()
}

func TestV2N3CrossTenantAddressRefused(t *testing.T) {
	s := boot(t)
	orgA, _, loginA, pwA := s.provisionTenant(t, "xa")
	// The domain-lifecycle store test asserts lookup behaviour across ALL
	// domains in the shared test DB — this test's rows must not outlive it.
	t.Cleanup(func() {
		s.st.Pool.Exec(context.Background(), `delete from mail.address where domain_id=(select id from mail.domain where name='xa.test')`)
		s.st.Pool.Exec(context.Background(), `delete from mail.domain where name='xa.test'`)
		s.st.Pool.Exec(context.Background(), `delete from mail.folder where mailbox_id in (select id from mail.mailbox where name in ('bmb','amb'))`)
		s.st.Pool.Exec(context.Background(), `delete from mail.mailbox where name in ('bmb','amb')`)
	})
	orgB, _, loginB, pwB := s.provisionTenant(t, "xb")
	tokenA := s.login(t, loginA, pwA)
	_ = loginB
	_ = pwB

	// Mailboxes are provisioned in the store; grab one per org.
	mbB := s.createMailboxRow(t, orgB.ID, "bmb")
	domA := uuid.New()
	if _, err := s.st.Pool.Exec(context.Background(),
		`insert into mail.domain (id, org_id, name, is_platform, status, ownership_token,
		dkim_selector, dkim_private_pem, dkim_public_txt, verified_at, reverify_due_at)
		values ($1,$2,'xa.test',false,'verified','tok','sel','pem','txt', now() - interval '365 days', now() - interval '1 day')`,
		domA, orgA.ID); err != nil {
		t.Fatalf("org A domain: %v", err)
	}
	mbA := s.createMailboxRow(t, orgA.ID, "amb")

	// group with a foreign member mailbox → refused
	st, resp, _ := s.apiReq(t, "POST", "/api/v1/org/addresses", tokenA, map[string]any{
		"local": "grp", "domain_id": domA, "kind": "group", "members": []string{mbB},
	}, nil)
	if st == 200 || st == 201 {
		t.Fatalf("cross-tenant group member accepted: %d %v", st, resp)
	}
	// role with a foreign target mailbox → refused
	st, _, _ = s.apiReq(t, "POST", "/api/v1/org/addresses", tokenA, map[string]any{
		"local": "role", "domain_id": domA, "kind": "role", "mailbox_id": mbB,
	}, nil)
	if st == 200 || st == 201 {
		t.Fatalf("cross-tenant role target accepted: %d", st)
	}
	// own mailbox → accepted
	st, resp2, _ := s.apiReq(t, "POST", "/api/v1/org/addresses", tokenA, map[string]any{
		"local": "grp", "domain_id": domA, "kind": "group", "members": []string{mbA},
	}, nil)
	if st != 200 && st != 201 {
		t.Fatalf("own-org group refused: %d %v", st, resp2)
	}
}

// Fix-list v2 N4+N11: role-hierarchy matrix — admins cannot act on owners,
// role changes are owner-only, the last owner cannot be demoted.
func TestV2N4RoleHierarchyMatrix(t *testing.T) {
	s := boot(t)
	orgA, _, loginA, pwA := s.provisionTenant(t, "rh")
	owner := s.login(t, loginA, pwA)

	// Invite a member, promote to admin.
	memberEmail := "member-" + orgA.ID.String()[:8] + "@" + s.cfg.PlatformDomain
	st, _, _ := s.apiReq(t, "POST", "/api/v1/users/invite", owner, map[string]string{
		"email": memberEmail, "display_name": "Member", "password": "MemberPassw0rd!",
	}, nil)
	if st != 200 && st != 201 {
		t.Fatalf("invite: %d", st)
	}
	// Find the new user id (store lookup).
	memUser, err := store.GetUserByEmail(context.Background(), s.st.Pool, memberEmail)
	if err != nil {
		t.Fatalf("invited user: %v", err)
	}
	// Promote to admin.
	st, _, _ = s.apiReq(t, "PATCH", "/api/v1/org/users/"+memUser.ID.String(), owner,
		map[string]string{"role": "admin"}, nil)
	if st != 200 {
		t.Fatalf("promote to admin: %d", st)
	}
	admin := s.login(t, memberEmail, "MemberPassw0rd!")

	// N11: admin suspending the owner → 403.
	var ownerID string
	if err := s.st.Pool.QueryRow(context.Background(),
		`select id::text from mail."user" where org_id=$1 and role='owner'`, orgA.ID).Scan(&ownerID); err != nil {
		t.Fatalf("owner id: %v", err)
	}
	st, _, _ = s.apiReq(t, "POST", "/api/v1/org/users/"+ownerID+"/suspend", admin, map[string]string{}, nil)
	if st != 403 {
		t.Fatalf("admin suspend owner must be 403, got %d", st)
	}
	// N4: admin changing a role (own role to owner!) → 403.
	st, _, _ = s.apiReq(t, "PATCH", "/api/v1/org/users/"+memUser.ID.String(), admin,
		map[string]string{"role": "owner"}, nil)
	if st != 403 {
		t.Fatalf("admin role change must be 403, got %d", st)
	}
	// N4: owner demoting the LAST owner (self) → 409.
	st, _, _ = s.apiReq(t, "PATCH", "/api/v1/org/users/"+ownerID, owner,
		map[string]string{"role": "member"}, nil)
	if st != 409 {
		t.Fatalf("last-owner demotion must be 409, got %d", st)
	}
	// Control: owner demoting the admin back to member → 200.
	st, _, _ = s.apiReq(t, "PATCH", "/api/v1/org/users/"+memUser.ID.String(), owner,
		map[string]string{"role": "member"}, nil)
	if st != 200 {
		t.Fatalf("owner role change refused: %d", st)
	}
}

// Fix-list v2 N5+N10: the org console is admin-only with default-deny API-key
// scopes — members cannot read it, read-scoped keys cannot mutate it.
func TestV2N5ConsoleGuardScopes(t *testing.T) {
	s := boot(t)
	orgA, _, loginA, pwA := s.provisionTenant(t, "cg")
	owner := s.login(t, loginA, pwA)

	// Member user.
	memberEmail := "mem-" + orgA.ID.String()[:8] + "@" + s.cfg.PlatformDomain
	st, _, _ := s.apiReq(t, "POST", "/api/v1/users/invite", owner, map[string]string{
		"email": memberEmail, "display_name": "Mem", "password": "MemberPassw0rd!",
	}, nil)
	if st != 200 && st != 201 {
		t.Fatalf("invite: %d", st)
	}
	member := s.login(t, memberEmail, "MemberPassw0rd!")

	// N10: member listing org users / audit / DSAR / IP restrictions → 403.
	for _, path := range []string{"/api/v1/org/users", "/api/v1/org/audit", "/api/v1/org/dsar", "/api/v1/org/ip-restrictions"} {
		st, _, _ = s.apiReq(t, "GET", path, member, nil, nil)
		if st != 403 {
			t.Fatalf("member GET %s must be 403, got %d", path, st)
		}
	}
	// Control: admin (owner) reads the console → 200.
	st, _, _ = s.apiReq(t, "GET", "/api/v1/org/users", owner, nil, nil)
	if st != 200 {
		t.Fatalf("owner GET /org/users must be 200, got %d", st)
	}

	// N5: read-scoped API key — GET passes, mutation refused.
	st, body, _ := s.apiReq(t, "POST", "/api/v1/org/api-keys", owner, map[string]string{
		"name": "ro-key", "scopes": "read",
	}, nil)
	if st != 201 {
		t.Fatalf("create key: %d %v", st, body)
	}
	keyToken, _ := body["token"].(string)
	if keyToken == "" {
		t.Fatalf("key token missing: %v", body)
	}
	st, _, _ = s.apiReq(t, "GET", "/api/v1/org/users", keyToken, nil, nil)
	if st != 200 {
		t.Fatalf("read-scoped key GET /org/users must be 200, got %d", st)
	}
	st, _, _ = s.apiReq(t, "POST", "/api/v1/org/signature-templates", keyToken,
		map[string]string{"name": "t"}, nil)
	if st != 403 {
		t.Fatalf("read-scoped key mutation must be 403, got %d", st)
	}
}
