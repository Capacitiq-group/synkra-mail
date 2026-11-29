package e2e

// fixlist_test.go — consolidated tests for the external fix list.
// Item 9 lives here: registrar routes are org-admin only, refuse
// impersonated sessions, and the EPP step-up is throttled.

import (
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
