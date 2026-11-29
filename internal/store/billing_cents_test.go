package store

// billing_cents_test.go — fix-list item 11: invoice numbers cannot collide.
// The old count(*)+1 reused numbers whenever an invoice was deleted
// (SM-2026-0002 deleted out of three → count=2 → "next" = 0003, which
// already exists).

import (
	"context"
	"os"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"

	"synkra.email/mail/internal/db"
)

func TestNextInvoiceNumberNeverCollides(t *testing.T) {
	url := os.Getenv("SYNKRA_MAIL_TEST_URL")
	if url == "" {
		t.Skip("SYNKRA_MAIL_TEST_URL not set")
	}
	ctx := context.Background()
	pool, err := db.Connect(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err := db.Migrate(ctx, pool, "../../migrations"); err != nil {
		t.Fatal(err)
	}
	orgID := uuid.New()
	if _, err := pool.Exec(ctx, `insert into mail.org (id, name, status, plan_id) values ($1,'inv-org','approved',(select id from mail.plan limit 1))`, orgID); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		c := context.Background()
		pool.Exec(c, `delete from mail.invoice where org_id=$1`, orgID)
		pool.Exec(c, `delete from mail.org where id=$1`, orgID)
	})
	year := time.Now().UTC().Year()
	ins := func(n string) {
		if _, err := pool.Exec(ctx, `insert into mail.invoice (id, org_id, number, status, currency, subtotal_zar, vat_zar, total_zar, due_at)
			values ($1,$2,$3,'open','ZAR',100,15,115, now() + interval '30 days')`, uuid.New(), orgID, n); err != nil {
			t.Fatalf("insert %s: %v", n, err)
		}
	}
	ins("SM-" + itoa(year) + "-0001")
	ins("SM-" + itoa(year) + "-0002")
	ins("SM-" + itoa(year) + "-0003")
	// Delete the middle invoice — count(*)+1 would then mint 0003 again.
	if _, err := pool.Exec(ctx, `delete from mail.invoice where org_id=$1 and number=$2`, orgID, "SM-"+itoa(year)+"-0002"); err != nil {
		t.Fatal(err)
	}
	next, err := WithTxNumber(ctx, pool)
	if err != nil {
		t.Fatal(err)
	}
	want := "SM-" + itoa(year) + "-0004"
	if next != want {
		t.Fatalf("next invoice number = %s, want %s (count(*)+1 would collide)", next, want)
	}
}

func itoa(n int) string { return pad(n) }

func pad(n int) string {
	s := ""
	if n == 0 {
		return "0000"
	}
	for n > 0 {
		s = string(rune('0'+n%10)) + s
		n /= 10
	}
	for len(s) < 4 {
		s = "0" + s
	}
	return s
}

func WithTxNumber(ctx context.Context, pool *pgxpool.Pool) (string, error) {
	tx, err := pool.Begin(ctx)
	if err != nil {
		return "", err
	}
	defer tx.Rollback(ctx)
	n, err := NextInvoiceNumber(ctx, tx)
	if err != nil {
		return "", err
	}
	return n, tx.Commit(ctx)
}
