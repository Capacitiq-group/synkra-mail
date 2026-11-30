package smtpin

import (
	"bufio"
	"net"
	"testing"
	"time"

	"synkra.email/mail/internal/config"
)

// Fix-list v2 N1: exceeding the per-IP connection cap used to return a
// non-temporary error from Accept, which made go-smtp's Serve exit and
// main.go log.Fatalf — one client killed SMTP, IMAP and the API together.
// The server must survive: excess connections are closed, other IPs keep
// getting a greeting.
func TestOverCapDoesNotKillServer(t *testing.T) {
	cfg := config.DevDefaults("postgres://synkra@127.0.0.1:5433/synkra_mail_test?sslmode=disable")
	cfg.PlatformDomain = "mail.test"
	cfg.MaxInboundConns = 64 // above the per-IP cap so the per-IP limit binds
	s := New(cfg, nil)

	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatalf("listen: %v", err)
	}
	defer ln.Close()
	errCh := make(chan error, 1)
	go func() { errCh <- s.Serve(ln) }()
	time.Sleep(100 * time.Millisecond)

	var held []net.Conn
	defer func() {
		for _, c := range held {
			_ = c.Close()
		}
	}()

	// maxConnsPerIP connections from one IP hold every per-IP slot.
	for i := 0; i < maxConnsPerIP; i++ {
		c, err := net.Dial("tcp", ln.Addr().String())
		if err != nil {
			t.Fatalf("hold conn %d: %v", i, err)
		}
		held = append(held, c)
	}
	time.Sleep(200 * time.Millisecond) // let the server count them

	// One more from the same IP: must be closed promptly, NOT take the
	// server down.
	excess, err := net.DialTimeout("tcp", ln.Addr().String(), time.Second)
	if err != nil {
		t.Fatalf("excess conn dial: %v", err)
	}
	excess.SetReadDeadline(time.Now().Add(2 * time.Second))
	br := bufio.NewReader(excess)
	line, _ := br.ReadString('\n')
	_ = excess.Close()
	if line != "" && line[3] != ' ' {
		// A greeting may race the close; only a hard server refusal matters.
		t.Logf("excess conn got %q", line)
	}

	// A connection from ANOTHER IP must still get a normal 220 greeting.
	d := net.Dialer{LocalAddr: &net.TCPAddr{IP: net.ParseIP("127.0.0.2")}, Timeout: 2 * time.Second}
	other, err := d.Dial("tcp", ln.Addr().String())
	if err != nil {
		t.Fatalf("other-IP dial after over-cap: %v", err)
	}
	defer other.Close()
	other.SetReadDeadline(time.Now().Add(2 * time.Second))
	br2 := bufio.NewReader(other)
	greeting, err := br2.ReadString('\n')
	if err != nil || len(greeting) < 4 || greeting[:3] != "220" {
		t.Fatalf("server did not greet a fresh IP after over-cap: %q err=%v", greeting, err)
	}

	select {
	case err := <-errCh:
		t.Fatalf("Serve exited (must keep running): %v", err)
	default:
	}
	_ = s.Close()
}
