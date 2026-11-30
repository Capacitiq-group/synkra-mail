package smtpin

import (
	"bufio"
	"crypto/rand"
	"crypto/rsa"
	"crypto/tls"
	"crypto/x509"
	"crypto/x509/pkix"
	"math/big"
	"net"
	"testing"
	"time"

	"synkra.email/mail/internal/config"
)

// selfSignedTLSConfig mints an in-memory self-signed cert for listener tests.
func selfSignedTLSConfig(t *testing.T) *tls.Config {
	t.Helper()
	key, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatalf("rsa key: %v", err)
	}
	tmpl := &x509.Certificate{
		SerialNumber: big.NewInt(1),
		Subject:      pkix.Name{CommonName: "mail.test"},
		NotBefore:    time.Now().Add(-time.Minute),
		NotAfter:     time.Now().Add(time.Hour),
		DNSNames:     []string{"localhost"},
		IPAddresses:  []net.IP{net.ParseIP("127.0.0.1")},
	}
	der, err := x509.CreateCertificate(rand.Reader, tmpl, tmpl, &key.PublicKey, key)
	if err != nil {
		t.Fatalf("self-sign: %v", err)
	}
	cert := tls.Certificate{Certificate: [][]byte{der}, PrivateKey: key}
	return &tls.Config{Certificates: []tls.Certificate{cert}}
}

// Fix-list v2 N2: 465 must be a real implicit-TLS submission listener — a
// plain tls.Dial handshake gets an SMTP greeting through it.
func TestSubmissionImplicitTLSHandshake(t *testing.T) {
	cfg := config.DevDefaults("postgres://synkra@127.0.0.1:5433/synkra_mail_test?sslmode=disable")
	cfg.PlatformDomain = "mail.test"
	sub := NewSubmission(cfg, nil, &AuthAdapter{})
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatalf("listen: %v", err)
	}
	go func() { _ = sub.Serve(tls.NewListener(ln, selfSignedTLSConfig(t))) }()
	defer func() { _ = ln.Close() }()

	conn, err := tls.Dial("tcp", ln.Addr().String(), &tls.Config{InsecureSkipVerify: true})
	if err != nil {
		t.Fatalf("implicit-TLS handshake on 465-style listener: %v", err)
	}
	defer conn.Close()
	conn.SetReadDeadline(time.Now().Add(2 * time.Second))
	line, err := bufio.NewReader(conn).ReadString('\n')
	if err != nil || len(line) < 3 || line[:3] != "220" {
		t.Fatalf("no SMTP greeting over implicit TLS: %q err=%v", line, err)
	}
}
