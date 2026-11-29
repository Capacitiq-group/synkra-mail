package migrator

// migrator_worker_test.go — fix-list item 8: the real worker path against a
// minimal but genuine IMAP server (LOGIN/LIST/SELECT/FETCH over real
// sockets): inventory stamps items, ProcessJob delivers straight into the
// target mailbox (no address routing), the destination-folder move works,
// the autoresponder stays silent on migrated mail, and a crashed worker's
// job is reclaimable through the heartbeat lease.

import (
	"bufio"
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"net"
	"os"
	"strings"
	"testing"

	"github.com/emersion/go-imap/v2/imapclient"
	"github.com/google/uuid"

	"synkra.email/mail/internal/config"
	"synkra.email/mail/internal/db"
	"synkra.email/mail/internal/fsblob"
	"synkra.email/mail/internal/krypto"
	"synkra.email/mail/internal/store"
)

func workerKMSKey() []byte {
	key := make([]byte, 32)
	for i := range key {
		key[i] = byte(0x40 + i)
	}
	return key
}

func workerPool(t *testing.T) *store.Store {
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
	return store.New(pool)
}

func seedWorkerJob(t *testing.T, st *store.Store, kmsKey []byte) (*store.MigrationJob, uuid.UUID) {
	t.Helper()
	ctx := context.Background()
	orgID, userID := uuid.New(), uuid.New()
	mbID, domID, addrID := uuid.New(), uuid.New(), uuid.New()
	dom := "mig-" + uuid.NewString()[:8] + ".example"
	ex := st.Pool.Exec
	must := func(sql string, args ...any) {
		if _, err := ex(ctx, sql, args...); err != nil {
			t.Fatalf("seed %s: %v", sql[:40], err)
		}
	}
	must(`insert into mail.org (id, name, status, plan_id) values ($1,'mig-org','approved',(select id from mail.plan limit 1))`, orgID)
	must(`insert into mail."user" (id, org_id, email, display_name, role) values ($1,$2,$3,'Mig Owner','owner')`, userID, orgID, "mig-owner-"+uuid.NewString()[:8]+"@example")
	must(`insert into mail.mailbox (id, org_id, owner_user_id, kind, name) values ($1,$2,$3,'user','migrated@`+dom+`')`, mbID, orgID, userID)
	must(`insert into mail.domain (id, org_id, name, is_platform, status, ownership_token, dkim_selector, dkim_private_pem, dkim_public_txt)
		values ($1,$2,$3,false,'verified','tok','sel','pem','txt')`, domID, orgID, dom)
	must(`insert into mail.address (id, org_id, domain_id, mailbox_id, local, kind, is_primary)
		values ($1,$2,$3,$4,'migrated','user',true)`, addrID, orgID, domID, mbID)
	for _, f := range []struct{ name, special string }{{"INBOX", "inbox"}, {"Sent", "sent"}, {"Trash", "trash"}} {
		must(`insert into mail.folder (id, mailbox_id, name, special_use) values ($1,$2,$3,$4)`, uuid.New(), mbID, f.name, f.special)
	}
	// An enabled autoresponder: migrated mail must NOT trigger it.
	must(`insert into mail.autoresponder (id, mailbox_id, enabled, subject, body, starts_at, ends_at)
		values ($2,$1,true,'away','I am away', now() - interval '1 day', now() + interval '1 day')
		on conflict (mailbox_id) do nothing`, mbID, uuid.New())
	job := &store.MigrationJob{
		ID: uuid.New(), OrgID: orgID, MailboxID: mbID, CreatedBy: userID,
		Source: json.RawMessage(mustJSON(map[string]any{
			"host": "203.0.113.10", "port": 993, "security": "tls",
			"username": "jane@old.example", "password_sealed": sealedFor(t, kmsKey, "source-secret"),
		})),
		FolderMap: map[string]string{"INBOX": "Imported"},
	}
	if _, err := st.Pool.Exec(ctx, `insert into mail.migration_job (id, org_id, mailbox_id, created_by, source, state, folder_map)
		values ($1,$2,$3,$4,$5,'queued',$6)`, job.ID, job.OrgID, job.MailboxID, job.CreatedBy, job.Source, job.FolderMap); err != nil {
		t.Fatalf("job insert: %v", err)
	}
	t.Cleanup(func() {
		c := context.Background()
		st.Pool.Exec(c, `delete from mail.migration_item where job_id=$1`, job.ID)
		st.Pool.Exec(c, `delete from mail.migration_job where id=$1`, job.ID)
		st.Pool.Exec(c, `delete from mail.mailbox_item where folder_id in (select id from mail.folder where mailbox_id=$1)`, mbID)
		st.Pool.Exec(c, `delete from mail.folder where mailbox_id=$1`, mbID)
		st.Pool.Exec(c, `delete from mail.address where id=$1`, addrID)
		st.Pool.Exec(c, `delete from mail.domain where id=$1`, domID)
		st.Pool.Exec(c, `delete from mail.mailbox where id=$1`, mbID)
		st.Pool.Exec(c, `delete from mail.autoresponder where mailbox_id=$1`, mbID)
		st.Pool.Exec(c, `delete from mail.autoresponder_log where mailbox_id=$1`, mbID)
		st.Pool.Exec(c, `delete from mail."user" where id=$1`, userID)
		st.Pool.Exec(c, `delete from mail.org where id=$1`, orgID)
	})
	return job, mbID
}

func sealedFor(t *testing.T, key []byte, plain string) string {
	t.Helper()
	s, err := krypto.SealedString(key, plain)
	if err != nil {
		t.Fatalf("seal: %v", err)
	}
	return s
}

func mustJSON(m map[string]any) []byte {
	b, _ := json.Marshal(m)
	return b
}

// ---- minimal IMAP server: LOGIN, LIST, SELECT, UID FETCH (envelope/size/body) ----

const fakeMessage = "From: Jane <jane@old.example>\r\n" +
	"To: owner@test.example\r\n" +
	"Subject: Historical mail\r\n" +
	"Message-ID: <uid-1@old.example>\r\n" +
	"Date: 29 Nov 2026 10:00:00 +0000\r\n" +
	"\r\nHello from the old host.\r\n"

const fakeEnvelope = `("Historical mail" "29 Nov 2026 10:00:00 +0000" ((NIL NIL "jane" "old.example")) NIL NIL ((NIL NIL "jane" "old.example")) NIL NIL NIL "<uid-1@old.example>")`

func startFakeIMAP(t *testing.T) string {
	t.Helper()
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { ln.Close() })
	go func() {
		for {
			c, err := ln.Accept()
			if err != nil {
				return
			}
			go serveFake(c)
		}
	}()
	return ln.Addr().String()
}

func serveFake(c net.Conn) {
	defer c.Close()
	w := bufio.NewWriter(c)
	r := bufio.NewScanner(c)
	r.Buffer(make([]byte, 1024*1024), 1024*1024)
	write := func(s string) { w.WriteString(s + "\r\n"); w.Flush() }
	write(`* OK fake ready`)
	for r.Scan() {
		line := r.Text()
		parts := strings.SplitN(line, " ", 3)
		if len(parts) < 2 {
			continue
		}
		tag, cmd := parts[0], strings.ToUpper(parts[1])
		rest := ""
		if len(parts) == 3 {
			rest = parts[2]
		}
		switch {
		case cmd == "CAPABILITY":
			write(`* CAPABILITY IMAP4rev1`)
			write(tag + " OK done")
		case cmd == "LOGIN" || cmd == "ID" || cmd == "NAMESPACE" || cmd == "CLOSE" || cmd == "UNSELECT":
			write(tag + " OK done")
		case cmd == "LIST":
			write(`* LIST (\HasNoChildren) "/" INBOX`)
			write(tag + " OK done")
		case cmd == "SELECT" || cmd == "EXAMINE":
			write(`* 1 EXISTS`)
			write(`* OK [UIDVALIDITY 1] UIDs valid`)
			write(tag + " OK [READ-WRITE] done")
		case cmd == "UID" && strings.Contains(strings.ToUpper(rest), "FETCH"):
			// Both inventory (UID ENVELOPE RFC822.SIZE) and delivery
			// (UID BODY.PEEK[]) fetches: answer with everything once.
			write(fmt.Sprintf(`* 1 FETCH (UID 1 RFC822.SIZE %d ENVELOPE %s)`, len(fakeMessage), fakeEnvelope))
			write(tag + " OK done")
		case cmd == "FETCH":
			write(fmt.Sprintf(`* 1 FETCH (UID 1 RFC822.SIZE %d ENVELOPE %s)`, len(fakeMessage), fakeEnvelope))
			write(tag + " OK done")
		case cmd == "LOGOUT":
			write(`* BYE`)
			write(tag + " OK done")
		default:
			write(tag + " OK done")
		}
	}
}

// startFakeBodyServer: the fake that serves both the inventory fetch
// (UID ENVELOPE RFC822.SIZE) and the body fetch (UID BODY.PEEK[] literal).
func startFakeBodyServer(t *testing.T) string {
	t.Helper()
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { ln.Close() })
	go func() {
		for {
			c, err := ln.Accept()
			if err != nil {
				return
			}
			go serveFakeBody(c)
		}
	}()
	return ln.Addr().String()
}

func serveFakeBody(c net.Conn) {
	defer c.Close()
	w := bufio.NewWriter(c)
	r := bufio.NewScanner(c)
	r.Buffer(make([]byte, 1024*1024), 1024*1024)
	write := func(s string) { fmt.Fprintf(os.Stderr, "S> %s\n", s); w.WriteString(s + "\r\n"); w.Flush() }
	write(`* OK fake ready`)
	for r.Scan() {
		line := r.Text()
		fmt.Fprintf(os.Stderr, "C> %s\n", line)
		up := strings.ToUpper(line)
		parts := strings.SplitN(line, " ", 3)
		if len(parts) < 2 {
			continue
		}
		tag, cmd := parts[0], strings.ToUpper(parts[1])
		rest := ""
		if len(parts) == 3 {
			rest = parts[2]
		}
		switch {
		case cmd == "UID" && strings.Contains(up, "BODY"):
			write(fmt.Sprintf("* 1 FETCH (UID 1 BODY[] {%d}", len(fakeMessage)))
			write(fakeMessage) // literal payload (no trailing CRLF of its own)
			write(")")         // end of the fetch response
			write(tag + " OK done")
		case cmd == "UID" && strings.Contains(up, "FETCH"):
			write(fmt.Sprintf(`* 1 FETCH (UID 1 RFC822.SIZE %d ENVELOPE %s)`, len(fakeMessage), fakeEnvelope))
			write(tag + " OK done")
		default:
			serveFakeLine(tag, cmd, up+" "+rest, write)
		}
	}
}

func serveFakeLine(tag, cmd, up string, write func(string)) {
	switch {
	case cmd == "CAPABILITY":
		write(`* CAPABILITY IMAP4rev1`)
		write(tag + " OK done")
	case cmd == "LIST":
		write(`* LIST (\HasNoChildren) "/" INBOX`)
		write(tag + " OK done")
	case cmd == "SELECT" || cmd == "EXAMINE":
		write(`* 1 EXISTS`)
		write(`* OK [UIDVALIDITY 1] UIDs valid`)
		write(tag + " OK [READ-WRITE] done")
	case cmd == "FETCH" || (cmd == "UID" && strings.Contains(up, "FETCH")):
		write(fmt.Sprintf(`* 1 FETCH (UID 1 RFC822.SIZE %d ENVELOPE %s)`, len(fakeMessage), fakeEnvelope))
		write(tag + " OK done")
	case cmd == "LOGOUT":
		write(`* BYE`)
		write(tag + " OK done")
	default:
		write(tag + " OK done")
	}
}

func TestMigrationWorkerDeliversDirectly(t *testing.T) {
	st := workerPool(t)
	kmsKey := workerKMSKey()
	job, mbID := seedWorkerJob(t, st, kmsKey)

	cfg := &config.Config{
		Env: "dev", PlatformDomain: "test.example",
		KMSKey:  base64.StdEncoding.EncodeToString(kmsKey),
		BlobDir: t.TempDir(),
	}
	blobs, berr := fsblob.New(cfg.BlobDir)
	if berr != nil {
		t.Fatalf("blobs: %v", berr)
	}
	deps := &Deps{Store: st, Blobs: blobs, Cfg: cfg}

	// A fake source reachable over real sockets. dialHook bypasses the
	// egress filter (which rightly refuses loopback — item 7).
	fakeAddr := startFakeBodyServer(t)
	prev := dialHook
	dialHook = func(ctx context.Context, s *SourceConfig) (*imapclient.Client, error) {
		c, err := imapclient.DialInsecure(fakeAddr, &imapclient.Options{})
		if err != nil {
			return nil, err
		}
		return c, nil
	}
	t.Cleanup(func() { dialHook = prev })

	// Inventory stamps the items.
	src, err := UnsealSource(job.Source, kmsKey)
	if err != nil {
		t.Fatalf("unseal: %v", err)
	}
	if err := deps.InventoryJob(context.Background(), job, src); err != nil {
		t.Fatalf("inventory: %v", err)
	}
	var total int
	if err := st.Pool.QueryRow(context.Background(),
		`select count(*) from mail.migration_item where job_id=$1`, job.ID).Scan(&total); err != nil {
		t.Fatal(err)
	}
	if total != 1 {
		t.Fatalf("inventory items = %d, want 1", total)
	}

	// ProcessJob copies + delivers + moves.
	// First cycle = inventory (ProcessJob returns false; the real worker
	// re-reads the job each tick — the test mirrors that).
	if finished, err := deps.ProcessJob(context.Background(), job); err != nil || finished {
		t.Fatalf("first cycle: finished=%v err=%v", finished, err)
	}
	fresh, err := store.GetMigrationJob(context.Background(), st.Pool, job.ID)
	if err != nil {
		t.Fatalf("reload job: %v", err)
	}
	finished, err := deps.ProcessJob(context.Background(), fresh)
	if err != nil {
		t.Fatalf("process: %v", err)
	}
	if !finished {
		t.Fatalf("one item — the second cycle must finish the job")
	}

	// The message landed in the target mailbox…
	var count int
	if err := st.Pool.QueryRow(context.Background(),
		`select count(*) from mail.mailbox_item where folder_id in (select id from mail.folder where mailbox_id=$1)`, mbID).Scan(&count); err != nil {
		t.Fatal(err)
	}
	if count != 1 {
		t.Fatalf("mailbox_item count = %d, want 1", count)
	}
	// …in the mapped destination folder ("Imported", created on demand)…
	var folderName string
	if err := st.Pool.QueryRow(context.Background(),
		`select f.name from mail.mailbox_item mi join mail.folder f on f.id=mi.folder_id
		 where f.mailbox_id=$1 limit 1`, mbID).Scan(&folderName); err != nil {
		t.Fatalf("folder join: %v", err)
	}
	if folderName != "Imported" {
		t.Fatalf("migrated mail landed in %q, want Imported", folderName)
	}
	// …the autoresponder stayed silent on historical mail…
	var replies int
	if err := st.Pool.QueryRow(context.Background(),
		`select count(*) from mail.autoresponder_log where mailbox_id=$1`, mbID).Scan(&replies); err != nil {
		t.Fatal(err)
	}
	if replies != 0 {
		t.Fatalf("migration triggered %d auto-replies — backscatter to the past", replies)
	}
	// …and the job completed.
	var state string
	if err := st.Pool.QueryRow(context.Background(),
		`select state from mail.migration_job where id=$1`, job.ID).Scan(&state); err != nil {
		t.Fatal(err)
	}
	if state != "completed" {
		t.Fatalf("job state = %s", state)
	}
}

// The heartbeat lease: a job whose worker crashed (stale heartbeat) is
// reclaimable; a freshly-heartbeated one is not.
func TestMigrationJobLease(t *testing.T) {
	st := workerPool(t)
	ctx := context.Background()
	orgID, userID, mbID := uuid.New(), uuid.New(), uuid.New()
	if _, err := st.Pool.Exec(ctx, `insert into mail.org (id, name, status, plan_id) values ($1,'lease-org','approved',(select id from mail.plan limit 1))`, orgID); err != nil {
		t.Fatal(err)
	}
	if _, err := st.Pool.Exec(ctx, `insert into mail."user" (id, org_id, email, display_name, role) values ($1,$2,'lease@example','L','owner')`, userID, orgID); err != nil {
		t.Fatal(err)
	}
	if _, err := st.Pool.Exec(ctx, `insert into mail.mailbox (id, org_id, owner_user_id, kind, name) values ($1,$2,$3,'user','lease@example')`, mbID, orgID, userID); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		c := context.Background()
		st.Pool.Exec(c, `delete from mail.migration_job where org_id=$1`, orgID)
		st.Pool.Exec(c, `delete from mail.mailbox where id=$1`, mbID)
		st.Pool.Exec(c, `delete from mail."user" where id=$1`, userID)
		st.Pool.Exec(c, `delete from mail.org where id=$1`, orgID)
	})
	jobID := uuid.New()
	if _, err := st.Pool.Exec(ctx, `insert into mail.migration_job (id, org_id, mailbox_id, created_by, source, state, heartbeat_at)
		values ($1,$2,$3,$4,'{}','running', now() - interval '2 minutes')`, jobID, orgID, mbID, userID); err != nil {
		t.Fatal(err)
	}
	if err := st.WithTx(ctx, func(tx store.Tx) error {
		j, cerr := store.ClaimNextMigrationJob(ctx, tx)
		if cerr != nil {
			return cerr
		}
		if j == nil || j.ID != jobID {
			t.Fatalf("stale job not reclaimed: %v", j)
		}
		return nil
	}); err != nil {
		t.Fatalf("claim stale: %v", err)
	}
	// A fresh heartbeat blocks the claim.
	if _, err := st.Pool.Exec(ctx, `update mail.migration_job set heartbeat_at=now() where id=$1`, jobID); err != nil {
		t.Fatal(err)
	}
	if err := st.WithTx(ctx, func(tx store.Tx) error {
		j, cerr := store.ClaimNextMigrationJob(ctx, tx)
		if cerr != nil {
			return cerr
		}
		if j != nil {
			t.Fatalf("fresh job must NOT be reclaimed, got %v", j.ID)
		}
		return nil
	}); err != nil {
		t.Fatalf("claim fresh: %v", err)
	}
}
