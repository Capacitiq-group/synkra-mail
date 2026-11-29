-- 012_fixlist_mfa.sql — fix-list item 16: MFA hardening.

-- TOTP replay guard: the 30-second window index a code was accepted in.
alter table mail."user" add column if not exists totp_last_window bigint;

-- Single-use recovery codes (the UI already shows a recovery-code set).
create table if not exists mail.recovery_code (
  id         uuid primary key,
  user_id    uuid not null references mail."user"(id),
  code_hash  text not null,
  used_at    timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists recovery_code_user_idx on mail.recovery_code (user_id, used_at);

-- API keys are scoped (read | write), never unbounded.
alter table mail.api_key add column if not exists scopes text not null default 'read';

-- Login throttle query indexes (fix-list item 17).
create index if not exists login_attempt_ip_idx on mail.login_attempt (ip, created_at);
create index if not exists login_attempt_email_created_idx on mail.login_attempt (email, created_at);
