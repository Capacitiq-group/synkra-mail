package migrator

// migrator_test.go — fix-list item 6: the worker must be able to unseal the
// source credentials exactly as the create-job handler stores them
// (password_sealed, enc1. ciphertext). Before the fix UnsealSource read the
// `password` key, which the handler deletes, so every job failed.

import (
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
		"host":           "mail.old.example",
		"port":           993,
		"security":       "tls",
		"username":       "jane@old.example",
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
