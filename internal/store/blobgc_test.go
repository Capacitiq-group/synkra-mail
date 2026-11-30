package store

import (
	"context"
	"errors"
	"os"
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
