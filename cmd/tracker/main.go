// tracker: the isolated tracking service binary (Section 9.1). Deployable on
// its own host/port; holds no database credentials — events go to the mail
// core's HMAC-authenticated internal endpoint.
package main

import (
	"log"
	"net/http"
	"time"

	"synkra.email/mail/internal/config"
	"synkra.email/mail/internal/trackingd"
)

func main() {
	cfg, err := config.Load()
	if err != nil {
		log.Fatalf("config: %v", err)
	}
	// Fix-list item 2: CoreBaseURL qualifies the scheme — "127.0.0.1:8080/api/..."
	// made http.NewRequest fail and every open/click/unsubscribe was lost.
	svc := trackingd.New(cfg.CoreBaseURL()+"/api/v1/internal/tracking/events", []byte(cfg.TrackingSecret))
	svc.TrustedProxy = cfg.TrustedProxy // fix-list item 28
	srv := &http.Server{
		Addr:              cfg.TrackerAddr,
		Handler:           svc.Routes(),
		ReadHeaderTimeout: 10 * time.Second,
	}
	log.Printf("[tracker] listening on %s (core internal=%s)", cfg.TrackerAddr, cfg.HTTPAddr)
	if err := srv.ListenAndServe(); err != nil {
		log.Fatalf("tracker: %v", err)
	}
}
