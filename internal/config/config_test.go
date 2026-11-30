package config

import (
	"errors"
	"testing"
	"time"
)

func TestLoadNormalisesHostNames(t *testing.T) {
	t.Setenv("SYNKRA_MAIL_DATABASE_URL", "postgres://synkra@127.0.0.1:5433/dev?sslmode=disable")
	t.Setenv("SYNKRA_MAIL_HOSTNAME", "MX1.Synkra.Co.Za.")
	t.Setenv("SYNKRA_MAIL_PLATFORM_DOMAIN", "Synkra.Email.")
	t.Setenv("SYNKRA_MAIL_TRACKING_HOST", "TRK.Synkra.Email.")
	c, err := Load()
	if err != nil {
		t.Fatalf("load: %v", err)
	}
	if c.Hostname != "mx1.synkra.co.za" {
		t.Fatalf("hostname = %q, want mx1.synkra.co.za", c.Hostname)
	}
	if c.PlatformDomain != "synkra.email" || c.TrackingHost != "trk.synkra.email" {
		t.Fatalf("domains not normalised: %q %q", c.PlatformDomain, c.TrackingHost)
	}
}

func TestLoginThrottleIsConfigurable(t *testing.T) {
	t.Setenv("SYNKRA_MAIL_DATABASE_URL", "postgres://synkra@127.0.0.1:5433/dev?sslmode=disable")
	t.Setenv("SYNKRA_MAIL_LOGIN_MAX_FAILS", "3")
	t.Setenv("SYNKRA_MAIL_LOGIN_WINDOW", "5m")
	t.Setenv("SYNKRA_MAIL_LOGIN_LOCKOUT", "30m")
	c, err := Load()
	if err != nil {
		t.Fatalf("load: %v", err)
	}
	if c.HTTP.LoginMaxFails != 3 || c.HTTP.LoginWindow != 5*time.Minute || c.HTTP.LoginLockoutDur != 30*time.Minute {
		t.Fatalf("login throttle not applied: %+v", c.HTTP)
	}
}

// Fix-list item 41: prod refuses silent dev-style fallbacks — dry-run
// registrar, unchargeable invoices, plaintext S3, unencrypted DB link.
func TestValidateProdGuards(t *testing.T) {
	base := func() *Config {
		c := DevDefaults("postgres://u:p@127.0.0.1:5432/db?sslmode=disable")
		c.Env = "prod"
		c.KMSKey = "MDEyMzQ1NjcwMTIzNDU2NzAxMjM0NTY3MDEyMzQ1Njc"
		c.TLSEnabled = true
		c.Registrar.APIKey = "reg-key"
		c.Paystack.SecretKey = "sk_prod"
		return c
	}
	if err := base().validateProd(); err != nil {
		t.Fatalf("complete prod config rejected: %v", err)
	}
	assertErr := func(t *testing.T, c *Config, what string) {
		t.Helper()
		err := c.validateProd()
		if err == nil || !errors.Is(err, ErrProdConfig) {
			t.Fatalf("%s must be refused in prod, got %v", what, err)
		}
	}
	c := base(); c.Registrar.APIKey = ""
	assertErr(t, c, "dry-run registrar")
	c = base(); c.Paystack.SecretKey = ""
	assertErr(t, c, "missing Paystack key")
	c = base(); c.S3.Endpoint = "http://objects.example:9000"
	assertErr(t, c, "http S3 endpoint")
	c = base(); c.DB.URL = "postgres://u:p@127.0.0.1:5432/db"
	assertErr(t, c, "DB URL without sslmode")
}
