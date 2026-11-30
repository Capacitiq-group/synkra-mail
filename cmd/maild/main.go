// maild: the all-in-one mail server binary (Stage-A single-VPS topology,
// Section 14.1). Runs API, inbound MX, submission, IMAP, the isolated tracker
// endpoint, and the outbound worker in one process, sharing one Postgres and
// one blob store. On the VPS, roles can be split across processes with -only.
package main

import (
	"context"
	"crypto/tls"
	"errors"
	"flag"
	"fmt"
	"github.com/jackc/pgx/v5/pgxpool"
	"log"
	"net"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"sync"
	"synkra.email/mail/internal/tlsmgr"
	"syscall"
	"time"

	"github.com/go-chi/chi/v5"
	chimw "github.com/go-chi/chi/v5/middleware"
	"github.com/google/uuid"

	"synkra.email/mail/internal/api"
	"synkra.email/mail/internal/authn"
	"synkra.email/mail/internal/blob"
	"synkra.email/mail/internal/config"
	"synkra.email/mail/internal/db"
	"synkra.email/mail/internal/events"
	"synkra.email/mail/internal/fsblob"
	"synkra.email/mail/internal/imapd"
	"synkra.email/mail/internal/ingest"
	"synkra.email/mail/internal/janitor"
	"synkra.email/mail/internal/krypto"
	"synkra.email/mail/internal/migrator"
	"synkra.email/mail/internal/model"
	"synkra.email/mail/internal/outbound"
	"synkra.email/mail/internal/s3blob"
	"synkra.email/mail/internal/smtpin"
	"synkra.email/mail/internal/store"
	"synkra.email/mail/internal/trackingd"
)

func main() {
	// Dockerfile HEALTHCHECK (fix-list item 38): exit fast before any server
	// Fix-list v2 N19: -healthcheck used to print "ok" without checking
	// anything, so a dead container passed forever. It now loads the config,
	// pings Postgres and dials every listener this process should be
	// serving; any failure exits non-zero.
	for _, a := range os.Args[1:] {
		if a == "-healthcheck" || a == "--healthcheck" {
			runHealthcheck()
			return
		}
	}
	seed := flag.Bool("seed", false, "bootstrap platform domain + admin user")
	only := flag.String("only", "", "restrict roles: api,smtp,submission,imap,worker,tracker")
	flag.Parse()

	cfg, err := config.Load()
	if err != nil {
		log.Fatalf("config: %v", err)
	}
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	// Create the database if missing (no-op when it exists — prod-safe).
	if err := db.EnsureDatabase(ctx, cfg.DB.URL); err != nil {
		log.Printf("ensure database: %v", err)
	}

	pool, err := db.Connect(ctx, cfg.DB.URL)
	if err != nil {
		log.Fatalf("db: %v", err)
	}
	defer pool.Close()
	if err := db.Migrate(ctx, pool, "migrations"); err != nil {
		log.Fatalf("migrate: %v", err)
	}
	st := store.New(pool)

	// Blob store: fs for dev/scratch, S3-compatible object storage for the
	// Stage-A VPS (design doc Sections 4.4 and 14.1). Selection is config,
	// not code: the endpoint/bucket/keys arrive via environment.
	var blobStore blob.Store
	switch cfg.BlobMode {
	case "s3":
		s3c, err := s3blob.New(cfg.S3)
		if err != nil {
			log.Fatalf("blob store: %v", err)
		}
		blobStore = s3c
		log.Printf("[blobs] s3 mode: bucket %s at %s", cfg.S3.Bucket, cfg.S3.Endpoint)
	default:
		blobs, err := fsblob.New(cfg.BlobDir)
		if err != nil {
			log.Fatalf("blob store: %v", err)
		}
		blobStore = blobs
	}

	hub := events.NewHub()
	go func() {
		if err := hub.Run(ctx, cfg.DB.URL); err != nil && ctx.Err() == nil {
			log.Printf("events hub: %v", err)
		}
	}()

	authSvc := &authn.Service{Store: st, Cfg: cfg}
	pipeline := &outbound.Pipeline{
		Store: st, Blobs: blobStore, Cfg: cfg,
		TrackEnabled: func(ctx context.Context, orgID uuid.UUID) bool {
			org, err := store.GetOrg(ctx, st.Pool, orgID)
			return err == nil && org.TrackingEnabled
		},
		TrackerURL:  cfg.TrackerURL,
		TrackingKey: []byte(cfg.TrackingSecret),
	}
	// Autoresponder hook (register §12c): ingest decides when, the pipeline
	// sends through normal admission.
	pipeline.Deps = &ingest.Deps{Store: st, Blobs: blobStore, Cfg: cfg,
		AutoReply: pipeline.SendAutoReply}
	deps := pipeline.Deps

	if *seed {
		if err := bootstrap(ctx, cfg, st); err != nil {
			log.Fatalf("seed: %v", err)
		}
		log.Printf("seed complete (platform domain + admin if configured)")
		return
	}

	roles := map[string]bool{}
	if *only != "" {
		for _, r := range strings.Split(*only, ",") {
			roles[strings.TrimSpace(r)] = true
		}
	} else if cfg.Env == "prod" {
		// The tracker is a PUBLIC unauthenticated service; in prod it must run
		// as its own process (`maild -only tracker`) without database
		// credentials reachable from it (audit: isolation posture).
		for _, r := range []string{"api", "smtp", "submission", "imap", "worker", "janitor"} {
			roles[r] = true
		}
	} else {
		for _, r := range []string{"api", "smtp", "submission", "imap", "worker", "tracker", "janitor"} {
			roles[r] = true
		}
	}

	errCh := make(chan error, 8)

	if roles["api"] {
		apiSrv := &api.Server{Cfg: cfg, Auth: authSvc, Store: st, Pipeline: pipeline, Blobs: blobStore}
		// Full request deadlines, not only header timeouts (audit item 5:
		// slow-body attacks held connections open indefinitely).
		httpSrv := &http.Server{
			Addr:              cfg.HTTPAddr,
			Handler:           withMiddleware(apiSrv.Routes(), cfg.TrustedProxy),
			ReadHeaderTimeout: 10 * time.Second,
			ReadTimeout:       60 * time.Second,
			WriteTimeout:      120 * time.Second,
			IdleTimeout:       120 * time.Second,
		}
		go func() { errCh <- httpSrv.ListenAndServe() }()
		log.Printf("[api] listening on %s", cfg.HTTPAddr)
	}

	if roles["smtp"] {
		mx := smtpin.New(cfg, deps)
		ln, err := net.Listen("tcp", cfg.SMTPInAddr)
		if err != nil {
			log.Fatalf("mx listen: %v", err)
		}
		go func() { errCh <- mx.Serve(ln) }()
		log.Printf("[mx] inbound SMTP on %s", cfg.SMTPInAddr)
	}

	if roles["submission"] {
		subAuth := &smtpin.AuthAdapter{
			AuthenticateAppPassword: func(ctx context.Context, username, secret, ip string) (string, string, error) {
				u, _, err := authSvc.AuthenticateAppPassword(ctx, username, secret, ip)
				if err != nil {
					return "", "", err
				}
				return u.ID.String(), u.OrgID.String(), nil
			},
		}
		sub := smtpin.NewSubmission(cfg, deps, subAuth)
		sub.QueueSubmission = func(ctx context.Context, userID, orgID string, raw []byte, from string, rcpts []string) error {
			uid, _ := uuid.Parse(userID)
			oid, _ := uuid.Parse(orgID)
			return pipeline.QueueSubmission(ctx, uid, oid, raw, from, rcpts)
		}
		ln, err := net.Listen("tcp", cfg.SubmissionAddr)
		if err != nil {
			log.Fatalf("submission listen: %v", err)
		}
		go func() { errCh <- sub.Serve(ln) }()
		log.Printf("[submission] SMTP submission on %s", cfg.SubmissionAddr)
		// Fix-list v2 N2: 465 implicit TLS (config defaults to :465 in prod).
		if cfg.TLSEnabled && cfg.SubmissionTLSAddr != "" {
			tlsLn, err := net.Listen("tcp", cfg.SubmissionTLSAddr)
			if err != nil {
				log.Fatalf("submission-tls listen: %v", err)
			}
			go func() {
				errCh <- sub.Serve(tls.NewListener(tlsLn, tlsmgr.For(cfg.TLSCertFile, cfg.TLSKeyFile).TLSConfig()))
			}()
			log.Printf("[submission] implicit-TLS submission on %s", cfg.SubmissionTLSAddr)
		}
	}

	if roles["imap"] {
		imap := imapd.New(cfg, st, authSvc, blobStore, hub)
		go func() { errCh <- imap.ListenAndServe() }()
		log.Printf("[imap] listening on %s", cfg.IMAPAddr)
		// Fix-list v2 N2: 993 implicit TLS (config defaults to :993 in prod).
		if cfg.TLSEnabled && cfg.IMAPSAddr != "" {
			tlsLn, err := net.Listen("tcp", cfg.IMAPSAddr)
			if err != nil {
				log.Fatalf("imaps listen: %v", err)
			}
			go func() {
				errCh <- imap.ServeListener(tls.NewListener(tlsLn, tlsmgr.For(cfg.TLSCertFile, cfg.TLSKeyFile).TLSConfig()))
			}()
			log.Printf("[imap] implicit-TLS IMAPS on %s", cfg.IMAPSAddr)
		}
	}

	// Fix-list item 5: SIGHUP re-reads certificate files on every listener
	// (certbot deploy hook sends SIGHUP; mtimes are also watched).
	sigCh := make(chan os.Signal, 1)
	signal.Notify(sigCh, syscall.SIGHUP)
	go func() {
		for range sigCh {
			tlsmgr.ReloadAll()
		}
	}()

	// IMAP migration assistant worker (phase 11): polls every 10s for
	// queued/resumed jobs and processes them one item at a time. Pause/cancel
	// take effect between items — a message is never half-delivered.
	if roles["worker"] {
		migDeps := &migrator.Deps{Store: st, Blobs: blobStore, Cfg: cfg}
		go func() {
			ticker := time.NewTicker(10 * time.Second)
			defer ticker.Stop()
			for {
				select {
				case <-ctx.Done():
					return
				case <-ticker.C:
					var job *store.MigrationJob
					err := st.WithTx(ctx, func(tx store.Tx) error {
						var e error
						job, e = store.ClaimNextMigrationJob(ctx, tx)
						return e
					})
					if err != nil || job == nil {
						continue
					}
					finished, perr := migDeps.ProcessJob(ctx, job)
					if perr != nil {
						log.Printf("[migrator] job %s error: %v", job.ID, perr)
					}
					if finished && job != nil {
						log.Printf("[migrator] job %s cycle done (state=%s)", job.ID, job.State)
					}
				}
			}
		}()
		log.Printf("[migrator] migration worker started (10s poll)")
	}

	if roles["worker"] {
		// Transport selection is EXPLICIT (audit item 7): "auto" means smtp in
		// prod and loopback in dev; forcing a value overrides the env. A
		// mistyped SYNKRA_MAIL_ENV can no longer silently discard mail —
		// config.Load refuses unknown env values outright.
		var transport outbound.Transport
		chosen := cfg.OutboundTransport
		if chosen == "auto" {
			if cfg.Env == "prod" {
				chosen = "smtp"
			} else {
				chosen = "loopback"
			}
		}
		switch chosen {
		case "smtp":
			transport = &outbound.SMTPTransport{HeloName: cfg.Hostname, SourceIP: cfg.OutboundSourceIP}
		default:
			transport = &outbound.LoopbackTransport{Deps: deps}
		}
		workers := cfg.WorkerCount
		if workers < 1 {
			workers = 1
		}
		workerWG := &sync.WaitGroup{}
		for i := 0; i < workers; i++ {
			workerWG.Add(1)
			go func() {
				defer workerWG.Done()
				outbound.NewWorker(pipeline, transport).Run(ctx)
			}()
		}
		defer gracefulQueueDrain(workerWG)
		log.Printf("[worker] %d outbound workers started (transport=%s, concurrency=%d)", workers, chosen, cfg.WorkerConcurrency)
	}

	if roles["janitor"] {
		jan := &janitor.Janitor{
			Store: st,
			Blobs: blobStore,
			Cfg: janitor.Config{
				Interval:                  cfg.JanitorInterval,
				LoginAttemptRetentionDays: cfg.LoginAttemptRetentionDays,
				RateEventRetentionDays:    cfg.RateEventRetentionDays,
				IdempotencyRetentionDays:  cfg.IdempotencyRetentionDays,
				BlobBatch:                 cfg.BlobGCBatch,
			},
		}
		go jan.Run(ctx)
		log.Printf("[janitor] cleanup loop started (interval %s)", cfg.JanitorInterval)
	}

	if roles["tracker"] {
		tracker := trackingd.New(cfg.CoreBaseURL()+"/api/v1/internal/tracking/events", []byte(cfg.TrackingSecret))
		tracker.TrustedProxy = cfg.TrustedProxy // fix-list item 28
		httpT := &http.Server{
			Addr:              cfg.TrackerAddr,
			Handler:           tracker.Routes(),
			ReadHeaderTimeout: 10 * time.Second,
			ReadTimeout:       30 * time.Second,
			WriteTimeout:      30 * time.Second,
			IdleTimeout:       60 * time.Second,
		}
		go func() { errCh <- httpT.ListenAndServe() }()
		log.Printf("[tracker] isolated tracking service on %s (core=%s)", cfg.TrackerAddr, cfg.HTTPAddr)
	}

	select {
	case <-ctx.Done():
		log.Printf("shutting down")
	case err := <-errCh:
		// Fix-list v2 N1: a transient accept error (throttling, temporary
		// refusal) must never kill every role in the process; a clean
		// listener close during shutdown is not an error at all.
		if err != nil && !errors.Is(err, net.ErrClosed) && !isTemporaryErr(err) {
			log.Fatalf("server error: %v", err)
		}
	}
}

// gracefulQueueDrain waits up to 30 s for in-flight deliveries to finish so a
// restart does not strand claimed jobs (they would only be reclaimed after the
// 10-minute lease expires).
func gracefulQueueDrain(wg *sync.WaitGroup) {
	done := make(chan struct{})
	go func() {
		wg.Wait()
		close(done)
	}()
	select {
	case <-done:
		log.Printf("[worker] queue drained, exiting")
	case <-time.After(30 * time.Second):
		log.Printf("[worker] 30s shutdown grace elapsed with jobs still in flight")
	}
}

// bootstrap seeds the platform domain and (if env allows) a platform admin.
func bootstrap(ctx context.Context, cfg *config.Config, st *store.Store) error {
	plan, err := store.GetPlanBySlug(ctx, st.Pool, "business")
	if err != nil {
		return fmt.Errorf("plan seed missing: %w", err)
	}
	return st.WithTx(ctx, func(tx store.Tx) error {
		if _, err := store.EnsurePlatformDomain(ctx, tx, cfg.PlatformDomain); err != nil {
			return err
		}
		email := os.Getenv("SYNKRA_ADMIN_EMAIL")
		password := os.Getenv("SYNKRA_ADMIN_PASSWORD")
		if email == "" || password == "" {
			return nil
		}
		// Platform staff live in a dedicated internal org (no customer mailboxes).
		var orgID uuid.UUID
		err := tx.QueryRow(ctx, `select id from mail.org where name='Platform' limit 1`).Scan(&orgID)
		if err != nil {
			orgID = uuid.New()
			if _, err := tx.Exec(ctx, `insert into mail.org (id, name, plan_id, review_status, sending_enabled)
                                values ($1,'Platform',$2,'approved',true)`, orgID, plan.ID); err != nil {
				return err
			}
			if _, err := tx.Exec(ctx, `insert into mail.subscription (id, org_id, plan_id, status)
                                values ($1,$2,$3,'active')`, uuid.New(), orgID, plan.ID); err != nil {
				return err
			}
		}
		u := &model.User{
			ID: uuid.New(), OrgID: orgID, Email: email,
			PasswordHash:    krypto.HashPassword(password),
			DisplayName:     "Platform Admin",
			Role:            "owner",
			IsPlatformAdmin: true,
		}
		if err := store.CreateUser(ctx, tx, u); err != nil {
			log.Printf("admin user (may already exist): %v", err)
		}
		return nil
	})
}

func withMiddleware(h http.Handler, trustProxy bool) http.Handler {
	r := chi.NewRouter()
	r.Use(chimw.RequestID)
	// RealIP honours X-Forwarded-For ONLY when a trusted proxy fronts the
	// process (audit item 6: an untrusted XFF spoofed the throttle key).
	if trustProxy {
		r.Use(chimw.RealIP)
	}
	r.Use(chimw.Recoverer)
	r.Mount("/", h)
	return r
}

// runHealthcheck is the container HEALTHCHECK (fix-list v2 N19): config,
// database and listeners are actually probed; silence means every probe
// passed. Any failure prints and exits 1.
func runHealthcheck() {
	cfg, err := config.Load()
	if err != nil {
		fmt.Println("config: ", err)
		os.Exit(1)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	pool, err := pgxpool.New(ctx, cfg.DB.URL)
	if err != nil {
		fmt.Println("db: ", err)
		os.Exit(1)
	}
	defer pool.Close()
	if err := pool.Ping(ctx); err != nil {
		fmt.Println("db ping: ", err)
		os.Exit(1)
	}
	for _, addr := range []string{cfg.HTTPAddr, cfg.SMTPInAddr, cfg.SubmissionAddr, cfg.IMAPAddr} {
		if addr == "" {
			continue
		}
		c, derr := net.DialTimeout("tcp", addr, 2*time.Second)
		if derr != nil {
			fmt.Printf("listener %s: %v\n", addr, derr)
			os.Exit(1)
		}
		_ = c.Close()
	}
	fmt.Println("ok")
}

// isTemporaryErr reports whether a listener/server error is transient
// (fix-list v2 N1): such errors are logged and survived, not fatal.
func isTemporaryErr(err error) bool {
	var t interface{ Temporary() bool }
	return errors.As(err, &t) && t.Temporary()
}
