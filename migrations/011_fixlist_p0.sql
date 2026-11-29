-- 011_fixlist_p0.sql — fix-list item 1: the 365-day domain outage.
-- Domains flagged for ownership re-verification must keep receiving mail
-- during the grace window, and the 60-day stale-disable must count from the
-- moment re-verification started (reverify_started_at), not from the
-- original verification (which for a year-old domain is always already
-- more than 60 days ago).

alter table mail.domain add column if not exists reverify_started_at timestamptz;

-- Backfill: domains already sitting in 'reverify' count their grace from
-- when they were flagged (updated_at), so they are not disabled instantly.
update mail.domain set reverify_started_at = updated_at
  where status = 'reverify' and reverify_started_at is null;
