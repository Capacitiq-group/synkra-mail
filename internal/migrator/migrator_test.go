package migrator

// migrator_test.go — fix-list item 6: the worker must be able to unseal the
// source credentials exactly as the create-job handler stores them
// (password_sealed, enc1. ciphertext). Before the fix UnsealSource read the
// `password` key, which the handler deletes, so every job failed.

import (
	"context"
	"encoding/json"
	"testing"

	"synkra.email/mail/internal/krypto"
)

func testKMSKey() []byte {
	key := make([]byte, 32)
	for i := range key {
		key[i] = byte(i + 1)
	}
	return key
}

func TestUnsealSourceReadsSealedField(t *testing.T) {
	key := testKMSKey()
	sealed, err := krypto.SealedString(key, "correct horse battery staple")
	if err != nil {
		t.Fatalf("seal: %v", err)
	}
	// Exactly what handleCreateMigration persists: password_sealed set,
	// plaintext password deleted.
	row := map[string]any{
		"host":            "mail.old.example",
		"port":            993,
		"security":        "tls",
		"username":        "jane@old.example",
		"password_sealed": sealed,
	}
	raw, _ := json.Marshal(row)
	src, err := UnsealSource(raw, key)
	if err != nil {
		t.Fatalf("unseal: %v", err)
	}
	if src.Password != "correct horse battery staple" {
		t.Fatalf("password = %q, want the plaintext", src.Password)
	}
	if src.Host != "mail.old.example" || src.Security != "tls" || src.Port != 993 {
		t.Fatalf("source = %+v", src)
	}
}

func TestUnsealSourceMissingPassword(t *testing.T) {
	raw := []byte(`{"host":"x","port":993,"security":"tls","username":"u"}`)
	if _, err := UnsealSource(raw, testKMSKey()); err == nil {
		t.Fatal("missing password_sealed must error")
	}
}

// Fix-list item 7: the migration probe/worker is no longer a port scanner —
// private/loopback space, plaintext security and non-IMAP ports are refused
// with a generic error, and the dial goes to the vetted IP.
func TestVettedAddrRefuses(t *testing.T) {
	cases := []SourceConfig{
		{Host: "127.0.0.1", Port: 993, Security: "tls"},             // loopback
		{Host: "10.1.2.3", Port: 993, Security: "tls"},              // private v4 literal
		{Host: "192.168.5.5", Port: 993, Security: "tls"},           // private
		{Host: "mail.old.example", Port: 8080, Security: "tls"},     // non-IMAP port
		{Host: "mail.old.example", Port: 585, Security: "starttls"}, // non-IMAP port
		{Host: "mail.old.example", Port: 143, Security: "none"},     // plaintext
	}
	for _, c := range cases {
		addr, err := vettedAddr(context.Background(), &c)
		if err == nil {
			t.Fatalf("vettedAddr(%+v) = %q, want refusal", c, addr)
		}
		if err != ErrSourceUnreachable {
			t.Fatalf("refusal must be the generic error (no dial detail): %v", err)
		}
	}
}

func TestVettedAddrAcceptsPublic(t *testing.T) {
	// A public literal IP needs no lookup and passes on the IMAPS port.
	addr, err := vettedAddr(context.Background(), &SourceConfig{Host: "203.0.113.10", Port: 993, Security: "tls"})
	if err != nil {
		t.Fatalf("public host refused: %v", err)
	}
	if addr != "203.0.113.10:993" {
		t.Fatalf("addr=%q", addr)
	}
}
