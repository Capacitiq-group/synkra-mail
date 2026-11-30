package store

import (
	"context"
	"errors"
	"os"
	"strings"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"

	"synkra.email/mail/internal/db"
)

// Fix-list item 25: the GC's delete must re-check the refcount inside the
// claim transaction, and referenced content must refuse re-referencing while
// the purge tombstone stands.
func TestBlobPurgeClaimSemantics(t *testing.T) {
	ctx := context.Background()
	if url := os.Getenv("SYNKRA_MAIL_TEST_URL"); url == "" {
		t.Skip("SYNKRA_MAIL_TEST_URL not set")
	}
	pool, err := pgxpool.New(ctx, os.Getenv("SYNKRA_MAIL_TEST_URL"))
	if err != nil {
		t.Fatalf("pool: %v", err)
	}
	defer pool.Close()
	if err := db.Migrate(ctx, pool, "../../migrations"); err != nil {
		t.Fatalf("migrate: %v", err)
	}

	sha := "gcclaim-" + uuid.NewString()
	defer func() {
		_, _ = pool.Exec(ctx, `delete from mail.blob where sha256=$1`, sha)
	}()

	// Eligible purge candidate: zero refs, grace elapsed.
	if _, err := pool.Exec(ctx, `insert into mail.blob (sha256, size_bytes, refcount, purge_after)
                values ($1, 3, 0, now() - interval '8 days')`, sha); err != nil {
		t.Fatalf("seed: %v", err)
	}

	var claimed bool
	_ = claimed

	// Claim inside a tx (the janitor path).
	tx, err := pool.Begin(ctx)
	if err != nil {
		t.Fatalf("begin: %v", err)
	}
	ok, err := ClaimPurgeableBlob(ctx, tx, sha)
	if err != nil || !ok {
		t.Fatalf("claim: ok=%v err=%v", ok, err)
	}

	// AddBlobRef must refuse: the file is going away.
	if err := AddBlobRef(ctx, tx, sha); !errors.Is(err, ErrBlobPurging) {
		t.Fatalf("AddBlobRef on claimed blob = %v, want ErrBlobPurging", err)
	}
	if err := tx.Rollback(ctx); err != nil {
		t.Fatalf("rollback: %v", err)
	}

	// Unclaim restores normal references.
	utx, err := pool.Begin(ctx)
	if err != nil {
		t.Fatalf("begin2: %v", err)
	}
	if err := UnclaimPurgeableBlob(ctx, utx, sha); err != nil {
		t.Fatalf("unclaim: %v", err)
	}
	if err := AddBlobRef(ctx, utx, sha); err != nil {
		t.Fatalf("AddBlobRef after unclaim: %v", err)
	}
	// Not purgeable anymore (refcount=1).
	ok, err = ClaimPurgeableBlob(ctx, utx, sha)
	if err != nil || ok {
		t.Fatalf("claim on referenced blob: ok=%v err=%v", ok, err)
	}
	// Release, restore the elapsed grace, claim again, delete.
	if err := ReleaseBlobRef(ctx, utx, sha); err != nil {
		t.Fatalf("release: %v", err)
	}
	if err := utx.Commit(ctx); err != nil {
		t.Fatalf("commit: %v", err)
	}
	if _, err := pool.Exec(ctx, `update mail.blob set purge_after = now() - interval '1 hour' where sha256=$1`, sha); err != nil {
		t.Fatalf("re-grace: %v", err)
	}
	dtx, err := pool.Begin(ctx)
	if err != nil {
		t.Fatalf("begin3: %v", err)
	}
	if ok, _ := ClaimPurgeableBlob(ctx, dtx, sha); !ok {
		t.Fatalf("claim after release: not claimed")
	}
	if err := DeleteClaimedBlob(ctx, dtx, sha); err != nil {
		t.Fatalf("delete claimed: %v", err)
	}
	if err := dtx.Commit(ctx); err != nil {
		t.Fatalf("commit2: %v", err)
	}
	var n int
	if err := pool.QueryRow(ctx, `select count(*) from mail.blob where sha256=$1`, sha).Scan(&n); err != nil || n != 0 {
		t.Fatalf("row after claimed delete: n=%d err=%v", n, err)
	}
}

// Fix-list item 33: composite-key constraints make cross-tenant rows
// impossible at the DB level, not only in handlers.
func TestTenancyCompositeConstraints(t *testing.T) {
	ctx := context.Background()
	if url := os.Getenv("SYNKRA_MAIL_TEST_URL"); url == "" {
		t.Skip("SYNKRA_MAIL_TEST_URL not set")
	}
	pool, err := pgxpool.New(ctx, os.Getenv("SYNKRA_MAIL_TEST_URL"))
	if err != nil {
		t.Fatalf("pool: %v", err)
	}
	defer pool.Close()
	if err := db.Migrate(ctx, pool, "../../migrations"); err != nil {
		t.Fatalf("migrate: %v", err)
	}

	orgA, orgB := uuid.New(), uuid.New()
	mbA := uuid.New()
	plan := uuid.New()
	if _, err := pool.Exec(ctx, `insert into mail.plan (id, slug, name, price_cents, mailbox_limit, alias_limit, shared_mailbox_limit, storage_total_mb) values ($1,$2,'tenancy-test',0,100,100,10,1024)`, plan, "tenancy-"+uuid.NewString()[:8]); err != nil {
		t.Fatalf("plan: %v", err)
	}
	defer func() { pool.Exec(ctx, `delete from mail.plan where id=$1`, plan) }()
	// The mailbox lives in org A; org B tries to hang data off it.
	if _, err := pool.Exec(ctx, `insert into mail.org (id, name, plan_id) values ($1,'a',$3), ($2,'b',$3)`, orgA, orgB, plan); err != nil {
		t.Fatalf("orgs: %v", err)
	}
	defer func() {
		pool.Exec(ctx, `delete from mail.org where id in ($1,$2)`, orgA, orgB)
	}()
	if _, err := pool.Exec(ctx, `insert into mail.mailbox (id, org_id, name, kind) values ($1,$2,'mb','user')`, mbA, orgA); err != nil {
		t.Fatalf("mailbox: %v", err)
	}

	if _, err := pool.Exec(ctx, `insert into mail.blob (sha256, size_bytes, refcount) values ('sha-tenancy', 3, 0)`); err != nil {
		t.Fatalf("blob: %v", err)
	}
	defer func() { pool.Exec(ctx, `delete from mail.blob where sha256='sha-tenancy'`) }()

	// A message row claiming org B but pointing at org A's mailbox must be
	// rejected by the composite FK.
	_, err = pool.Exec(ctx, `insert into mail.message (id, org_id, mailbox_id, blob_sha256, direction, size_bytes, internal_date)
		values ($1,$2,$3,'sha-tenancy','inbound',3,now())`, uuid.New(), orgB, mbA)
	if err == nil || !strings.Contains(err.Error(), "message_mailbox_org_fk") {
		t.Fatalf("cross-tenant message must violate the composite FK, got %v", err)
	}

	// Same-org insert passes.
	_, err = pool.Exec(ctx, `insert into mail.message (id, org_id, mailbox_id, blob_sha256, direction, size_bytes, internal_date)
		values ($1,$2,$3,'sha-tenancy','inbound',3,now())`, uuid.New(), orgA, mbA)
	if err != nil {
		t.Fatalf("same-tenant message rejected: %v", err)
	}
}

// Fix-list v2 N15: the account lockout counts (email, ip) pairs — another
// source's failures must never lock a victim out.
func TestV2N15LockoutIsPerSourceIP(t *testing.T) {
	ctx := context.Background()
	if url := os.Getenv("SYNKRA_MAIL_TEST_URL"); url == "" {
		t.Skip("SYNKRA_MAIL_TEST_URL not set")
	}
	pool, err := pgxpool.New(ctx, os.Getenv("SYNKRA_MAIL_TEST_URL"))
	if err != nil {
		t.Fatalf("pool: %v", err)
	}
	defer pool.Close()

	victim := "victim-" + uuid.NewString()[:8] + "@test"
	for i := 0; i < 6; i++ {
		RecordLoginAttempt(ctx, pool, victim, "203.0.113.77", false)
	}
	pair, err := CountFailedLoginsForLogin(ctx, pool, victim, "203.0.113.77", "10 minutes")
	if err != nil || pair != 6 {
		t.Fatalf("attacker pair count = %d err=%v (want 6)", pair, err)
	}
	victimView, err := CountFailedLoginsForLogin(ctx, pool, victim, "198.51.100.9", "10 minutes")
	if err != nil || victimView != 0 {
		t.Fatalf("victim must see 0 failures from own IP, got %d err=%v", victimView, err)
	}
	noIP, err := CountFailedLoginsForLogin(ctx, pool, victim, "", "10 minutes")
	if err != nil || noIP != 6 {
		t.Fatalf("no-ip fallback = %d err=%v (want 6)", noIP, err)
	}
}
