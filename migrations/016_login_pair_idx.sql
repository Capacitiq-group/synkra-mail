-- Fix-list v2 N15: the account lockout now counts (email, ip) pairs.
create index if not exists login_attempt_email_ip_idx
    on mail.login_attempt (email, ip, created_at) where ok = false;
