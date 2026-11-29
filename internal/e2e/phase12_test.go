// phase12_test.go — org admin console endpoints end to end: profile,
// departments, bulk CSV mailboxes, offboard with continuity routing,
// extended address kinds, signature templates + policy, DSAR, IP restrictions.
package e2e

import (
	"net/http"
	"strings"
	"testing"

	"synkra.email/mail/internal/ids"
)

func TestOrgAdminConsole(t *testing.T) {
	s := boot(t)
	_, user, login, pw := s.provisionTenant(t, "console")
	token := s.login(t, login, pw)
	H := map[string]string{"Content-Type": "application/json"}

	// ---- profile ----
	st, body, _ := s.apiReq(t, "PUT", "/api/v1/org/profile", token, map[string]any{
		"display_name": "Acme (Pty) Ltd", "physical_address": "14 Bree St, Cape Town", "website": "https://acme.example",
	}, H)
	if st != http.StatusOK {
		t.Fatalf("profile: %d %v", st, body)
	}

	// ---- departments ----
	st, body, _ = s.apiReq(t, "POST", "/api/v1/org/departments", token,
		map[string]any{"name": "Finance", "description": "Money"}, H)
	if st != http.StatusCreated {
		t.Fatalf("department: %d %v", st, body)
	}
	depID := body["id"].(string)
	st, body, _ = s.apiReq(t, "PATCH", "/api/v1/org/users/"+ids.Format(ids.User, user.ID), token,
		map[string]any{"department_id": depID}, H)
	if st != http.StatusOK {
		t.Fatalf("user patch: %d %v", st, body)
	}

	// ---- bulk CSV ----
	st, body, _ = s.apiReq(t, "POST", "/api/v1/org/mailboxes/bulk", token, map[string]any{
		"csv": "email,display_name\nnaledi@acme.co.za,Naledi M\nnot-an-email,Bad Row\n" + login + ",Duplicate",
	}, H)
	if st != http.StatusOK {
		t.Fatalf("bulk: %d %v", st, body)
	}
	if body["created"].(float64) != 1 {
		t.Fatalf("bulk created: %v", body)
	}
	results := body["results"].([]any)
	if results[0].(map[string]any)["temp_password"] == "" || results[1].(map[string]any)["ok"] == true || results[2].(map[string]any)["ok"] == true {
		t.Fatalf("bulk rows: %v", results)
	}

	// ---- extended address kinds ----
	// A fresh tenant owns no domains yet — register one through the wizard
	// (dry-run registrar) so the address kinds have a hosted domain.
	st, body, _ = s.apiReq(t, "POST", "/api/v1/domains/register", token, map[string]any{
		"name": "console-test.co.za", "years": 1, "ns_mode": "synkra",
		"registrant": map[string]any{"first_name": "C", "last_name": "T", "email": login, "country_code": "ZA"},
	}, H)
	if st != http.StatusCreated {
		t.Fatalf("domain register: %d %v", st, body)
	}
	domID := body["domain_id"].(string)
	st, body, _ = s.apiReq(t, "GET", "/api/v1/mailboxes", token, nil, nil)
	mbID := body["mailboxes"].([]any)[0].(map[string]any)["id"].(string)

	st, body, _ = s.apiReq(t, "POST", "/api/v1/org/addresses", token, map[string]any{
		"local": "team", "domain_id": domID, "kind": "group", "members": []string{mbID},
	}, H)
	if st != http.StatusCreated {
		t.Fatalf("group: %d %v", st, body)
	}
	groupID := body["id"].(string)
	st, _, _ = s.apiReq(t, "POST", "/api/v1/org/addresses", token, map[string]any{
		"local": "everyone", "domain_id": domID, "kind": "catch_all", "mailbox_id": mbID,
	}, H)
	if st != http.StatusCreated {
		t.Fatalf("catch_all: %d", st)
	}
	// A second catch-all on the same domain is refused (unique index).
	st, _, _ = s.apiReq(t, "POST", "/api/v1/org/addresses", token, map[string]any{
		"local": "any2", "domain_id": domID, "kind": "catch_all", "mailbox_id": mbID,
	}, H)
	if st != http.StatusConflict {
		t.Fatalf("second catch_all: %d", st)
	}
	st, _, _ = s.apiReq(t, "POST", "/api/v1/org/addresses/"+groupID+"/members", token, map[string]any{
		"members": []string{mbID},
	}, H)
	if st != http.StatusOK {
		t.Fatalf("members: %d", st)
	}

	// ---- signature template + resolver + policy ----
	st, body, _ = s.apiReq(t, "POST", "/api/v1/org/signature-templates", token, map[string]any{
		"name": "Standard", "body": "{{first_name}} {{last_name}} — {{title}}, {{department}} | {{org}}",
		"is_default": true,
	}, H)
	if st != http.StatusCreated {
		t.Fatalf("template: %d %v", st, body)
	}
	tplID := body["template"].(map[string]any)["id"].(string)
	st, body, _ = s.apiReq(t, "GET", "/api/v1/org/signature-templates/"+tplID+"/resolve", token, nil, nil)
	if st != http.StatusOK {
		t.Fatalf("resolve: %d %v", st, body)
	}
	rendered := body["rendered"].(string)
	if !strings.Contains(rendered, "| Acme (Pty) Ltd") {
		t.Fatalf("rendered signature missing org: %q", rendered)
	}
	// policy enforced → a user signature without the template is refused
	st, _, _ = s.apiReq(t, "POST", "/api/v1/org/signature-policy", token, map[string]any{"policy": "enforced"}, H)
	if st != http.StatusOK {
		t.Fatalf("policy: %d", st)
	}
	st, body, _ = s.apiReq(t, "POST", "/api/v1/me/signatures", token, map[string]any{
		"name": "mine", "text": "just me", "html": "<p>just me</p>",
	}, H)
	if st != http.StatusForbidden {
		t.Fatalf("enforced refusal: %d %v", st, body)
	}
	st, _, _ = s.apiReq(t, "POST", "/api/v1/me/signatures", token, map[string]any{
		"name": "mine", "text": rendered, "html": "<p>" + rendered + "</p>",
	}, H)
	if st != http.StatusCreated {
		t.Fatalf("enforced acceptance: %d", st)
	}

	// ---- offboard with continuity routing ----
	st, body, _ = s.apiReq(t, "POST", "/api/v1/users/invite", token, map[string]any{
		"email": "leaver@acme.co.za", "display_name": "Leaver", "password": "Demo!Passw0rd",
	}, H)
	if st != http.StatusCreated {
		t.Fatalf("invite: %d %v", st, body)
	}
	leaverID := body["user"].(map[string]any)["id"].(string) // already prefixed
	st, body, _ = s.apiReq(t, "POST", "/api/v1/org/users/"+leaverID+"/offboard", token,
		map[string]any{"continuity_mailbox_id": mbID}, H)
	if st != http.StatusOK {
		t.Fatalf("offboard: %d %v", st, body)
	}

	// ---- DSAR ----
	st, body, _ = s.apiReq(t, "POST", "/api/v1/org/dsar", token, map[string]any{
		"kind": "access", "subject_email": "customer@example.com", "notes": "POPIA access request",
	}, H)
	if st != http.StatusCreated {
		t.Fatalf("dsar: %d %v", st, body)
	}
	dsarID := body["request"].(map[string]any)["id"].(string)
	st, _, _ = s.apiReq(t, "POST", "/api/v1/org/dsar/"+dsarID+"/status", token,
		map[string]any{"status": "in_progress", "notes": "preparing export"}, H)
	if st != http.StatusOK {
		t.Fatalf("dsar status: %d", st)
	}

	// ---- audit ----
	st, body, _ = s.apiReq(t, "GET", "/api/v1/org/audit", token, nil, nil)
	if st != http.StatusOK || len(body["events"].([]any)) < 3 {
		t.Fatalf("audit: %d %v", st, body)
	}

	// ---- SSO config ----
	st, body, _ = s.apiReq(t, "PUT", "/api/v1/org/sso", token, map[string]any{
		"protocol": "oidc", "issuer": "https://idp.example", "metadata_url": "https://idp.example/.well-known/openid-config",
		"client_id": "synkra", "client_secret": "shh", "domain": "acme.co.za", "jit": true,
	}, H)
	if st != http.StatusOK {
		t.Fatalf("sso: %d %v", st, body)
	}
	st, body, _ = s.apiReq(t, "GET", "/api/v1/org/sso", token, nil, nil)
	if body["secret_set"] != true || body["configured"] != true {
		t.Fatalf("sso get: %v", body)
	}

	// ---- IP restrictions: allow only a foreign CIDR → this session is
	// refused afterwards (enforcement proof; the tenant ends locked out) ----
	st, _, _ = s.apiReq(t, "PUT", "/api/v1/org/ip-restrictions", token, map[string]any{
		"enabled": true,
		"entries": []map[string]string{{"cidr": "10.99.0.0/16", "label": "office"}},
	}, H)
	if st != http.StatusOK {
		t.Fatalf("ip set: %d", st)
	}
	st, body, _ = s.apiReq(t, "GET", "/api/v1/org/ip-restrictions", token, nil, nil)
	if st != http.StatusForbidden {
		t.Fatalf("ip enforcement: %d %v", st, body)
	}
	if code := body["error"].(map[string]any)["code"]; code != "ip_restricted" {
		t.Fatalf("ip error code: %v", body)
	}
}
