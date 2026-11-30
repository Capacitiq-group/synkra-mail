-- Fix-list item 33: tenancy relied on handler checks only. Row-level security
-- is a Stage-B item; this migration adds the DB-level guarantee the fix list
-- names as the minimum: composite-key FKs that make a child row's org equal
-- its parent's org — a mismatched-org insert is impossible, even from a
-- buggy or compromised handler.

-- Parents expose (id, org_id) as a unique tuple.
alter table mail.mailbox add constraint mailbox_id_org_uq unique (id, org_id);

-- A message belongs to its mailbox's org, provable by the database.
alter table mail.message
    add constraint message_mailbox_org_fk
    foreign key (mailbox_id, org_id) references mail.mailbox (id, org_id);

-- Delivery jobs likewise (worker admission re-checks, but the row itself is
-- now structurally bound to the mailbox's org).
alter table mail.delivery_job
    add constraint delivery_job_mailbox_org_fk
    foreign key (mailbox_id, org_id) references mail.mailbox (id, org_id);
