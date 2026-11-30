-- Fix-list item 22: multi-recipient DATA retry duplicates mail. Every mailbox
-- gets its own copy, so a retry after a partial failure re-delivers to the
-- mailboxes that already accepted the message. Key inbound storage by
-- (mailbox_id, message_id): a re-DELIVER of the same RFC Message-ID into the
-- same mailbox becomes a no-op instead of a second copy.

-- Backfill: drop inbound duplicates first so the unique index can build on
-- existing dev/prod data (keep the oldest copy, remove its mailbox_items).
with dup as (
    select a.id
    from mail.message a
    join mail.message b
      on a.mailbox_id = b.mailbox_id
     and a.message_id = b.message_id
     and a.direction  = b.direction
     and a.direction  = 'inbound'
     and a.message_id <> ''
     and a.internal_date > b.internal_date
)
delete from mail.mailbox_item where message_id in (select id from dup);
with dup as (
    select a.id
    from mail.message a
    join mail.message b
      on a.mailbox_id = b.mailbox_id
     and a.message_id = b.message_id
     and a.direction  = b.direction
     and a.direction  = 'inbound'
     and a.message_id <> ''
     and a.internal_date > b.internal_date
)
delete from mail.message where id in (select id from dup);

create unique index if not exists message_inbound_msgid_uq
    on mail.message (mailbox_id, message_id)
    where direction = 'inbound' and message_id <> '';
