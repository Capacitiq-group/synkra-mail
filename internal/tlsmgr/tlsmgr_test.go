package tlsmgr

// tlsmgr_test.go — fix-list item 5: certificates reload from disk when the
// files change (certbot renewals) — no restart, no frozen-at-boot cert.

import (
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/tls"
	"crypto/x509"
	"crypto/x509/pkix"
	"encoding/pem"
	"math/big"
	"net"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func writeCert(t *testing.T, dir, name string) (certPath, keyPath string) {
	t.Helper()
	key, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	tmpl := &x509.Certificate{
		SerialNumber: big.NewInt(time.Now().UnixNano()),
		Subject:      pkix.Name{CommonName: name},
		NotBefore:    time.Now().Add(-time.Hour),
		NotAfter:     time.Now().Add(24 * time.Hour),
		KeyUsage:     x509.KeyUsageKeyEncipherment | x509.KeyUsageDigitalSignature,
		ExtKeyUsage:  []x509.ExtKeyUsage{x509.ExtKeyUsageServerAuth},
		IPAddresses:  []net.IP{net.IPv4(127, 0, 0, 1)},
	}
	der, err := x509.CreateCertificate(rand.Reader, tmpl, tmpl, &key.PublicKey, key)
	if err != nil {
		t.Fatal(err)
	}
	keyDER, err := x509.MarshalECPrivateKey(key)
	if err != nil {
		t.Fatal(err)
	}
	certPath = filepath.Join(dir, "cert.pem")
	keyPath = filepath.Join(dir, "key.pem")
	if err := os.WriteFile(certPath, pem.EncodeToMemory(&pem.Block{Type: "CERTIFICATE", Bytes: der}), 0600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(keyPath, pem.EncodeToMemory(&pem.Block{Type: "EC PRIVATE KEY", Bytes: keyDER}), 0600); err != nil {
		t.Fatal(err)
	}
	return certPath, keyPath
}

func TestCertificateReloadsOnChange(t *testing.T) {
	dir := t.TempDir()
	certFile, keyFile := writeCert(t, dir, "first.example")
	e := For(certFile, keyFile)
	if err := e.Load(); err != nil {
		t.Fatalf("load: %v", err)
	}
	first, err := e.GetCertificate(nil)
	if err != nil {
		t.Fatalf("get: %v", err)
	}

	// Certbot-style renewal: the files on disk change.
	time.Sleep(1100 * time.Millisecond) // clear the 1s stat throttle
	certFile2, keyFile2 := writeCert(t, dir, "renewed.example")
	if certFile2 != certFile || keyFile2 != keyFile {
		t.Fatalf("paths must stay identical for the manager to notice")
	}
	renewed, err := e.GetCertificate(nil)
	if err != nil {
		t.Fatalf("get after renewal: %v", err)
	}
	if len(renewed.Certificate) == 0 || len(first.Certificate) == 0 {
		t.Fatal("cert chains empty")
	}
	// The served certificate now carries the renewed CN.
	leaf, lerr := x509.ParseCertificate(renewed.Certificate[0])
	if lerr != nil {
		t.Fatal(lerr)
	}
	if leaf.Subject.CommonName != "renewed.example" {
		t.Fatalf("certificate did not reload: CN=%s, want renewed.example", leaf.Subject.CommonName)
	}
}

func TestReloadAll(t *testing.T) {
	dir := t.TempDir()
	certFile, keyFile := writeCert(t, dir, "sighup.example")
	e := For(certFile, keyFile)
	if err := e.Load(); err != nil {
		t.Fatal(err)
	}
	ReloadAll() // must not error even though files did not change
	cert, err := e.GetCertificate(nil)
	if err != nil || cert == nil {
		t.Fatalf("after ReloadAll: %v", err)
	}
}

func TestTLSConfigServesHello(t *testing.T) {
	dir := t.TempDir()
	certFile, keyFile := writeCert(t, dir, "hello.example")
	e := For(certFile, keyFile)
	if err := e.Load(); err != nil {
		t.Fatal(err)
	}
	ln, err := tls.Listen("tcp", "127.0.0.1:0", e.TLSConfig())
	if err != nil {
		t.Fatal(err)
	}
	defer ln.Close()
	go func() {
		c, err := ln.Accept()
		if err != nil {
			return
		}
		_, _ = c.Write([]byte("220 implicit tls ok\r\n"))
		c.Close()
	}()
	conn, err := tls.Dial(ln.Addr().Network(), ln.Addr().String(), &tls.Config{InsecureSkipVerify: true})
	if err != nil {
		t.Fatalf("implicit TLS handshake: %v", err)
	}
	defer conn.Close()
	buf := make([]byte, 32)
	n, err := conn.Read(buf)
	if err != nil && n == 0 {
		t.Fatalf("read greeting: %v", err)
	}
	if string(buf[:n]) != "220 implicit tls ok\r\n" {
		t.Fatalf("greeting: %q", string(buf[:n]))
	}
}
