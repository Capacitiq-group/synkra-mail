package store

// domainlifecycle_test.go — fix-list P0 item 1: domains must not go offline
// about a year after verification. Simulates the timeline with injected
// "now" values: flag → mail keeps flowing during the grace window → DNS
// re-confirmation restores the domain → stale reverify is disabled by
// reverify_started_at (not verified_at).

import (
	"context"
	"errors"
	"os"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"

	"synkra.email/mail/internal/db"
	"synkra.email/mail/internal/model"
)

func lifecyclePool(t *testing.T) *pgxpool.Pool {
	t.Helper()
	url := os.Getenv("SYNKRA_MAIL_TEST_URL")
	if url == "" {
		t.Skip("SYNKRA_MAIL_TEST_URL not set")
	}
	ctx := context.Background()
	pool, err := db.Connect(ctx, url)
	if err != nil {
		t.Fatalf("connect: %v", err)
	}
	if err := db.Migrate(ctx, pool, "../../migrations"); err != nil {
		t.Fatalf("migrate: %v", err)
	}
	t.Cleanup(func() { pool.Close() })
	return pool
}

func seedLifecycleDomain(t *testing.T, pool *pgxpool.Pool) (uuid.UUID, string) {
	t.Helper()
	ctx := context.Background()
	orgID := uuid.New()
	domID := uuid.New()
	name := "lifecycle-" + uuid.NewString()[:8] + ".example"
	mbID := uuid.New()
	_, err := pool.Exec(ctx, `insert into mail.org (id, name, status, plan_id) values ($1, 'lc-org', 'approved', (select id from mail.plan limit 1))`, orgID)
	if err != nil {
		t.Fatalf("org: %v", err)
	}
	t.Cleanup(func() {
		pool.Exec(context.Background(), `delete from mail.address where org_id=$1`, orgID)
		pool.Exec(context.Background(), `delete from mail.mailbox where org_id=$1`, orgID)
		pool.Exec(context.Background(), `delete from mail.rate_event where org_id=$1`, orgID)
		pool.Exec(context.Background(), `delete from mail.domain where id=$1`, domID)
		pool.Exec(context.Background(), `delete from mail.org where id=$1`, orgID)
	})
	// A domain verified 365 days ago whose re-verification came due yesterday.
	_, err = pool.Exec(ctx, `insert into mail.domain (id, org_id, name, is_platform, status, ownership_token,
		dkim_selector, dkim_private_pem, dkim_public_txt, verified_at, reverify_due_at)
		values ($1,$2,$3,false,'verified','tok-lc','sel','pem','txt', now() - interval '365 days', now() - interval '1 day')`,
		domID, orgID, name)
	if err != nil {
		t.Fatalf("domain: %v", err)
	}
	_, err = pool.Exec(ctx, `insert into mail.mailbox (id, org_id, kind, name) values ($1,$2,'user',$3)`, mbID, orgID, "lc")
	if err != nil {
		t.Fatalf("mailbox: %v", err)
	}
	_, err = pool.Exec(ctx, `insert into mail.address (id, org_id, domain_id, mailbox_id, local, kind, is_primary)
		values ($1,$2,$3,$4,'lc','user',true)`, uuid.New(), orgID, domID, mbID)
	if err != nil {
		t.Fatalf("address: %v", err)
	}
	return domID, name
}

func TestDomainLifecycleKeepsMailFlowing(t *testing.T) {
	pool := lifecyclePool(t)
	ctx := context.Background()
	domID, name := seedLifecycleDomain(t, pool)
	now := time.Now()

	// 1. The janitor flags the domain for re-verification after ~365 days.
	names, err := FlagDomainsForReverify(ctx, pool, now)
	if err != nil {
		t.Fatalf("flag: %v", err)
	}
	found := false
	for _, n := range names {
		if n == name {
			found = true
		}
	}
	if !found {
		t.Fatalf("domain not flagged; flagged=%v", names)
	}
	var startedAt *time.Time
	if err := pool.QueryRow(ctx, `select reverify_started_at from mail.domain where id=$1`, domID).Scan(&startedAt); err != nil {
		t.Fatalf("reverify_started_at missing (migration 011 applied?): %v", err)
	}
	if startedAt == nil {
		t.Fatalf("reverify_started_at not set on flag")
	}

	// 2. Mail must KEEP FLOWING during the grace window: the inbound route
	// accepts a 'reverify' domain. (Before the fix this was a 550.)
	addr, dom, err := RouteAddress(ctx, pool, name, "lc")
	if err != nil {
		t.Fatalf("RouteAddress during reverify grace: %v", err)
	}
	if addr == nil || dom.Status != "reverify" {
		t.Fatalf("unexpected route result: %v %v", addr, dom)
	}

	// 3. Automatic DNS ownership re-check: the token is still published, so
	// the domain returns to 'verified' without human action.
	restored, err := ReverifyDomains(ctx, pool, now, func(ctx context.Context, domain string) ([]string, error) {
		if domain != name {
			t.Fatalf("lookup called with %q", domain)
		}
		return []string{"unrelated", "tok-lc"}, nil
	})
	if err != nil {
		t.Fatalf("reverify: %v", err)
	}
	if len(restored) != 1 || restored[0] != name {
		t.Fatalf("restored=%v", restored)
	}
	var status string
	if err := pool.QueryRow(ctx, `select status from mail.domain where id=$1`, domID).Scan(&status); err != nil {
		t.Fatal(err)
	}
	if status != "verified" {
		t.Fatalf("status after re-confirmation: %s", status)
	}

	// 4. A domain that does NOT keep its token is disabled after the 60-day
	// grace counted from reverify_started_at — even though verified_at is a
	// year old (the old query disabled it instantly).
	if _, err := pool.Exec(ctx, `update mail.domain set status='reverify', reverify_started_at=$2 where id=$1`, domID, now.Add(-61*24*time.Hour)); err != nil {
		t.Fatal(err)
	}
	// The re-check with a missing token must not restore it.
	restored, err = ReverifyDomains(ctx, pool, now, func(ctx context.Context, domain string) ([]string, error) {
		return nil, errors.New("nxdomain")
	})
	if err != nil {
		t.Fatalf("reverify lookup error must not abort: %v", err)
	}
	if len(restored) != 0 {
		t.Fatalf("lookup failure must not confirm: %v", restored)
	}
	disabled, err := DisableStaleReverifyDomains(ctx, pool, now.Add(-60*24*time.Hour))
	if err != nil {
		t.Fatalf("disable: %v", err)
	}
	if len(disabled) != 1 || disabled[0] != name {
		t.Fatalf("disabled=%v", disabled)
	}
	if err := pool.QueryRow(ctx, `select status from mail.domain where id=$1`, domID).Scan(&status); err != nil {
		t.Fatal(err)
	}
	if status != "disabled" {
		t.Fatalf("status after grace expiry: %s", status)
	}
	// Disabled domains route nothing again.
	if _, _, err := RouteAddress(ctx, pool, name, "lc"); !errors.Is(err, ErrNotFound) {
		t.Fatalf("disabled domain must not route: %v", err)
	}
}

func TestDomainRateEventFires(t *testing.T) {
	pool := lifecyclePool(t)
	ctx := context.Background()
	orgID := uuid.New()
	name := "event-" + uuid.NewString()[:8] + ".example"
	if _, err := pool.Exec(ctx, `insert into mail.org (id, name, status, plan_id) values ($1,'ev-org','approved',(select id from mail.plan limit 1))`, orgID); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		pool.Exec(context.Background(), `delete from mail.rate_event where org_id=$1`, orgID)
		pool.Exec(context.Background(), `delete from mail.domain where name=$1`, name)
		pool.Exec(context.Background(), `delete from mail.org where id=$1`, orgID)
	})
	if _, err := pool.Exec(ctx, `insert into mail.domain (id, org_id, name, is_platform, status, ownership_token, dkim_selector, dkim_private_pem, dkim_public_txt)
		values ($1,$2,$3,false,'verified','tok','s','p','t')`, uuid.New(), orgID, name); err != nil {
		t.Fatal(err)
	}
	// The fixed alert: one uuid param, the domain name its own param.
	if err := InsertDomainRateEvent(ctx, pool, uuid.New(), name, "domain_reverify_due", "ownership re-verification due"); err != nil {
		t.Fatalf("rate event: %v", err)
	}
	var org uuid.UUID
	var kind string
	if err := pool.QueryRow(ctx, `select org_id, kind from mail.rate_event where org_id=$1 limit 1`, orgID).Scan(&org, &kind); err != nil {
		t.Fatalf("rate event row not found (alert never fired): %v", err)
	}
	if org != orgID || kind != "domain_reverify_due" {
		t.Fatalf("unexpected row: %v %s", org, kind)
	}
	// Idempotent: a second call for the same event must not duplicate.
	if err := InsertDomainRateEvent(ctx, pool, uuid.New(), name, "domain_reverify_due", "again"); err != nil {
		t.Fatalf("second: %v", err)
	}
	var n int
	if err := pool.QueryRow(ctx, `select count(*) from mail.rate_event where org_id=$1`, orgID).Scan(&n); err != nil {
		t.Fatal(err)
	}
	if n != 1 {
		t.Fatalf("rate events duplicated: %d", n)
	}
}

var _ = model.Address{} // keep model import stable if assertions change
