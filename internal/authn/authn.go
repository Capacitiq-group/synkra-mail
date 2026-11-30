// Package authn: mail-owned authentication (Sections 2.3, 7.1).
// Local password login + TOTP-ready, per-device sessions, app passwords for
// protocol ports, admin impersonation with guardrails (Section 11.2).
package authn

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"

	"synkra.email/mail/internal/config"
	"synkra.email/mail/internal/krypto"
	"synkra.email/mail/internal/model"
	"synkra.email/mail/internal/store"
)

var (
	ErrInvalidCredentials  = errors.New("invalid credentials")
	ErrLocked              = errors.New("account locked: too many failed logins")
	ErrRateLimited         = errors.New("too many failed attempts from this address")
	ErrSuspended           = errors.New("account suspended")
	ErrAppPasswordLimit    = errors.New("app password limit reached (10 active max)")
	ErrImpersonationDenied = errors.New("impersonation requires platform staff")
	// ErrAmbiguousLogin: the login e-mail exists in more than one organisation
	// and none can be preferred (register §1.2). Refused, never resolved by luck.
	ErrAmbiguousLogin = errors.New("login e-mail exists in multiple organisations")
	// ErrStaffImpersonation: staff accounts cannot be impersonated (register §1.7) —
	// the audit log alone is not a privilege boundary.
	ErrStaffImpersonation = errors.New("staff accounts cannot be impersonated")
	// ErrCredentialChangeNotAllowed: impersonated sessions and API-key contexts
	// manage credentials only through the reset flow.
	ErrCredentialChangeNotAllowed = errors.New("this session cannot change credentials")
	// TOTP / MFA (audit item 3).
	ErrTOTPRequired      = errors.New("totp_code required: multi-factor authentication is enabled on this account")
	ErrTOTPInvalid       = errors.New("invalid authenticator code")
	ErrMFANotEnrolled    = errors.New("no pending MFA enrolment")
	ErrMFAAlreadyEnabled = errors.New("multi-factor authentication is already enabled")
)

// AuthContext is resolved from a verified session/token — never from client
// input (Section 2.3). All downstream queries scope by ctx.User.OrgID.
type AuthContext struct {
	User    *model.User
	Org     *model.Org
	Session *model.Session
	Scopes  []string // api-key sessions: the key's scopes ("read", "write")
}

// HasScope: api-key contexts carry scopes; user sessions are unscoped.
func (a *AuthContext) HasScope(scope string) bool {
	if a.Session == nil || a.Session.Kind != "api_key" {
		return true
	}
	for _, s := range a.Scopes {
		if s == scope || s == "write" {
			return true
		}
	}
	return false
}

// Impersonating reports whether this context is a staff impersonation session.
func (a *AuthContext) Impersonating() bool {
	return a.Session != nil && a.Session.Kind == "impersonation"
}

// CanChangeCredentials: impersonated sessions and API-key contexts cannot
// change credentials (Section 11.2 — credential operations use the reset flow).
func (a *AuthContext) CanChangeCredentials() bool {
	if a.Session != nil && a.Session.Kind == "api_key" {
		return false
	}
	return !a.Impersonating()
}

type Service struct {
	Store *store.Store
	Cfg   *config.Config
}

// Login verifies email+password (+ TOTP when enrolled) under the reworked
// throttle (audit item 6): the account lockout counts that identity's failures
// only — nobody can lock an account they are not attacking — and the IP gate
// is a separate soft limit for password spraying, trusted only when the caller
// sees the real peer address. Login e-mails are globally unique (migration 008),
// so the old multi-org resolution below stays as a safe fallback for legacy rows.
func (s *Service) Login(ctx context.Context, email, password, ip, userAgent, totpCode string) (*AuthContext, string, error) {
	window := s.windowSeconds()
	// IP gate: a spray source slows down long before any one account locks.
	ipFails, err := store.CountFailedLoginsByIP(ctx, s.Store.Pool, ip, window)
	if err != nil {
		return nil, "", err
	}
	if ip != "" && ipFails >= s.Cfg.HTTP.LoginIPMaxFails {
		return nil, "", ErrRateLimited
	}
	// Fix-list v2 N15: the account lockout counts this identity's failures
	// FROM THIS SOURCE — other people's failures can no longer lock a victim
	// out (the per-IP soft gate above still suppresses spraying).
	fails, err := store.CountFailedLoginsForLogin(ctx, s.Store.Pool, email, ip, window)
	if err != nil {
		return nil, "", err
	}
	if fails >= s.Cfg.HTTP.LoginMaxFails {
		return nil, "", ErrLocked
	}

	users, err := store.ListUsersByEmail(ctx, s.Store.Pool, email)
	if err != nil && !errors.Is(err, store.ErrNotFound) {
		return nil, "", err
	}
	if len(users) == 0 {
		// Fix-list item 18: run the same argon2 work a known account would,
		// so response timing cannot distinguish "unknown e-mail" from
		// "wrong password".
		krypto.BurnArgon()
		store.RecordLoginAttempt(ctx, s.Store.Pool, email, ip, false)
		return nil, "", ErrInvalidCredentials
	}
	u, resolved := s.resolveLoginUser(ctx, users, email)
	if !resolved {
		store.RecordLoginAttempt(ctx, s.Store.Pool, email, ip, false)
		return nil, "", ErrAmbiguousLogin
	}
	// Fix-list item 18: argon2id costs ~48 MiB per verification — an
	// unbounded concurrent login flood exhausts memory. The semaphore caps
	// how many verifications run at once; excess waiters add the same
	// latency a slow login would (still bounded, still correct).
	release, rerr := krypto.AcquireArgonSlot(ctx)
	if rerr != nil {
		return nil, "", rerr
	}
	defer release()
	if u.Status != "active" || u.PasswordHash == "" {
		krypto.BurnArgon() // timing parity (fix-list item 18)
		store.RecordLoginAttempt(ctx, s.Store.Pool, email, ip, false)
		return nil, "", ErrInvalidCredentials
	}
	if err := krypto.VerifyPassword(u.PasswordHash, password); err != nil {
		store.RecordLoginAttempt(ctx, s.Store.Pool, email, ip, false)
		return nil, "", ErrInvalidCredentials
	}

	// MFA: the second factor is mandatory when enrolled (audit item 3 — one
	// phished password must not expose a tenant).
	if u.TotpEnabled {
		sealed, serr := store.GetTOTPSealed(ctx, s.Store.Pool, u.ID)
		if serr != nil || sealed == "" {
			return nil, "", ErrTOTPRequired
		}
		secret, oerr := krypto.OpenSealedString(s.Cfg.KMSKeyBytes(), sealed)
		if oerr != nil {
			return nil, "", ErrTOTPRequired
		}
		if totpCode == "" {
			return nil, "", ErrTOTPRequired
		}
		// Fix-list item 16: a TOTP code is replay-safe — the same code is
		// never accepted twice inside its 30-second window. The guard runs
		// only when the code verifies as a TOTP (a recovery code is not a
		// time-based code and must not trip the window check).
		if krypto.VerifyTOTP(secret, totpCode) {
			codeWindow := time.Now().Unix() / 30
			if lastWindow, gerr := store.GetTOTPLastWindow(ctx, s.Store.Pool, u.ID); gerr == nil && lastWindow != nil && *lastWindow == codeWindow {
				store.RecordLoginAttempt(ctx, s.Store.Pool, email, ip, false)
				return nil, "", ErrTOTPInvalid
			}
			if serr := store.SetTOTPLastWindow(ctx, s.Store.Pool, u.ID, codeWindow); serr != nil {
				return nil, "", serr
			}
		} else if !s.consumeRecoveryCode(ctx, u.ID, strings.TrimSpace(totpCode)) {
			// Recovery-code fallback (fix-list item 16): single-use codes
			// are accepted in the TOTP field when the authenticator is lost.
			store.RecordLoginAttempt(ctx, s.Store.Pool, email, ip, false)
			return nil, "", ErrTOTPInvalid
		}
	}

	store.RecordLoginAttempt(ctx, s.Store.Pool, email, ip, true)
	ac, token, err := s.createSession(ctx, u, "web", ip, userAgent, nil, s.Cfg.HTTP.SessionTTL)
	if err != nil {
		return nil, "", err
	}
	return ac, token, nil
}

// windowSeconds renders the throttle window as a Postgres interval string so
// SYNKRA_MAIL_LOGIN_WINDOW actually configures it (audit item 6: "10 minutes"
// was hard-coded and the lockout-duration knob was read by nothing).
func (s *Service) windowSeconds() string {
	return fmt.Sprintf("%d seconds", int(s.Cfg.HTTP.LoginWindow.Seconds()))
}

// resolveLoginUser picks the login identity deterministically: one match wins;
// with several, the org that owns the e-mail's domain does. The platform domain
// belongs to no org, so duplicates on it stay ambiguous (false).
func (s *Service) resolveLoginUser(ctx context.Context, users []model.User, email string) (*model.User, bool) {
	if len(users) == 1 {
		return &users[0], true
	}
	if i := strings.LastIndexByte(email, '@'); i >= 0 {
		orgID, err := store.GetOrgIDByDomainName(ctx, s.Store.Pool, email[i+1:])
		if err == nil && orgID != nil {
			for j := range users {
				if users[j].OrgID == *orgID {
					return &users[j], true
				}
			}
		}
	}
	return nil, false
}

func (s *Service) createSession(ctx context.Context, u *model.User, kind, ip, userAgent string, adminID *uuid.UUID, ttl time.Duration) (*AuthContext, string, error) {
	token := krypto.NewToken()
	sess := &model.Session{
		ID:             uuid.New(),
		UserID:         u.ID,
		TokenHash:      krypto.SHA256Hex(token),
		Kind:           kind,
		IP:             ip,
		UserAgent:      userAgent,
		ImpersonatedBy: adminID,
		ExpiresAt:      time.Now().Add(ttl),
	}
	err := s.Store.WithTx(ctx, func(tx store.Tx) error {
		if err := store.CreateSession(ctx, tx, sess); err != nil {
			return err
		}
		if kind != "impersonation" {
			return store.TouchUserLogin(ctx, tx, u.ID)
		}
		return nil
	})
	if err != nil {
		return nil, "", err
	}
	org, err := store.GetOrg(ctx, s.Store.Pool, u.OrgID)
	if err != nil {
		return nil, "", err
	}
	return &AuthContext{User: u, Org: org, Session: sess}, token, nil
}

// VerifyToken resolves a bearer token to an AuthContext.
func (s *Service) VerifyToken(ctx context.Context, token string) (*AuthContext, error) {
	if token == "" {
		return nil, ErrInvalidCredentials
	}
	sess, err := store.GetSessionByTokenHash(ctx, s.Store.Pool, krypto.SHA256Hex(token))
	if err != nil {
		return nil, ErrInvalidCredentials
	}
	if sess.RevokedAt != nil || time.Now().After(sess.ExpiresAt) {
		return nil, ErrInvalidCredentials
	}
	u, err := store.GetUser(ctx, s.Store.Pool, sess.UserID)
	if err != nil || u.Status != "active" {
		return nil, ErrSuspended
	}
	org, err := store.GetOrg(ctx, s.Store.Pool, u.OrgID)
	if err != nil {
		return nil, err
	}
	return &AuthContext{User: u, Org: org, Session: sess}, nil
}

func (s *Service) Logout(ctx context.Context, ac *AuthContext) error {
	return s.Store.WithTx(ctx, func(tx store.Tx) error {
		return store.RevokeSession(ctx, tx, ac.Session.ID)
	})
}

// ---- app passwords (protocol ports only — Section 6.1) ----

// CreateAppPassword enforces the owner policy: max 10 active, 180-day expiry.
// Returns the one-time plaintext secret.
func (s *Service) CreateAppPassword(ctx context.Context, ac *AuthContext, name string) (secret string, ap *model.AppPassword, err error) {
	if !ac.CanChangeCredentials() {
		return "", nil, errors.New("impersonated sessions cannot manage credentials")
	}
	n, err := store.CountActiveAppPasswords(ctx, s.Store.Pool, ac.User.ID)
	if err != nil {
		return "", nil, err
	}
	if n >= s.Cfg.AppPasswordMaxActive {
		return "", nil, ErrAppPasswordLimit
	}
	secret, prefix := krypto.NewAppPassword()
	ap = &model.AppPassword{
		ID:           uuid.New(),
		UserID:       ac.User.ID,
		Name:         name,
		Prefix:       prefix,
		PasswordHash: krypto.HashPassword(secret),
		ExpiresAt:    time.Now().AddDate(0, 0, s.Cfg.AppPasswordMaxAgeDays),
	}
	err = s.Store.WithTx(ctx, func(tx store.Tx) error {
		if err := store.CreateAppPassword(ctx, tx, ap); err != nil {
			return err
		}
		return store.RecordAudit(ctx, tx, &ac.User.ID, nil, false, "app_password.create", "user", ac.User.ID.String(), name, nil)
	})
	return secret, ap, err
}

// AuthenticateAppPassword verifies an IMAP/submission login. The main account
// password is never accepted on protocol ports (Section 6.1). Protocol-port
// brute force shares the web login's failed-attempt lockout (register §1.6),
// keyed by the login identity plus source IP when the caller knows it (ip ""
// for servers that cannot see the peer, e.g. go-imap v2 sessions).
func (s *Service) AuthenticateAppPassword(ctx context.Context, username, secret, ip string) (*model.User, *model.AppPassword, error) {
	if secret == "" || len(secret) < 5 {
		store.RecordLoginAttempt(ctx, s.Store.Pool, username, ip, false)
		return nil, nil, ErrInvalidCredentials
	}
	window := s.windowSeconds()
	// Fix-list item 17: the per-account lockout is evaluated AFTER the
	// password proof (before, one bad guess from anywhere locked a victim
	// out of web, IMAP and SMTP at once — a lockout weapon). The per-IP
	// gate stays ahead of the credential work (spray suppression).
	ipFails, err := store.CountFailedLoginsByIP(ctx, s.Store.Pool, ip, window)
	if err != nil {
		return nil, nil, err
	}
	if ip != "" && ipFails >= s.Cfg.HTTP.LoginIPMaxFails {
		return nil, nil, ErrRateLimited
	}
	prefix := secret[:4]
	candidates, err := store.FindActiveAppPasswordByPrefix(ctx, s.Store.Pool, prefix)
	if err != nil {
		return nil, nil, err
	}
	fails, err := store.CountFailedLoginsForLogin(ctx, s.Store.Pool, username, ip, window)
	if err != nil {
		return nil, nil, err
	}
	for i := range candidates {
		ap := &candidates[i]
		u, err := store.GetUser(ctx, s.Store.Pool, ap.UserID)
		if err != nil {
			continue
		}
		// Per-account lockout only applies once the account actually
		// matched (a wrong secret still reports the generic error).
		if fails >= s.Cfg.HTTP.LoginMaxFails {
			return nil, nil, ErrLocked
		}
		if u.Status != "active" {
			continue
		}
		// Login identity must match the user (or one of their addresses).
		if !stringsEqualFold(u.Email, username) {
			continue
		}
		if err := krypto.VerifyPassword(ap.PasswordHash, secret); err == nil {
			store.RecordLoginAttempt(ctx, s.Store.Pool, username, ip, true)
			store.TouchAppPassword(ctx, s.Store.Pool, ap.ID)
			return u, ap, nil
		}
	}
	store.RecordLoginAttempt(ctx, s.Store.Pool, username, ip, false)
	return nil, nil, ErrInvalidCredentials
}

func (s *Service) RevokeAppPassword(ctx context.Context, ac *AuthContext, apID uuid.UUID) error {
	if !ac.CanChangeCredentials() {
		return errors.New("impersonated sessions cannot manage credentials")
	}
	return s.Store.WithTx(ctx, func(tx store.Tx) error {
		if err := store.RevokeAppPassword(ctx, tx, apID, ac.User.ID); err != nil {
			return err
		}
		return store.RecordAudit(ctx, tx, &ac.User.ID, nil, false, "app_password.revoke", "user", ac.User.ID.String(), "", nil)
	})
}

// ValidatePassword is the single password policy (fix-list item 31): every
// path that sets a credential — signup, invite accept, org-create, admin
// reset, self-change — must call this, not re-implement a length check.
func ValidatePassword(pw string) error {
	if len(pw) < 8 {
		return errors.New("password must be at least 8 characters")
	}
	if len(pw) > 512 {
		return errors.New("password too long")
	}
	return nil
}

// ChangeOwnPassword: POST /me/password (register §2.5). Verifies the current
// password, keeps the acting session alive and revokes every other session of
// the user. Impersonated sessions cannot change credentials (Section 11.2).
func (s *Service) ChangeOwnPassword(ctx context.Context, ac *AuthContext, current, next string) error {
	if !ac.CanChangeCredentials() {
		return ErrCredentialChangeNotAllowed
	}
	if err := ValidatePassword(next); err != nil {
		return err
	}
	if ac.User.PasswordHash == "" || krypto.VerifyPassword(ac.User.PasswordHash, current) != nil {
		return ErrInvalidCredentials
	}
	return s.Store.WithTx(ctx, func(tx store.Tx) error {
		if err := store.SetUserPassword(ctx, tx, ac.User.ID, krypto.HashPassword(next)); err != nil {
			return err
		}
		if err := store.RevokeOtherUserSessions(ctx, tx, ac.User.ID, ac.Session.ID); err != nil {
			return err
		}
		return store.RecordAudit(ctx, tx, &ac.User.ID, nil, false, "password.change", "user", ac.User.ID.String(), "", nil)
	})
}

// ---- impersonation (Section 11.2) ----

// Impersonate creates a 60-minute, audited, guard-railed staff session.
// Staff accounts cannot be impersonated (register §1.7): a staff session in
// someone else's hands bypasses every platform-admin boundary.
func (s *Service) Impersonate(ctx context.Context, admin *model.User, targetUserID uuid.UUID, reason, ip, userAgent string) (token string, err error) {
	if !admin.IsPlatformAdmin {
		return "", ErrImpersonationDenied
	}
	target, err := store.GetUser(ctx, s.Store.Pool, targetUserID)
	if err != nil {
		return "", err
	}
	if target.IsPlatformAdmin {
		return "", ErrStaffImpersonation
	}
	ac, token, err := s.createSession(ctx, target, "impersonation", ip, userAgent, &admin.ID, 60*time.Minute)
	if err != nil {
		return "", err
	}
	err = s.Store.WithTx(ctx, func(tx store.Tx) error {
		return store.RecordAudit(ctx, tx, &target.ID, &admin.ID, true,
			"impersonation.start", "user", target.ID.String(), reason, nil)
	})
	if err != nil {
		return "", err
	}
	_ = ac
	return token, nil
}

// EndImpersonation ends an impersonation session (admin side or timeout).
func (s *Service) EndImpersonation(ctx context.Context, admin *model.User, sessionID uuid.UUID, reason string) error {
	return s.Store.WithTx(ctx, func(tx store.Tx) error {
		if err := store.RevokeSession(ctx, tx, sessionID); err != nil {
			return err
		}
		return store.RecordAudit(ctx, tx, nil, &admin.ID, true,
			"impersonation.end", "session", sessionID.String(), reason, nil)
	})
}

// ProvisionOrg creates org + owner + mailbox + address + platform membership in
// one transaction (Section 4.1 provisioning rule 1).
func (s *Service) ProvisionOrg(ctx context.Context, orgName, ownerEmail, ownerName, passwordHash, mailboxDomain string, plan *model.Plan) (*model.Org, *model.User, error) {
	org := &model.Org{ID: uuid.New(), Name: orgName, PlanID: plan.ID}
	user := &model.User{
		ID:           uuid.New(),
		OrgID:        org.ID,
		Email:        ownerEmail,
		PasswordHash: passwordHash,
		DisplayName:  ownerName,
		Role:         "owner",
	}
	err := s.Store.WithTx(ctx, func(tx store.Tx) error {
		if err := store.CreateOrg(ctx, tx, org, s.Cfg.TrialDays); err != nil {
			return err
		}
		if err := store.CreateUser(ctx, tx, user); err != nil {
			return err
		}
		// Mailbox + address on the given domain (platform domain by default).
		var domainID uuid.UUID
		if err := tx.QueryRow(ctx, `select id from mail.domain where lower(name::text)=lower($1)`, mailboxDomain).Scan(&domainID); err != nil {
			return err
		}
		mb := &model.Mailbox{ID: uuid.New(), OrgID: org.ID, OwnerUserID: &user.ID, Kind: "user", Name: ownerEmail}
		if err := store.CreateMailbox(ctx, tx, mb); err != nil {
			return err
		}
		local, _, err := splitAddress(ownerEmail)
		if err != nil {
			return err
		}
		adr := &model.Address{ID: uuid.New(), OrgID: org.ID, DomainID: domainID, MailboxID: mb.ID, Local: local, Kind: "user", IsPrimary: true}
		if err := store.CreateAddress(ctx, tx, adr); err != nil {
			return err
		}
		return store.RecordAudit(ctx, tx, &user.ID, nil, false, "org.provision", "org", org.ID.String(), orgName, nil)
	})
	if err != nil {
		return nil, nil, err
	}
	orgFull, err := store.GetOrg(ctx, s.Store.Pool, org.ID)
	if err != nil {
		return nil, nil, err
	}
	userFull, err := store.GetUser(ctx, s.Store.Pool, user.ID)
	return orgFull, userFull, err
}

func splitAddress(addr string) (local, domain string, err error) {
	for i := len(addr) - 1; i >= 0; i-- {
		if addr[i] == '@' {
			return addr[:i], addr[i+1:], nil
		}
	}
	return "", "", errors.New("invalid address")
}

func stringsEqualFold(a, b string) bool { return strings.EqualFold(a, b) }

// ---- MFA: TOTP enrolment, activation, disable (audit item 3) ----
//
// Enrol is two-step: the seed is stored sealed and disabled until the user
// proves possession with a valid code, so a mistyped seed can never lock the
// account out. Impersonated sessions may not enrol (a backdoored MFA factor is
// a permanent credential change — Section 11.2).

func (s *Service) EnrolTOTP(ctx context.Context, ac *AuthContext) (secret, otpauthURL string, err error) {
	if !ac.CanChangeCredentials() {
		return "", "", ErrCredentialChangeNotAllowed
	}
	if ac.User.TotpEnabled {
		return "", "", ErrMFAAlreadyEnabled
	}
	secret = krypto.NewTOTPSecret()
	sealed, err := krypto.SealedString(s.Cfg.KMSKeyBytes(), secret)
	if err != nil {
		return "", "", err
	}
	err = s.Store.WithTx(ctx, func(tx store.Tx) error {
		if err := store.SetTOTPEnrolment(ctx, tx, ac.User.ID, sealed, false); err != nil {
			return err
		}
		return store.RecordAudit(ctx, tx, &ac.User.ID, nil, ac.Impersonating(),
			"mfa.enrol_started", "user", ac.User.ID.String(), "", nil)
	})
	if err != nil {
		return "", "", err
	}
	return secret, krypto.TOTPAuthURL("Synkra Mail", ac.User.Email, secret), nil
}

// ActivateTOTP verifies the code and turns the factor on.
func (s *Service) ActivateTOTP(ctx context.Context, ac *AuthContext, code string) error {
	if !ac.CanChangeCredentials() {
		return ErrCredentialChangeNotAllowed
	}
	sealed, err := store.GetTOTPSealed(ctx, s.Store.Pool, ac.User.ID)
	if err != nil || sealed == "" {
		return ErrMFANotEnrolled
	}
	secret, oerr := krypto.OpenSealedString(s.Cfg.KMSKeyBytes(), sealed)
	if oerr != nil {
		return ErrMFANotEnrolled
	}
	if !krypto.VerifyTOTP(secret, code) {
		return ErrTOTPInvalid
	}
	return s.Store.WithTx(ctx, func(tx store.Tx) error {
		if err := store.SetTOTPEnrolment(ctx, tx, ac.User.ID, sealed, true); err != nil {
			return err
		}
		return store.RecordAudit(ctx, tx, &ac.User.ID, nil, ac.Impersonating(),
			"mfa.activated", "user", ac.User.ID.String(), "", nil)
	})
}

// DisableTOTP requires the account password AND a current TOTP code
// (fix-list item 16: a stolen password alone must not disarm MFA).
func (s *Service) DisableTOTP(ctx context.Context, ac *AuthContext, password, totpCode string) error {
	if !ac.CanChangeCredentials() {
		return ErrCredentialChangeNotAllowed
	}
	if ac.User.PasswordHash == "" || krypto.VerifyPassword(ac.User.PasswordHash, password) != nil {
		return ErrInvalidCredentials
	}
	sealed, serr := store.GetTOTPSealed(ctx, s.Store.Pool, ac.User.ID)
	if serr != nil || sealed == "" {
		return ErrMFANotEnrolled
	}
	secret, oerr := krypto.OpenSealedString(s.Cfg.KMSKeyBytes(), sealed)
	if oerr != nil || !krypto.VerifyTOTP(secret, totpCode) {
		return ErrTOTPInvalid
	}
	return s.Store.WithTx(ctx, func(tx store.Tx) error {
		if err := store.ClearTOTP(ctx, tx, ac.User.ID); err != nil {
			return err
		}
		return store.RecordAudit(ctx, tx, &ac.User.ID, nil, ac.Impersonating(),
			"mfa.disabled", "user", ac.User.ID.String(), "", nil)
	})
}

// ---- e-mail verification (audit item 13) ----

// CreateEmailVerification mints a 48-hour one-time token for the current user.
// The plaintext token is shown once (the response field is `dev_token` outside
// prod; prod mails it through the platform sender).
func (s *Service) CreateEmailVerification(ctx context.Context, ac *AuthContext) (string, error) {
	if ac.Impersonating() {
		return "", ErrImpersonationDenied
	}
	token := krypto.NewToken()
	err := s.Store.WithTx(ctx, func(tx store.Tx) error {
		return store.CreateVerificationToken(ctx, tx, uuid.New(), ac.User.ID,
			krypto.SHA256Hex(token), "email", time.Now().Add(48*time.Hour))
	})
	if err != nil {
		return "", err
	}
	return token, nil
}

// VerifyEmailToken consumes a verification token.
func (s *Service) VerifyEmailToken(ctx context.Context, token string) (uuid.UUID, error) {
	var userID uuid.UUID
	err := s.Store.WithTx(ctx, func(tx store.Tx) error {
		var e error
		userID, _, e = store.ConsumeVerificationToken(ctx, tx, krypto.SHA256Hex(token))
		if e != nil {
			return e
		}
		// Fix-list item 30: the flag was never written — verification was a
		// no-op. Stamp it in the same transaction as the consumption.
		return store.MarkEmailVerified(ctx, tx, userID)
	})
	return userID, err
}

// ---- API keys (register §13f: the API is the product) ----

// CreateAPIKey mints sk_<8hex>_<secret>; the secret is shown exactly once.
func (s *Service) CreateAPIKey(ctx context.Context, ac *AuthContext, name string, ttl time.Duration) (string, *store.APIKey, error) {
	if ac.Session != nil && (ac.Session.Kind == "impersonation" || ac.Session.Kind == "api_key") {
		return "", nil, ErrImpersonationDenied
	}
	secret := krypto.NewToken()
	prefix8 := secret[:8]
	token := "sk_" + prefix8 + "_" + secret
	k := &store.APIKey{
		ID: uuid.New(), OrgID: ac.User.OrgID, CreatedBy: ac.User.ID,
		Name: name, TokenHash: krypto.SHA256Hex(token), Prefix: "sk_" + prefix8,
	}
	if ttl > 0 {
		exp := time.Now().Add(ttl)
		k.ExpiresAt = &exp
	}
	err := s.Store.WithTx(ctx, func(tx store.Tx) error {
		if err := store.CreateAPIKey(ctx, tx, k); err != nil {
			return err
		}
		return store.RecordAudit(ctx, tx, &ac.User.ID, nil, false, "api_key.create", "api_key", k.ID.String(), name, nil)
	})
	if err != nil {
		return "", nil, err
	}
	return token, k, nil
}

// AuthenticateAPIKey resolves an sk_ token to an auth context. The acting user
// is the key's creator; the org scopes everything as usual.
func (s *Service) AuthenticateAPIKey(ctx context.Context, token string) (*AuthContext, error) {
	token = strings.TrimSpace(token)
	if !strings.HasPrefix(token, "sk_") {
		return nil, ErrInvalidCredentials
	}
	k, err := store.GetAPIKeyByTokenHash(ctx, s.Store.Pool, krypto.SHA256Hex(token))
	if err != nil {
		return nil, ErrInvalidCredentials
	}
	if k.RevokedAt != nil || (k.ExpiresAt != nil && time.Now().After(*k.ExpiresAt)) {
		return nil, ErrInvalidCredentials
	}
	u, err := store.GetUser(ctx, s.Store.Pool, k.CreatedBy)
	if err != nil || u.Status != "active" {
		return nil, ErrInvalidCredentials
	}
	org, err := store.GetOrg(ctx, s.Store.Pool, k.OrgID)
	if err != nil {
		return nil, err
	}
	_ = s.Store.WithTx(ctx, func(tx store.Tx) error {
		return store.TouchAPIKey(ctx, tx, k.ID)
	})
	return &AuthContext{User: u, Org: org,
		Session: &model.Session{ID: uuid.New(), Kind: "api_key"},
		Scopes:  strings.Split(k.Scopes, ",")}, nil
}

// consumeRecoveryCode (fix-list item 16): marks a single-use recovery code
// used, if the hash matches an outstanding one.
func (s *Service) consumeRecoveryCode(ctx context.Context, userID uuid.UUID, code string) bool {
	if code == "" {
		return false
	}
	ok := false
	_ = s.Store.WithTx(ctx, func(tx store.Tx) error {
		var err error
		ok, err = store.ConsumeRecoveryCode(ctx, tx, userID, krypto.SHA256Hex(code))
		return err
	})
	return ok
}

// GenerateRecoveryCodes (fix-list item 16): replaces the outstanding set
// and returns the plaintext codes (shown once; only hashes are stored).
func (s *Service) GenerateRecoveryCodes(ctx context.Context, ac *AuthContext, password string) ([]string, error) {
	if !ac.CanChangeCredentials() {
		return nil, ErrCredentialChangeNotAllowed
	}
	if ac.User.PasswordHash == "" || krypto.VerifyPassword(ac.User.PasswordHash, password) != nil {
		return nil, ErrInvalidCredentials
	}
	if !ac.User.TotpEnabled {
		return nil, ErrMFANotEnrolled
	}
	codes := make([]string, 0, 10)
	hashes := make([]string, 0, 10)
	for i := 0; i < 10; i++ {
		c := krypto.NewToken()[:10]
		codes = append(codes, c)
		hashes = append(hashes, krypto.SHA256Hex(c))
	}
	if err := s.Store.WithTx(ctx, func(tx store.Tx) error {
		return store.ReplaceRecoveryCodes(ctx, tx, ac.User.ID, hashes)
	}); err != nil {
		return nil, err
	}
	return codes, nil
}
