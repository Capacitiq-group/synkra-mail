-- Fix-list item 25: blob GC race. The janitor listed zero-ref blobs, then
-- deleted files one by one; a concurrent ingest that re-references the same
-- content-addressed blob in between got a file that was about to vanish.
-- purge_claimed_at is the GC tombstone: the claim transaction re-checks the
-- refcount under a row lock, and AddBlobRef refuses to resurrect a claimed
-- blob until the janitor unclaims (file delete failed) or finishes (row gone).
alter table mail.blob add column if not exists purge_claimed_at timestamptz;
