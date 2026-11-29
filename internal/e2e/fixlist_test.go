package e2e

// fixlist_test.go — consolidated tests for the external fix list.
// Item 9 lives here: registrar routes are org-admin only, refuse
// impersonated sessions, and the EPP step-up is throttled.

import (
	"bytes"
	"crypto/hmac"
	"crypto/sha512"
	"encoding/hex"
	"context"
	"encoding/json"
	"github.com/google/uuid"
	"net/http"
	"testing"

	"synkra.email/mail/internal/ids"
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
	adminToken := s.login(t, staff.Email, "StaffPass123!")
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
	// (the handlers read s.Cfg per request).
	s.cfg.Paystack.SecretKey = "whsec-test"
	s.cfg.PublicBaseURL = "https://mail.example"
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
