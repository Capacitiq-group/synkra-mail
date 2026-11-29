-- 010_org_admin_console.sql — phase 12 (29 November 2026): the org admin
-- console's data model: departments, address groups/distribution/catch-all/
-- role kinds, company signature templates + policy, IP restrictions, SSO
-- configuration, DSAR queue, org profile fields, user offboard continuity.

-- ===== org profile =====
alter table mail.org add column if not exists display_name text;
alter table mail.org add column if not exists physical_address text;
alter table mail.org add column if not exists website text;

-- ===== departments =====
create table if not exists mail.department (
  id              uuid primary key,
  org_id          uuid not null references mail.org(id),
  name            text not null,
  description     text,
  manager_user_id uuid references mail."user"(id),
  created_at      timestamptz not null default now(),
  unique (org_id, name)
);
alter table mail."user" add column if not exists department_id uuid references mail.department(id);

-- ===== user offboard + continuity routing =====
alter table mail."user" add column if not exists title text;
alter table mail."user" add column if not exists phone text;
alter table mail."user" add column if not exists offboarded boolean not null default false;
alter table mail."user" add column if not exists continuity_mailbox_id uuid references mail.mailbox(id);
alter table mail."user" add column if not exists offboarded_at timestamptz;

-- ===== address kinds: group | distribution | role | catch_all =====
-- group        — fan-out to member mailboxes (members = [mailbox-uuid...])
-- distribution — fan-out to external addresses (members = [email...])
-- role         — shared role mailbox front (sales@, support@) → mailbox_id
-- catch_all    — domain-wide fallback → mailbox_id (one per domain)
alter table mail.address add column if not exists members jsonb not null default '[]';
alter table mail.address alter column mailbox_id drop not null;
create unique index if not exists address_catchall_idx on mail.address (domain_id) where kind='catch_all';

-- ===== company signature templates + policy =====
create table if not exists mail.signature_template (
  id         uuid primary key,
  org_id     uuid not null references mail.org(id),
  name       text not null,
  body       text not null,               -- supports {{first_name}} {{last_name}} {{email}} {{title}} {{department}} {{org}} {{phone}}
  fields     jsonb not null default '[]', -- declared field names (derived on save)
  is_default boolean not null default false,
  locked     boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table mail.org add column if not exists signature_policy text not null default 'off';
-- off | default (composer prefills) | enforced (server-side check on save)

-- ===== IP restrictions =====
create table if not exists mail.ip_allowlist (
  id         uuid primary key,
  org_id     uuid not null references mail.org(id),
  cidr       text not null,               -- netip CIDR, v4 or v6
  label      text,
  created_at timestamptz not null default now()
);
alter table mail.org add column if not exists ip_restrictions_enabled boolean not null default false;

-- ===== SSO configuration =====
create table if not exists mail.sso_config (
  id                  uuid primary key,
  org_id              uuid not null unique references mail.org(id),
  protocol            text not null default 'oidc',  -- oidc | saml
  issuer              text,
  metadata_url        text,
  client_id           text,
  client_secret_sealed text,
  domain              text,                          -- the e-mail domain that routes here
  enforced            boolean not null default false, -- password login disabled when true
  jit                 boolean not null default true,  -- just-in-time user provisioning
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

-- ===== DSAR queue (POPIA/GDPR subject requests) =====
create table if not exists mail.dsar_request (
  id              uuid primary key,
  org_id          uuid not null references mail.org(id),
  kind            text not null default 'access', -- access | correction | erasure
  subject_email   text not null,
  subject_user_id uuid references mail."user"(id),
  status          text not null default 'received', -- received | in_progress | completed | rejected
  notes           text,
  received_at     timestamptz not null default now(),
  due_at          timestamptz not null default now() + interval '30 days',
  completed_at    timestamptz,
  handled_by      uuid references mail."user"(id)
);
create index if not exists dsar_org_idx on mail.dsar_request (org_id, status, received_at desc);
