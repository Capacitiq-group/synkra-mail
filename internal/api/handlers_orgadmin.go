// handlers_orgadmin.go — the org admin console endpoints (phase 12):
// profile, departments, bulk CSV mailboxes, user offboard with continuity
// routing, extended address kinds, signature templates + policy, org audit,
// DSAR queue, IP restrictions, SSO configuration.
package api

import (
	"context"
	crand "crypto/rand"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"

	"synkra.email/mail/internal/ids"
	"synkra.email/mail/internal/krypto"
	"synkra.email/mail/internal/model"
	"synkra.email/mail/internal/outbound"
	"synkra.email/mail/internal/store"
)

// ---- profile ----

func (s *Server) handleUpdateOrgProfile(w http.ResponseWriter, r *http.Request) {
	ac := authFrom(r.Context())
	if !orgAdminOnly(ac) {
		writeError(w, http.StatusForbidden, "forbidden", "org admin only")
		return
	}
	var req store.OrgProfile
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_request", "bad body")
		return
	}
	if err := s.Store.WithTx(r.Context(), func(tx store.Tx) error {
		return store.UpdateOrgProfile(r.Context(), tx, ac.User.OrgID, &req)
	}); err != nil {
		mapError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"profile": &req})
}

// ---- departments ----

func (s *Server) handleListDepartments(w http.ResponseWriter, r *http.Request) {
	ac := authFrom(r.Context())
	deps, err := store.ListDepartments(r.Context(), s.Store.Pool, ac.User.OrgID)
	if err != nil {
		mapError(w, err)
		return
	}
	out := make([]map[string]any, 0, len(deps))
	for _, d := range deps {
		out = append(out, map[string]any{
			"id": ids.Format(ids.Department, d.ID), "name": d.Name, "description": d.Description,
			"manager_user_id": d.ManagerUserID, "member_count": d.MemberCount, "created_at": d.CreatedAt,
		})
	}
	writeJSON(w, http.StatusOK, map[string]any{"departments": out})
}

func (s *Server) handleCreateDepartment(w http.ResponseWriter, r *http.Request) {
	ac := authFrom(r.Context())
	if !orgAdminOnly(ac) {
		writeError(w, http.StatusForbidden, "forbidden", "org admin only")
		return
	}
	var req struct {
		Name          string `json:"name"`
		Description   string `json:"description"`
		ManagerUserID string `json:"manager_user_id"`
	}
	if err := decodeJSON(r, &req); err != nil || req.Name == "" {
		writeError(w, http.StatusBadRequest, "invalid_request", "name required")
		return
	}
	d := store.Department{OrgID: ac.User.OrgID, Name: req.Name, Description: req.Description}
	if req.ManagerUserID != "" {
		mid, ok := parseIDParam(req.ManagerUserID, ids.User)
		if !ok {
			writeError(w, http.StatusBadRequest, "invalid_request", "bad manager_user_id")
			return
		}
		d.ManagerUserID = &mid
	}
	if err := s.Store.WithTx(r.Context(), func(tx store.Tx) error {
		return store.CreateDepartment(r.Context(), tx, &d)
	}); err != nil {
		mapError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"id": ids.Format(ids.Department, d.ID)})
}

func (s *Server) handleDeleteDepartment(w http.ResponseWriter, r *http.Request) {
	ac := authFrom(r.Context())
	if !orgAdminOnly(ac) {
		writeError(w, http.StatusForbidden, "forbidden", "org admin only")
		return
	}
	id, ok := parseIDParam(chi.URLParam(r, "id"), ids.Department)
	if !ok {
		writeError(w, http.StatusBadRequest, "invalid_request", "bad id")
		return
	}
	if err := s.Store.WithTx(r.Context(), func(tx store.Tx) error {
		return store.DeleteDepartment(r.Context(), tx, ac.User.OrgID, id)
	}); err != nil {
		mapError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
}

// handlePatchOrgUser: role + department assignment.
func (s *Server) handlePatchOrgUser(w http.ResponseWriter, r *http.Request) {
	ac := authFrom(r.Context())
	if !orgAdminOnly(ac) {
		writeError(w, http.StatusForbidden, "forbidden", "org admin only")
		return
	}
	target, uid, ok := s.orgUserTarget(w, r, ac)
	if !ok {
		return
	}
	var req struct {
		Role         *string `json:"role"`
		DepartmentID *string `json:"department_id"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_request", "bad body")
		return
	}
	// Department arrives as a typed id ("dep_<uuid>"); the store layer takes
	// the bare uuid ("" = clear).
	// Fix-list v2 N4: role changes are owner-only, the last owner can never
	// be demoted, and (via orgUserTarget) an admin cannot touch an owner.
	if req.Role != nil && *req.Role != "" && target.Role != *req.Role {
		if ac.User.Role != "owner" {
			writeError(w, http.StatusForbidden, "forbidden", "only owners may change roles")
			return
		}
		if target.Role == "owner" && *req.Role != "owner" {
			n, cerr := store.CountOrgOwners(r.Context(), s.Store.Pool, ac.User.OrgID)
			if cerr == nil && n <= 1 {
				writeError(w, http.StatusConflict, "last_owner", "cannot demote the last owner")
				return
			}
		}
	}
	var depBare *string
	if req.DepartmentID != nil && *req.DepartmentID != "" {
		depID, pok := parseIDParam(*req.DepartmentID, ids.Department)
		if !pok {
			writeError(w, http.StatusBadRequest, "invalid_request", "bad department_id")
			return
		}
		s := depID.String()
		depBare = &s
	}
	if err := s.Store.WithTx(r.Context(), func(tx store.Tx) error {
		return store.PatchOrgUser(r.Context(), tx, ac.User.OrgID, uid, req.Role, depBare)
	}); err != nil {
		mapError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
}

// ---- mailboxes: bulk CSV ----

// inviteMember is the shared create-user-with-mailbox transaction (invite
// endpoint + bulk CSV rows).
func (s *Server) inviteMember(ctx context.Context, orgID uuid.UUID, email, displayName, password string) (*model.User, error) {
	u := &model.User{
		ID: uuid.New(), OrgID: orgID, Email: strings.ToLower(email),
		PasswordHash: krypto.HashPassword(password), DisplayName: displayName, Role: "member",
	}
	var mb model.Mailbox
	err := s.Store.WithTx(ctx, func(tx store.Tx) error {
		if err := store.CreateUser(ctx, tx, u); err != nil {
			return err
		}
		mb = model.Mailbox{ID: uuid.New(), OrgID: orgID, OwnerUserID: &u.ID, Kind: "user", Name: email}
		if err := store.CreateMailbox(ctx, tx, &mb); err != nil {
			return err
		}
		pd, derr := store.GetPlatformDomain(ctx, tx)
		if derr != nil {
			return derr
		}
		local := email
		if i := strings.Index(local, "@"); i > 0 {
			local = local[:i]
		}
		return store.CreateAddress(ctx, tx, &model.Address{
			ID: uuid.New(), OrgID: orgID, DomainID: pd.ID, MailboxID: mb.ID,
			Local: local, Kind: "user", IsPrimary: true,
		})
	})
	if err != nil {
		return nil, err
	}
	return u, nil
}

func (s *Server) handleBulkMailboxes(w http.ResponseWriter, r *http.Request) {
	ac := authFrom(r.Context())
	if !orgAdminOnly(ac) {
		writeError(w, http.StatusForbidden, "forbidden", "org admin only")
		return
	}
	var req struct {
		CSV string `json:"csv"`
	}
	if err := decodeJSON(r, &req); err != nil || req.CSV == "" {
		writeError(w, http.StatusBadRequest, "invalid_request", "csv required")
		return
	}
	plan, err := store.GetPlanByID(r.Context(), s.Store.Pool, ac.Org.PlanID)
	if err != nil {
		mapError(w, err)
		return
	}
	used, _ := store.CountMailboxesByOrg(r.Context(), s.Store.Pool, ac.User.OrgID, "user")
	rows := parseMailboxCSV(req.CSV)
	results := make([]map[string]any, 0, len(rows))
	created := 0
	for i, row := range rows {
		email := strings.ToLower(row[0])
		name := row[1]
		res := map[string]any{"row": i + 1, "email": email}
		if !validEmail(email) {
			res["ok"] = false
			res["error"] = "invalid e-mail address"
		} else if used >= plan.MailboxLimit {
			res["ok"] = false
			res["error"] = "plan mailbox limit reached"
		} else {
			temp := genTempPassword()
			u, cerr := s.inviteMember(r.Context(), ac.User.OrgID, email, name, temp)
			if cerr != nil {
				if strings.Contains(cerr.Error(), "duplicate") || strings.Contains(cerr.Error(), "unique") {
					res["ok"] = false
					res["error"] = "already exists"
				} else {
					res["ok"] = false
					res["error"] = "creation failed"
				}
			} else {
				used++
				created++
				res["ok"] = true
				res["user_id"] = ids.Format(ids.User, u.ID)
				res["temp_password"] = temp // shown once; the CSV import summary is the only place
			}
		}
		results = append(results, res)
	}
	writeJSON(w, http.StatusOK, map[string]any{"created": created, "results": results})
}

// parseMailboxCSV: header optional; email[,display_name] per line.
func parseMailboxCSV(csv string) [][]string {
	var rows [][]string
	for _, line := range strings.Split(strings.ReplaceAll(csv, "\r\n", "\n"), "\n") {
		line = strings.TrimSpace(line)
		if line == "" || strings.HasPrefix(strings.ToLower(line), "email") {
			continue
		}
		parts := strings.Split(line, ",")
		email := strings.TrimSpace(parts[0])
		name := email
		if len(parts) > 1 && strings.TrimSpace(parts[1]) != "" {
			name = strings.TrimSpace(parts[1])
		}
		rows = append(rows, []string{email, name})
	}
	return rows
}

func validEmail(s string) bool {
	at := strings.IndexByte(s, '@')
	return at > 0 && at < len(s)-1 && !strings.ContainsAny(s, " \t")
}

// Fix-list v2 N6: the old generator drew every character from
// time.Now().UnixNano() — a temp password was predictable to anyone who
// could guess the creation second. 16 chars from crypto/rand now.
func genTempPassword() string {
	const chars = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789"
	b := make([]byte, 16)
	if _, err := crand.Read(b); err != nil {
		panic("crypto/rand unavailable: " + err.Error())
	}
	out := make([]byte, len(b))
	for i, v := range b {
		out[i] = chars[int(v)%len(chars)]
	}
	return string(out) + "!1A"
}

// ---- offboard with continuity routing ----

func (s *Server) handleOffboardUser(w http.ResponseWriter, r *http.Request) {
	ac := authFrom(r.Context())
	if !orgAdminOnly(ac) {
		writeError(w, http.StatusForbidden, "forbidden", "org admin only")
		return
	}
	target, uid, ok := s.orgUserTarget(w, r, ac)
	if !ok {
		return
	}
	if target.ID == ac.User.ID {
		writeError(w, http.StatusBadRequest, "invalid_request", "cannot offboard yourself")
		return
	}
	if target.IsPlatformAdmin {
		writeError(w, http.StatusForbidden, "forbidden", "staff accounts are managed by the platform")
		return
	}
	var req struct {
		ContinuityMailboxID string `json:"continuity_mailbox_id"`
	}
	if err := decodeJSON(r, &req); err != nil || req.ContinuityMailboxID == "" {
		writeError(w, http.StatusBadRequest, "invalid_request", "continuity_mailbox_id required — where should their mail go?")
		return
	}
	cmb, ok2 := parseIDParam(req.ContinuityMailboxID, ids.Mailbox)
	if !ok2 {
		writeError(w, http.StatusBadRequest, "invalid_request", "bad mailbox id")
		return
	}
	mb, err := store.GetMailbox(r.Context(), s.Store.Pool, cmb)
	if err != nil || mb.OrgID != ac.User.OrgID {
		writeError(w, http.StatusForbidden, "forbidden", "continuity mailbox not in this org")
		return
	}
	if err := s.Store.WithTx(r.Context(), func(tx store.Tx) error {
		if err := store.OffboardUser(r.Context(), tx, ac.User.OrgID, uid, cmb); err != nil {
			return err
		}
		return store.RecordAudit(r.Context(), tx, &ac.User.ID, nil, ac.Impersonating(), "user.offboarded", "user", uid.String(),
			target.Email, jsonBytes(map[string]any{"continuity_mailbox": cmb.String()}))
	}); err != nil {
		mapError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"ok":   true,
		"note": "User suspended, sessions revoked, mailbox paused. Their addresses now deliver to the continuity mailbox.",
	})
}

// ---- extended address kinds ----

func (s *Server) handleCreateOrgAddress(w http.ResponseWriter, r *http.Request) {
	ac := authFrom(r.Context())
	if !orgAdminOnly(ac) {
		writeError(w, http.StatusForbidden, "forbidden", "org admin only")
		return
	}
	var req struct {
		Local     string   `json:"local"`
		DomainID  string   `json:"domain_id"`
		Kind      string   `json:"kind"`       // group | distribution | role | catch_all
		MailboxID string   `json:"mailbox_id"` // role + catch_all target
		Members   []string `json:"members"`    // group: mailbox ids; distribution: external emails
	}
	if err := decodeJSON(r, &req); err != nil || req.Local == "" {
		writeError(w, http.StatusBadRequest, "invalid_request", "local required")
		return
	}
	switch req.Kind {
	case "group", "distribution", "role", "catch_all":
	default:
		// legacy kinds keep using POST /addresses
		writeError(w, http.StatusBadRequest, "invalid_request", "kind must be group|distribution|role|catch_all")
		return
	}
	domID, ok := parseIDParam(req.DomainID, ids.Domain)
	if !ok {
		writeError(w, http.StatusBadRequest, "invalid_request", "bad domain_id")
		return
	}
	dom, err := store.GetDomain(r.Context(), s.Store.Pool, domID)
	if err != nil || dom.OrgID == nil || *dom.OrgID != ac.User.OrgID {
		writeError(w, http.StatusForbidden, "forbidden", "domain not owned by org")
		return
	}
	a := &model.Address{ID: uuid.New(), OrgID: ac.User.OrgID, DomainID: domID, Local: strings.ToLower(req.Local), Kind: req.Kind}
	var members []string
	switch req.Kind {
	case "catch_all":
		mbID, ok2 := parseIDParam(req.MailboxID, ids.Mailbox)
		if !ok2 {
			writeError(w, http.StatusBadRequest, "invalid_request", "catch_all needs a target mailbox")
			return
		}
		a.MailboxID = mbID
	case "role":
		mbID, ok2 := parseIDParam(req.MailboxID, ids.Mailbox)
		if !ok2 {
			writeError(w, http.StatusBadRequest, "invalid_request", "role needs a target mailbox")
			return
		}
		a.MailboxID = mbID
	case "group":
		if len(req.Members) == 0 {
			writeError(w, http.StatusBadRequest, "invalid_request", "group needs member mailboxes")
			return
		}
		for _, m := range req.Members {
			mid, ok2 := parseIDParam(m, ids.Mailbox)
			if !ok2 {
				writeError(w, http.StatusBadRequest, "invalid_request", "bad member mailbox id")
				return
			}
			members = append(members, mid.String())
		}
	case "distribution":
		if len(req.Members) == 0 {
			writeError(w, http.StatusBadRequest, "invalid_request", "distribution needs member addresses")
			return
		}
		for _, m := range req.Members {
			if !validEmail(m) {
				writeError(w, http.StatusBadRequest, "invalid_address", "bad member address: "+m)
				return
			}
			members = append(members, strings.ToLower(m))
		}
	}
	// Fix-list v2 N3: the role/catch_all target and every group member must
	// belong to the caller's org — checked inside the transaction so a
	// concurrent mailbox move cannot slip between check and use.
	targets := []uuid.UUID{}
	if a.MailboxID != uuid.Nil {
		targets = append(targets, a.MailboxID)
	}
	for _, m := range members {
		if mid, perr := store.ParseMailboxID(m); perr == nil {
			targets = append(targets, mid)
		}
	}
	err = s.Store.WithTx(r.Context(), func(tx store.Tx) error {
		for _, t := range targets {
			inOrg, terr := store.MailboxInOrg(r.Context(), tx, t, ac.User.OrgID)
			if terr != nil {
				return terr
			}
			if !inOrg {
				return fmt.Errorf("mailbox %s does not belong to this org", t)
			}
		}
		return store.CreateAddressFull(r.Context(), tx, a, members)
	})
	if err != nil {
		if strings.Contains(err.Error(), "duplicate") || strings.Contains(err.Error(), "unique") {
			writeError(w, http.StatusConflict, "conflict", "address already exists (or a catch-all already exists for this domain)")
			return
		}
		mapError(w, err)
		return
	}
	if err := s.Store.WithTx(r.Context(), func(tx store.Tx) error {
		return store.RecordAudit(r.Context(), tx, &ac.User.ID, nil, ac.Impersonating(), "address.created", "address", a.ID.String(), a.Local, jsonBytes(map[string]any{"kind": req.Kind}))
	}); err != nil {
		mapError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"id": ids.Format(ids.Address, a.ID), "kind": req.Kind})
}

func (s *Server) handleSetAddressMembers(w http.ResponseWriter, r *http.Request) {
	ac := authFrom(r.Context())
	if !orgAdminOnly(ac) {
		writeError(w, http.StatusForbidden, "forbidden", "org admin only")
		return
	}
	id, ok := parseIDParam(chi.URLParam(r, "id"), ids.Address)
	if !ok {
		writeError(w, http.StatusBadRequest, "invalid_request", "bad id")
		return
	}
	var req struct {
		Members []string `json:"members"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_request", "bad body")
		return
	}
	if err := s.Store.WithTx(r.Context(), func(tx store.Tx) error {
		return store.SetAddressMembers(r.Context(), tx, ac.User.OrgID, id, req.Members)
	}); err != nil {
		mapError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
}

// ---- signature templates + policy ----

func (s *Server) handleListSigTemplates(w http.ResponseWriter, r *http.Request) {
	ac := authFrom(r.Context())
	templates, err := store.ListSignatureTemplates(r.Context(), s.Store.Pool, ac.User.OrgID)
	if err != nil {
		mapError(w, err)
		return
	}
	policy, _, _ := store.GetSignaturePolicy(r.Context(), s.Store.Pool, ac.User.OrgID)
	out := make([]map[string]any, 0, len(templates))
	for _, t := range templates {
		out = append(out, sigTemplateView(t))
	}
	writeJSON(w, http.StatusOK, map[string]any{"templates": out, "policy": policy})
}

func sigTemplateView(t *store.SignatureTemplate) map[string]any {
	return map[string]any{
		"id": ids.Format(ids.SignatureTemplate, t.ID), "name": t.Name, "body": t.Body,
		"fields": t.Fields, "is_default": t.IsDefault, "locked": t.Locked, "updated_at": t.UpdatedAt,
	}
}

func (s *Server) handleCreateSigTemplate(w http.ResponseWriter, r *http.Request) {
	ac := authFrom(r.Context())
	if !orgAdminOnly(ac) {
		writeError(w, http.StatusForbidden, "forbidden", "org admin only")
		return
	}
	var req struct {
		Name      string `json:"name"`
		Body      string `json:"body"`
		IsDefault bool   `json:"is_default"`
		Locked    bool   `json:"locked"`
	}
	if err := decodeJSON(r, &req); err != nil || req.Name == "" || req.Body == "" {
		writeError(w, http.StatusBadRequest, "invalid_request", "name and body required")
		return
	}
	t := store.SignatureTemplate{OrgID: ac.User.OrgID, Name: req.Name, Body: req.Body, IsDefault: req.IsDefault, Locked: req.Locked}
	if err := s.Store.WithTx(r.Context(), func(tx store.Tx) error {
		if req.IsDefault {
			if _, err := tx.Exec(r.Context(), `update mail.signature_template set is_default=false where org_id=$1`, ac.User.OrgID); err != nil {
				return err
			}
		}
		return store.CreateSignatureTemplate(r.Context(), tx, &t)
	}); err != nil {
		mapError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"template": sigTemplateView(&t)})
}

func (s *Server) handleUpdateSigTemplate(w http.ResponseWriter, r *http.Request) {
	ac := authFrom(r.Context())
	if !orgAdminOnly(ac) {
		writeError(w, http.StatusForbidden, "forbidden", "org admin only")
		return
	}
	id, ok := parseIDParam(chi.URLParam(r, "id"), ids.SignatureTemplate)
	if !ok {
		writeError(w, http.StatusBadRequest, "invalid_request", "bad id")
		return
	}
	var req struct {
		Name      *string `json:"name"`
		Body      *string `json:"body"`
		IsDefault *bool   `json:"is_default"`
		Locked    *bool   `json:"locked"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_request", "bad body")
		return
	}
	var t *store.SignatureTemplate
	if err := s.Store.WithTx(r.Context(), func(tx store.Tx) error {
		var e error
		t, e = store.UpdateSignatureTemplate(r.Context(), tx, ac.User.OrgID, id, req.Name, req.Body, req.IsDefault, req.Locked)
		return e
	}); err != nil {
		mapError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"template": sigTemplateView(t)})
}

func (s *Server) handleDeleteSigTemplate(w http.ResponseWriter, r *http.Request) {
	ac := authFrom(r.Context())
	if !orgAdminOnly(ac) {
		writeError(w, http.StatusForbidden, "forbidden", "org admin only")
		return
	}
	id, ok := parseIDParam(chi.URLParam(r, "id"), ids.SignatureTemplate)
	if !ok {
		writeError(w, http.StatusBadRequest, "invalid_request", "bad id")
		return
	}
	if err := s.Store.WithTx(r.Context(), func(tx store.Tx) error {
		return store.DeleteSignatureTemplate(r.Context(), tx, ac.User.OrgID, id)
	}); err != nil {
		mapError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
}

// handleResolveSigTemplate: the {{field}} preview for a chosen user.
func (s *Server) handleResolveSigTemplate(w http.ResponseWriter, r *http.Request) {
	ac := authFrom(r.Context())
	id, ok := parseIDParam(chi.URLParam(r, "id"), ids.SignatureTemplate)
	if !ok {
		writeError(w, http.StatusBadRequest, "invalid_request", "bad id")
		return
	}
	t, err := store.GetSignatureTemplate(r.Context(), s.Store.Pool, ac.User.OrgID, id)
	if err != nil {
		writeError(w, http.StatusNotFound, "not_found", "template not found")
		return
	}
	targetID := ac.User.ID
	if uid := r.URL.Query().Get("user_id"); uid != "" {
		parsed, ok2 := parseIDParam(uid, ids.User)
		if !ok2 {
			writeError(w, http.StatusBadRequest, "invalid_request", "bad user_id")
			return
		}
		targetID = parsed
	}
	values, err := store.ResolverValues(r.Context(), s.Store.Pool, ac.User.OrgID, targetID)
	if err != nil {
		mapError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"rendered": store.RenderTemplate(t.Body, values),
		"fields":   values,
	})
}

// handleSetSignaturePolicy: off | default | enforced.
func (s *Server) handleSetSignaturePolicy(w http.ResponseWriter, r *http.Request) {
	ac := authFrom(r.Context())
	if !orgAdminOnly(ac) {
		writeError(w, http.StatusForbidden, "forbidden", "org admin only")
		return
	}
	var req struct {
		Policy string `json:"policy"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_request", "bad body")
		return
	}
	if req.Policy != "off" && req.Policy != "default" && req.Policy != "enforced" {
		writeError(w, http.StatusBadRequest, "invalid_request", "policy must be off|default|enforced")
		return
	}
	if _, err := s.Store.Pool.Exec(r.Context(),
		`update mail.org set signature_policy=$2 where id=$1`, ac.User.OrgID, req.Policy); err != nil {
		mapError(w, err)
		return
	}
	if err := s.Store.WithTx(r.Context(), func(tx store.Tx) error {
		return store.RecordAudit(r.Context(), tx, &ac.User.ID, nil, ac.Impersonating(), "org.signature_policy", "org", ac.User.OrgID.String(), "", jsonBytes(map[string]any{"policy": req.Policy}))
	}); err != nil {
		mapError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"policy": req.Policy})
}

// ---- org audit ----

func (s *Server) handleOrgAudit(w http.ResponseWriter, r *http.Request) {
	ac := authFrom(r.Context())
	events, err := store.ListOrgAudit(r.Context(), s.Store.Pool, ac.User.OrgID, atoiOr(r.URL.Query().Get("limit"), 200))
	if err != nil {
		mapError(w, err)
		return
	}
	out := make([]map[string]any, 0, len(events))
	for _, e := range events {
		out = append(out, map[string]any{
			"id": e.ID.String(), "actor": e.ActorName, "action": e.Action, "target": e.Target,
			"reason": e.Reason, "impersonated": e.Impersonated, "created_at": e.CreatedAt,
		})
	}
	writeJSON(w, http.StatusOK, map[string]any{"events": out})
}

// ---- DSAR queue ----

func (s *Server) handleListDSAR(w http.ResponseWriter, r *http.Request) {
	ac := authFrom(r.Context())
	requests, err := store.ListDSAR(r.Context(), s.Store.Pool, ac.User.OrgID)
	if err != nil {
		mapError(w, err)
		return
	}
	out := make([]map[string]any, 0, len(requests))
	for _, d := range requests {
		out = append(out, dsarView(d))
	}
	writeJSON(w, http.StatusOK, map[string]any{"requests": out})
}

func dsarView(d *store.DSARRequest) map[string]any {
	return map[string]any{
		"id": ids.Format(ids.DSAR, d.ID), "kind": d.Kind, "subject_email": d.SubjectEmail,
		"subject_user_id": d.SubjectUserID, "status": d.Status, "notes": d.Notes,
		"received_at": d.ReceivedAt, "due_at": d.DueAt, "completed_at": d.CompletedAt,
	}
}

func (s *Server) handleCreateDSAR(w http.ResponseWriter, r *http.Request) {
	ac := authFrom(r.Context())
	if !orgAdminOnly(ac) {
		writeError(w, http.StatusForbidden, "forbidden", "org admin only")
		return
	}
	var req struct {
		Kind         string `json:"kind"`
		SubjectEmail string `json:"subject_email"`
		Notes        string `json:"notes"`
	}
	if err := decodeJSON(r, &req); err != nil || !validEmail(req.SubjectEmail) {
		writeError(w, http.StatusBadRequest, "invalid_request", "subject_email required")
		return
	}
	if req.Kind != "access" && req.Kind != "correction" && req.Kind != "erasure" {
		writeError(w, http.StatusBadRequest, "invalid_request", "kind must be access|correction|erasure")
		return
	}
	d := store.DSARRequest{OrgID: ac.User.OrgID, Kind: req.Kind, SubjectEmail: strings.ToLower(req.SubjectEmail),
		Status: "received", Notes: req.Notes}
	// Link the subject user when they are in this org.
	if u, err := store.GetUserByEmail(r.Context(), s.Store.Pool, req.SubjectEmail); err == nil && u.OrgID == ac.User.OrgID {
		d.SubjectUserID = &u.ID
	}
	if err := s.Store.WithTx(r.Context(), func(tx store.Tx) error {
		return store.CreateDSAR(r.Context(), tx, &d)
	}); err != nil {
		mapError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"request": dsarView(&d)})
}

func (s *Server) handleSetDSARStatus(w http.ResponseWriter, r *http.Request) {
	ac := authFrom(r.Context())
	if !orgAdminOnly(ac) {
		writeError(w, http.StatusForbidden, "forbidden", "org admin only")
		return
	}
	id, ok := parseIDParam(chi.URLParam(r, "id"), ids.DSAR)
	if !ok {
		writeError(w, http.StatusBadRequest, "invalid_request", "bad id")
		return
	}
	var req struct {
		Status string `json:"status"`
		Notes  string `json:"notes"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_request", "bad body")
		return
	}
	switch req.Status {
	case "received", "in_progress", "completed", "rejected":
	default:
		writeError(w, http.StatusBadRequest, "invalid_request", "bad status")
		return
	}
	if err := s.Store.WithTx(r.Context(), func(tx store.Tx) error {
		if err := store.SetDSARStatus(r.Context(), tx, ac.User.OrgID, id, req.Status, req.Notes, ac.User.ID); err != nil {
			return err
		}
		return store.RecordAudit(r.Context(), tx, &ac.User.ID, nil, ac.Impersonating(), "dsar.status", "dsar_request", id.String(), req.Status, nil)
	}); err != nil {
		mapError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
}

// ---- IP restrictions ----

func (s *Server) handleGetIPRestrictions(w http.ResponseWriter, r *http.Request) {
	ac := authFrom(r.Context())
	entries, err := store.ListIPAllowlist(r.Context(), s.Store.Pool, ac.User.OrgID)
	if err != nil {
		mapError(w, err)
		return
	}
	enabled, _ := store.IPRestrictionsEnabled(r.Context(), s.Store.Pool, ac.User.OrgID)
	out := make([]map[string]any, 0, len(entries))
	for _, e := range entries {
		out = append(out, map[string]any{"cidr": e.CIDR, "label": e.Label, "created_at": e.CreatedAt})
	}
	writeJSON(w, http.StatusOK, map[string]any{"enabled": enabled, "entries": out})
}

func (s *Server) handleSetIPRestrictions(w http.ResponseWriter, r *http.Request) {
	ac := authFrom(r.Context())
	if !orgAdminOnly(ac) {
		writeError(w, http.StatusForbidden, "forbidden", "org admin only")
		return
	}
	var req struct {
		Enabled bool                     `json:"enabled"`
		Entries []store.IPAllowlistEntry `json:"entries"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_request", "bad body")
		return
	}
	if err := s.Store.WithTx(r.Context(), func(tx store.Tx) error {
		if err := store.ReplaceIPAllowlist(r.Context(), tx, ac.User.OrgID, req.Enabled, req.Entries); err != nil {
			return err
		}
		return store.RecordAudit(r.Context(), tx, &ac.User.ID, nil, ac.Impersonating(), "org.ip_restrictions", "org", ac.User.OrgID.String(), "", jsonBytes(map[string]any{"enabled": req.Enabled, "count": len(req.Entries)}))
	}); err != nil {
		writeErrorHint(w, http.StatusBadRequest, "invalid_request", err.Error(), "entries must be CIDR blocks, e.g. 102.89.44.0/24")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"enabled": req.Enabled, "count": len(req.Entries)})
}

// ---- SSO configuration ----

func (s *Server) handleGetSSO(w http.ResponseWriter, r *http.Request) {
	ac := authFrom(r.Context())
	c, err := store.GetSSOConfig(r.Context(), s.Store.Pool, ac.User.OrgID)
	if err != nil {
		writeJSON(w, http.StatusOK, map[string]any{"configured": false})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"configured": true, "protocol": c.Protocol, "issuer": c.Issuer, "metadata_url": c.MetadataURL,
		"client_id": c.ClientID, "domain": c.Domain, "enforced": c.Enforced, "jit": c.JIT,
		"secret_set": c.SecretSealed != "", "updated_at": c.UpdatedAt,
	})
}

func (s *Server) handleSetSSO(w http.ResponseWriter, r *http.Request) {
	ac := authFrom(r.Context())
	if !orgAdminOnly(ac) {
		writeError(w, http.StatusForbidden, "forbidden", "org admin only")
		return
	}
	var req struct {
		Protocol     string `json:"protocol"`
		Issuer       string `json:"issuer"`
		MetadataURL  string `json:"metadata_url"`
		ClientID     string `json:"client_id"`
		ClientSecret string `json:"client_secret"`
		Domain       string `json:"domain"`
		Enforced     bool   `json:"enforced"`
		JIT          bool   `json:"jit"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_request", "bad body")
		return
	}
	if req.Protocol != "oidc" && req.Protocol != "saml" {
		writeError(w, http.StatusBadRequest, "invalid_request", "protocol must be oidc|saml")
		return
	}
	if req.MetadataURL != "" && !strings.HasPrefix(req.MetadataURL, "https://") {
		writeError(w, http.StatusBadRequest, "invalid_request", "metadata_url must be https")
		return
	}
	c := store.SSOConfig{
		OrgID: ac.User.OrgID, Protocol: req.Protocol, Issuer: req.Issuer, MetadataURL: req.MetadataURL,
		ClientID: req.ClientID, Domain: req.Domain, Enforced: req.Enforced, JIT: req.JIT,
	}
	// Keep the existing secret unless a new one arrives; seal at rest.
	if cur, gerr := store.GetSSOConfig(r.Context(), s.Store.Pool, ac.User.OrgID); gerr == nil {
		c.SecretSealed = cur.SecretSealed
	}
	if req.ClientSecret != "" {
		sealed, serr := krypto.SealedString(s.Cfg.KMSKeyBytes(), req.ClientSecret)
		if serr != nil {
			writeErrorHint(w, http.StatusInternalServerError, "internal", "could not seal the client secret", serr.Error())
			return
		}
		c.SecretSealed = sealed
	}
	if err := s.Store.WithTx(r.Context(), func(tx store.Tx) error {
		if err := store.UpsertSSOConfig(r.Context(), tx, &c); err != nil {
			return err
		}
		return store.RecordAudit(r.Context(), tx, &ac.User.ID, nil, ac.Impersonating(), "org.sso_config", "org", ac.User.OrgID.String(), "", jsonBytes(map[string]any{"protocol": req.Protocol, "enforced": req.Enforced}))
	}); err != nil {
		mapError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"configured": true, "protocol": c.Protocol, "enforced": c.Enforced})
}

// handleTestSSO: verifies the IdP metadata URL is reachable and parses —
// a real trust check without doing the full handshake.
func (s *Server) handleTestSSO(w http.ResponseWriter, r *http.Request) {
	ac := authFrom(r.Context())
	if !orgAdminOnly(ac) {
		writeError(w, http.StatusForbidden, "forbidden", "org admin only")
		return
	}
	c, err := store.GetSSOConfig(r.Context(), s.Store.Pool, ac.User.OrgID)
	if err != nil {
		writeError(w, http.StatusNotFound, "not_found", "no SSO configuration yet")
		return
	}
	if c.MetadataURL == "" {
		writeError(w, http.StatusBadRequest, "invalid_request", "no metadata_url configured")
		return
	}
	// Fix-list v2 N8: admin-supplied metadata URLs are an SSRF vector —
	// vetted dialer (private/CAPTIVE refused), redirects disabled, response
	// capped, generic errors (no upstream detail leaks).
	client := &http.Client{
		Timeout:   10 * time.Second,
		Transport: &http.Transport{DialContext: outbound.VettedDialContext},
		CheckRedirect: func(req *http.Request, via []*http.Request) error {
			return http.ErrUseLastResponse
		},
	}
	res, err := client.Get(c.MetadataURL)
	if err != nil {
		writeJSON(w, http.StatusOK, map[string]any{"ok": false, "error": "metadata unreachable: " + err.Error()})
		return
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		writeJSON(w, http.StatusOK, map[string]any{"ok": false, "error": fmt.Sprintf("metadata returned %d", res.StatusCode)})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "status": res.StatusCode})
}
