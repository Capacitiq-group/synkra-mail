// orgadmin.go — the org admin console's store layer (phase 12, migration 010):
// departments, address kinds (group/distribution/role/catch_all), signature
// templates + policy, IP restrictions, SSO config, DSAR queue, org profile,
// user offboard with continuity routing.
package store

import (
	"context"
	"encoding/json"
	"fmt"
	"net/netip"
	"regexp"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"synkra.email/mail/internal/model"
)

// ===== org profile =====

type OrgProfile struct {
	DisplayName     string `json:"display_name"`
	PhysicalAddress string `json:"physical_address"`
	Website         string `json:"website"`
}

func GetOrgProfile(ctx context.Context, q Querier, orgID uuid.UUID) (*OrgProfile, error) {
	p := &OrgProfile{}
	err := q.QueryRow(ctx, `select coalesce(display_name,''), coalesce(physical_address,''), coalesce(website,'')
		from mail.org where id=$1`, orgID).Scan(&p.DisplayName, &p.PhysicalAddress, &p.Website)
	return p, err
}

func UpdateOrgProfile(ctx context.Context, tx pgx.Tx, orgID uuid.UUID, p *OrgProfile) error {
	_, err := tx.Exec(ctx, `update mail.org set display_name=$2, physical_address=$3, website=$4 where id=$1`,
		orgID, p.DisplayName, p.PhysicalAddress, p.Website)
	return err
}

// ===== departments =====

type Department struct {
	ID            uuid.UUID
	OrgID         uuid.UUID
	Name          string
	Description   string
	ManagerUserID *uuid.UUID
	MemberCount   int
	CreatedAt     time.Time
}

func ListDepartments(ctx context.Context, q Querier, orgID uuid.UUID) ([]Department, error) {
	rows, err := q.Query(ctx, `select d.id, d.org_id, d.name, coalesce(d.description,''), d.manager_user_id, d.created_at,
		(select count(*) from mail."user" u where u.department_id=d.id and u.status<>'offboarded')
		from mail.department d where d.org_id=$1 order by d.name`, orgID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []Department
	for rows.Next() {
		var d Department
		if err := rows.Scan(&d.ID, &d.OrgID, &d.Name, &d.Description, &d.ManagerUserID, &d.CreatedAt, &d.MemberCount); err != nil {
			return nil, err
		}
		out = append(out, d)
	}
	return out, rows.Err()
}

func CreateDepartment(ctx context.Context, tx pgx.Tx, d *Department) error {
	if d.ID == uuid.Nil {
		d.ID = uuid.New()
	}
	return tx.QueryRow(ctx, `insert into mail.department (id, org_id, name, description, manager_user_id)
		values ($1,$2,$3,$4,$5) returning created_at`, d.ID, d.OrgID, d.Name, d.Description, d.ManagerUserID).Scan(&d.CreatedAt)
}

func DeleteDepartment(ctx context.Context, tx pgx.Tx, orgID, id uuid.UUID) error {
	_, err := tx.Exec(ctx, `update mail."user" set department_id=null where department_id=$1 and org_id=$2`, id, orgID)
	if err != nil {
		return err
	}
	ct, err := tx.Exec(ctx, `delete from mail.department where id=$1 and org_id=$2`, id, orgID)
	if err != nil {
		return err
	}
	if ct.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

// PatchOrgUser: role and department assignment. Empty values leave them.
func PatchOrgUser(ctx context.Context, tx pgx.Tx, orgID, userID uuid.UUID, role, departmentID *string) error {
	if role != nil && *role != "" {
		if *role != "owner" && *role != "admin" && *role != "member" {
			return fmt.Errorf("invalid role %q", *role)
		}
		if _, err := tx.Exec(ctx, `update mail."user" set role=$2, updated_at=now() where id=$1 and org_id=$3`, userID, *role, orgID); err != nil {
			return err
		}
	}
	if departmentID != nil {
		if *departmentID == "" {
			if _, err := tx.Exec(ctx, `update mail."user" set department_id=null where id=$1 and org_id=$2`, userID, orgID); err != nil {
				return err
			}
		} else {
			depID, perr := uuid.Parse(*departmentID)
			if perr != nil {
				return fmt.Errorf("invalid department id")
			}
			ct, err := tx.Exec(ctx, `update mail."user" set department_id=$2, updated_at=now() where id=$1 and org_id=$3`, userID, depID, orgID)
			if err != nil {
				return err
			}
			if ct.RowsAffected() == 0 {
				return ErrNotFound
			}
		}
	}
	return nil
}

// ===== user offboard with continuity routing =====

// OffboardUser suspends the account, revokes every session, pauses their
// mailbox, and re-points the primary address to the continuity mailbox so
// inbound mail keeps flowing to a colleague (continuity routing).
func OffboardUser(ctx context.Context, tx pgx.Tx, orgID, userID, continuityMailboxID uuid.UUID) error {
	ct, err := tx.Exec(ctx, `update mail."user" set status='suspended', offboarded=true, offboarded_at=now(),
		continuity_mailbox_id=$3, updated_at=now() where id=$1 and org_id=$2 and is_platform_admin=false`, userID, orgID, continuityMailboxID)
	if err != nil {
		return err
	}
	if ct.RowsAffected() == 0 {
		return ErrNotFound
	}
	if _, err := tx.Exec(ctx, `delete from mail.session where user_id=$1`, userID); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `update mail.mailbox set send_status='paused_admin', updated_at=now()
		where owner_user_id=$1 and org_id=$2`, userID, orgID); err != nil {
		return err
	}
	// Continuity: every address that pointed at the offboarded user's
	// mailboxes now delivers to the continuity mailbox.
	_, err = tx.Exec(ctx, `update mail.address a set mailbox_id=$3, kind=case when a.kind in ('user','role') then 'role' else a.kind end
		from mail.mailbox m
		where a.mailbox_id=m.id and m.owner_user_id=$1 and m.org_id=$2`, userID, orgID, continuityMailboxID)
	return err
}

// ===== address kinds (group | distribution | role | catch_all) =====

// CreateAddressFull inserts an address of any kind. Group members are
// mailbox UUIDs; distribution members are external e-mail targets.
func CreateAddressFull(ctx context.Context, tx pgx.Tx, a *model.Address, members []string) error {
	if a.ID == uuid.Nil {
		a.ID = uuid.New()
	}
	membersJSON, _ := json.Marshal(members)
	_, err := tx.Exec(ctx, `insert into mail.address (id, org_id, domain_id, mailbox_id, local, kind, forward_target, members)
		values ($1,$2,$3,$4,$5,$6,$7,$8)`,
		a.ID, a.OrgID, a.DomainID, nullableUUID(a.MailboxID), a.Local, a.Kind, nullableText(&a.ForwardTarget), membersJSON)
	return err
}

func nullableUUID(id uuid.UUID) any {
	if id == uuid.Nil {
		return nil
	}
	return id
}

func nullableText(s *string) any {
	if s == nil || *s == "" {
		return nil
	}
	return *s
}

// AddressMembers returns the stored member list for a group/distribution.
func AddressMembers(ctx context.Context, q Querier, addressID uuid.UUID) ([]string, error) {
	var raw []byte
	if err := q.QueryRow(ctx, `select members from mail.address where id=$1`, addressID).Scan(&raw); err != nil {
		return nil, err
	}
	var out []string
	_ = json.Unmarshal(raw, &out)
	return out, nil
}

// CountOrgOwners counts owner-role users in the org (fix-list v2 N4: the
// last owner must not be demotable).
func CountOrgOwners(ctx context.Context, q Querier, orgID uuid.UUID) (int, error) {
	var n int
	err := q.QueryRow(ctx, `select count(*) from mail."user" where org_id=$1 and role='owner'`, orgID).Scan(&n)
	return n, err
}

// ParseMailboxID accepts a typed ("mb_<uuid>") or bare mailbox id and
// returns the bare uuid (fix-list v2 N3: console surfaces pass typed ids).
func ParseMailboxID(s string) (uuid.UUID, error) {
	if i := strings.IndexByte(s, '_'); i >= 0 {
		s = s[i+1:]
	}
	return uuid.Parse(s)
}

// MailboxInOrg reports whether the mailbox belongs to the org (fix-list v2
// N3): cross-tenant mailbox references must be refused, not just unreachable.
func MailboxInOrg(ctx context.Context, q Querier, mailboxID, orgID uuid.UUID) (bool, error) {
	var n int
	err := q.QueryRow(ctx, `select count(*) from mail.mailbox where id=$1 and org_id=$2`, mailboxID, orgID).Scan(&n)
	return n == 1, err
}

// SetAddressMembers replaces a group/distribution member list. Group members
// are mailbox ids and must all belong to the caller's org (fix-list v2 N3:
// an org A admin could previously add org B mailboxes and read their mail
// through fan-out).
func SetAddressMembers(ctx context.Context, tx pgx.Tx, orgID, addressID uuid.UUID, members []string) error {
	var kind string
	err := tx.QueryRow(ctx, `select kind from mail.address where id=$1 and org_id=$2`, addressID, orgID).Scan(&kind)
	if err != nil {
		return ErrNotFound
	}
	if kind == "group" {
		for _, m := range members {
			mid, perr := ParseMailboxID(m)
			if perr != nil {
				return fmt.Errorf("group member %q is not a mailbox id", m)
			}
			inOrg, err := MailboxInOrg(ctx, tx, mid, orgID)
			if err != nil {
				return err
			}
			if !inOrg {
				return fmt.Errorf("mailbox %s does not belong to this org", m)
			}
		}
	}
	membersJSON, _ := json.Marshal(members)
	ct, err := tx.Exec(ctx, `update mail.address set members=$3 where id=$1 and org_id=$2 and kind in ('group','distribution')`,
		addressID, orgID, membersJSON)
	if err != nil {
		return err
	}
	if ct.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

// ExpandGroup resolves a group/distribution address to delivery targets:
// group → member mailbox IDs; distribution → external targets (SMTP relay
// of distribution lists is a Stage-B item — today they expand to member
// mailboxes listed as internal targets).
func ExpandGroup(ctx context.Context, q Querier, addressID uuid.UUID) ([]uuid.UUID, error) {
	rows, err := q.Query(ctx, `select x::uuid from mail.address a, jsonb_array_elements_text(a.members) x
		where a.id=$1 and a.kind='group'`, addressID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []uuid.UUID
	for rows.Next() {
		var id uuid.UUID
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		out = append(out, id)
	}
	return out, rows.Err()
}

// ===== signature templates =====

type SignatureTemplate struct {
	ID        uuid.UUID
	OrgID     uuid.UUID
	Name      string
	Body      string
	Fields    []string
	IsDefault bool
	Locked    bool
	CreatedAt time.Time
	UpdatedAt time.Time
}

var fieldRe = regexp.MustCompile(`\{\{\s*([a-z_]+)\s*\}\}`)

// TemplateFields extracts the {{field}} names from a body (derived on save,
// never trusted from the caller).
func TemplateFields(body string) []string {
	seen := map[string]bool{}
	var out []string
	for _, m := range fieldRe.FindAllStringSubmatch(body, -1) {
		if !seen[m[1]] {
			seen[m[1]] = true
			out = append(out, m[1])
		}
	}
	return out
}

// RenderTemplate resolves {{field}} placeholders. Unknown fields resolve to
// the empty string (a signature renders cleanly for every user).
func RenderTemplate(body string, values map[string]string) string {
	return fieldRe.ReplaceAllStringFunc(body, func(m string) string {
		f := fieldRe.FindStringSubmatch(m)
		if f == nil {
			return m
		}
		return values[f[1]]
	})
}

const sigTemplateSelect = `select id, org_id, name, body, fields, is_default, locked, created_at, updated_at
	from mail.signature_template`

func scanSigTemplate(row pgx.Row) (*SignatureTemplate, error) {
	var t SignatureTemplate
	var fields []byte
	err := row.Scan(&t.ID, &t.OrgID, &t.Name, &t.Body, &fields, &t.IsDefault, &t.Locked, &t.CreatedAt, &t.UpdatedAt)
	if err != nil {
		return nil, err
	}
	_ = json.Unmarshal(fields, &t.Fields)
	return &t, nil
}

func ListSignatureTemplates(ctx context.Context, q Querier, orgID uuid.UUID) ([]*SignatureTemplate, error) {
	rows, err := q.Query(ctx, sigTemplateSelect+` where org_id=$1 order by is_default desc, created_at`, orgID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []*SignatureTemplate
	for rows.Next() {
		t, err := scanSigTemplate(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, t)
	}
	return out, rows.Err()
}

func GetSignatureTemplate(ctx context.Context, q Querier, orgID, id uuid.UUID) (*SignatureTemplate, error) {
	return scanSigTemplate(q.QueryRow(ctx, sigTemplateSelect+` where org_id=$1 and id=$2`, orgID, id))
}

func CreateSignatureTemplate(ctx context.Context, tx pgx.Tx, t *SignatureTemplate) error {
	if t.ID == uuid.Nil {
		t.ID = uuid.New()
	}
	t.Fields = TemplateFields(t.Body)
	fj, _ := json.Marshal(t.Fields)
	return tx.QueryRow(ctx, `insert into mail.signature_template (id, org_id, name, body, fields, is_default, locked)
		values ($1,$2,$3,$4,$5,$6,$7) returning created_at, updated_at`,
		t.ID, t.OrgID, t.Name, t.Body, fj, t.IsDefault, t.Locked).Scan(&t.CreatedAt, &t.UpdatedAt)
}

func UpdateSignatureTemplate(ctx context.Context, tx pgx.Tx, orgID, id uuid.UUID, name, body *string, isDefault, locked *bool) (*SignatureTemplate, error) {
	t, err := GetSignatureTemplate(ctx, tx, orgID, id)
	if err != nil {
		return nil, err
	}
	if name != nil {
		t.Name = *name
	}
	if body != nil && !t.Locked {
		t.Body = *body
		t.Fields = TemplateFields(t.Body)
	}
	if isDefault != nil {
		t.IsDefault = *isDefault
		if *isDefault {
			if _, err := tx.Exec(ctx, `update mail.signature_template set is_default=false where org_id=$1 and id<>$2`, orgID, id); err != nil {
				return nil, err
			}
		}
	}
	if locked != nil {
		t.Locked = *locked
	}
	fj, _ := json.Marshal(t.Fields)
	_, err = tx.Exec(ctx, `update mail.signature_template set name=$3, body=$4, fields=$5, is_default=$6, locked=$7, updated_at=now()
		where id=$1 and org_id=$2`, id, orgID, t.Name, t.Body, fj, t.IsDefault, t.Locked)
	if err != nil {
		return nil, err
	}
	return t, nil
}

func DeleteSignatureTemplate(ctx context.Context, tx pgx.Tx, orgID, id uuid.UUID) error {
	ct, err := tx.Exec(ctx, `delete from mail.signature_template where id=$1 and org_id=$2`, id, orgID)
	if err != nil {
		return err
	}
	if ct.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

// GetSignaturePolicy returns the org's policy + the default template body.
func GetSignaturePolicy(ctx context.Context, q Querier, orgID uuid.UUID) (string, *SignatureTemplate, error) {
	var policy string
	if err := q.QueryRow(ctx, `select signature_policy from mail.org where id=$1`, orgID).Scan(&policy); err != nil {
		return "", nil, err
	}
	t, err := scanSigTemplate(q.QueryRow(ctx, sigTemplateSelect+` where org_id=$1 and is_default limit 1`, orgID))
	if err != nil {
		return policy, nil, nil // no default template yet — policy still applies
	}
	return policy, t, nil
}

// ResolverValues builds the {{field}} values for a user from their row, the
// org and their department.
func ResolverValues(ctx context.Context, q Querier, orgID, userID uuid.UUID) (map[string]string, error) {
	var fn, ln, email, title, phone, org, dep string
	err := q.QueryRow(ctx, `select u.display_name, u.email, coalesce(u.title,''), coalesce(u.phone,''),
		coalesce(o.display_name, o.name), coalesce(d.name,'')
		from mail."user" u join mail.org o on o.id=u.org_id
		left join mail.department d on d.id=u.department_id
		where u.id=$1 and u.org_id=$2`, userID, orgID).
		Scan(&fn, &email, &title, &phone, &org, &dep)
	if err != nil {
		return nil, err
	}
	// display_name "Thabo Mokoena" → first/last split on the first space.
	first, last := fn, ""
	if i := strings.IndexByte(fn, ' '); i >= 0 {
		first, last = fn[:i], fn[i+1:]
	}
	_ = ln // display_name may carry a middle name; last keeps the remainder
	return map[string]string{
		"first_name": first, "last_name": last, "email": email,
		"title": title, "department": dep, "org": org, "phone": phone,
	}, nil
}

// Does mail."user" have title/phone columns? Migration 010 declares them.
// ===== IP restrictions =====

type IPAllowlistEntry struct {
	ID        uuid.UUID
	OrgID     uuid.UUID
	CIDR      string
	Label     string
	CreatedAt time.Time
}

func ListIPAllowlist(ctx context.Context, q Querier, orgID uuid.UUID) ([]IPAllowlistEntry, error) {
	rows, err := q.Query(ctx, `select id, org_id, cidr, coalesce(label,''), created_at
		from mail.ip_allowlist where org_id=$1 order by created_at`, orgID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []IPAllowlistEntry
	for rows.Next() {
		var e IPAllowlistEntry
		if err := rows.Scan(&e.ID, &e.OrgID, &e.CIDR, &e.Label, &e.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, e)
	}
	return out, rows.Err()
}

func ReplaceIPAllowlist(ctx context.Context, tx pgx.Tx, orgID uuid.UUID, enabled bool, entries []IPAllowlistEntry) error {
	for _, e := range entries {
		if _, err := netip.ParsePrefix(e.CIDR); err != nil {
			return fmt.Errorf("invalid cidr %s", e.CIDR)
		}
	}
	if _, err := tx.Exec(ctx, `update mail.org set ip_restrictions_enabled=$2 where id=$1`, orgID, enabled); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `delete from mail.ip_allowlist where org_id=$1`, orgID); err != nil {
		return err
	}
	for _, e := range entries {
		if _, err := tx.Exec(ctx, `insert into mail.ip_allowlist (id, org_id, cidr, label) values ($1,$2,$3,$4)`,
			uuid.New(), orgID, e.CIDR, e.Label); err != nil {
			return err
		}
	}
	return nil
}

// IPRestrictionsEnabled + IPAllowed power the session middleware.
func IPRestrictionsEnabled(ctx context.Context, q Querier, orgID uuid.UUID) (bool, error) {
	var on bool
	err := q.QueryRow(ctx, `select ip_restrictions_enabled from mail.org where id=$1`, orgID).Scan(&on)
	return on, err
}

func IPAllowed(ctx context.Context, q Querier, orgID uuid.UUID, ip netip.Addr) (bool, error) {
	entries, err := ListIPAllowlist(ctx, q, orgID)
	if err != nil {
		return false, err
	}
	if len(entries) == 0 {
		return true, nil // enabled with no entries = no restriction
	}
	for _, e := range entries {
		p, err := netip.ParsePrefix(e.CIDR)
		if err != nil {
			continue
		}
		if p.Contains(ip) {
			return true, nil
		}
	}
	return false, nil
}

// ===== SSO configuration =====

type SSOConfig struct {
	ID           uuid.UUID
	OrgID        uuid.UUID
	Protocol     string // oidc | saml
	Issuer       string
	MetadataURL  string
	ClientID     string
	SecretSealed string
	Domain       string
	Enforced     bool
	JIT          bool
	UpdatedAt    time.Time
}

func GetSSOConfig(ctx context.Context, q Querier, orgID uuid.UUID) (*SSOConfig, error) {
	var c SSOConfig
	err := q.QueryRow(ctx, `select id, org_id, protocol, coalesce(issuer,''), coalesce(metadata_url,''),
		coalesce(client_id,''), coalesce(client_secret_sealed,''), coalesce(domain,''), enforced, jit, updated_at
		from mail.sso_config where org_id=$1`, orgID).
		Scan(&c.ID, &c.OrgID, &c.Protocol, &c.Issuer, &c.MetadataURL, &c.ClientID, &c.SecretSealed, &c.Domain, &c.Enforced, &c.JIT, &c.UpdatedAt)
	if err != nil {
		return nil, err
	}
	return &c, nil
}

func UpsertSSOConfig(ctx context.Context, tx pgx.Tx, c *SSOConfig) error {
	if c.ID == uuid.Nil {
		c.ID = uuid.New()
	}
	_, err := tx.Exec(ctx, `insert into mail.sso_config (id, org_id, protocol, issuer, metadata_url, client_id, client_secret_sealed, domain, enforced, jit)
		values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
		on conflict (org_id) do update set protocol=$3, issuer=$4, metadata_url=$5, client_id=$6,
		client_secret_sealed=$7, domain=$8, enforced=$9, jit=$10, updated_at=now()`,
		c.ID, c.OrgID, c.Protocol, c.Issuer, c.MetadataURL, c.ClientID, c.SecretSealed, c.Domain, c.Enforced, c.JIT)
	return err
}

// ===== DSAR queue =====

type DSARRequest struct {
	ID            uuid.UUID
	OrgID         uuid.UUID
	Kind          string // access | correction | erasure
	SubjectEmail  string
	SubjectUserID *uuid.UUID
	Status        string // received | in_progress | completed | rejected
	Notes         string
	ReceivedAt    time.Time
	DueAt         time.Time
	CompletedAt   *time.Time
	HandledBy     *uuid.UUID
}

const dsarSelect = `select id, org_id, kind, subject_email, subject_user_id, status, coalesce(notes,''),
	received_at, due_at, completed_at, handled_by from mail.dsar_request`

func scanDSAR(row pgx.Row) (*DSARRequest, error) {
	var d DSARRequest
	err := row.Scan(&d.ID, &d.OrgID, &d.Kind, &d.SubjectEmail, &d.SubjectUserID, &d.Status, &d.Notes,
		&d.ReceivedAt, &d.DueAt, &d.CompletedAt, &d.HandledBy)
	return &d, err
}

func ListDSAR(ctx context.Context, q Querier, orgID uuid.UUID) ([]*DSARRequest, error) {
	rows, err := q.Query(ctx, dsarSelect+` where org_id=$1 order by
		case status when 'received' then 0 when 'in_progress' then 1 else 2 end, due_at`, orgID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []*DSARRequest
	for rows.Next() {
		d, err := scanDSAR(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, d)
	}
	return out, rows.Err()
}

func CreateDSAR(ctx context.Context, tx pgx.Tx, d *DSARRequest) error {
	if d.ID == uuid.Nil {
		d.ID = uuid.New()
	}
	return tx.QueryRow(ctx, `insert into mail.dsar_request (id, org_id, kind, subject_email, subject_user_id, status, notes)
		values ($1,$2,$3,$4,$5,$6,$7) returning received_at, due_at`,
		d.ID, d.OrgID, d.Kind, d.SubjectEmail, d.SubjectUserID, d.Status, d.Notes).Scan(&d.ReceivedAt, &d.DueAt)
}

func SetDSARStatus(ctx context.Context, tx pgx.Tx, orgID, id uuid.UUID, status, notes string, handledBy uuid.UUID) error {
	const q = `update mail.dsar_request set status=$3, notes=case when $4='' then notes else $4 end,
		completed_at=case when $3 in ('completed','rejected') then now() else completed_at end,
		handled_by=$5 where id=$1 and org_id=$2`
	ct, err := tx.Exec(ctx, q, id, orgID, status, notes, handledBy)
	if err != nil {
		return err
	}
	if ct.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

// ===== org-level audit =====

type AuditEvent struct {
	ID           uuid.UUID
	ActorID      *uuid.UUID
	ActorName    string
	Action       string
	Target       string
	Reason       string
	Impersonated bool
	CreatedAt    time.Time
}

func ListOrgAudit(ctx context.Context, q Querier, orgID uuid.UUID, limit int) ([]AuditEvent, error) {
	if limit <= 0 || limit > 500 {
		limit = 200
	}
	rows, err := q.Query(ctx, `select a.id, a.actor_user_id, coalesce(u.display_name,''), a.action,
		coalesce(a.target_type,'') || ':' || coalesce(a.target_id,''), coalesce(a.reason,''), a.impersonated, a.created_at
		from mail.audit_event a
		join mail."user" u on u.id = a.actor_user_id
		where u.org_id=$1
		order by a.created_at desc limit $2`, orgID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []AuditEvent
	for rows.Next() {
		var e AuditEvent
		if err := rows.Scan(&e.ID, &e.ActorID, &e.ActorName, &e.Action, &e.Target, &e.Reason, &e.Impersonated, &e.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, e)
	}
	return out, rows.Err()
}
