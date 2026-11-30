package mimeutil

import (
	"bytes"
	"slices"
	"strings"
	"testing"
)

func TestParseSimpleText(t *testing.T) {
	raw := []byte("From: Alice <alice@example.com>\r\n" +
		"To: Bob <bob@dest.org>\r\n" +
		"Subject: Hello there\r\n" +
		"Message-ID: <m1@example.com>\r\n" +
		"Date: Mon, 20 Oct 2025 10:00:00 +0000\r\n" +
		"\r\n" +
		"Line one.\r\nLine two with more words to make a snippet.\r\n")
	p, err := Parse(raw)
	if err != nil {
		t.Fatalf("parse: %v", err)
	}
	if p.FromEmail != "alice@example.com" || p.FromName != "Alice" {
		t.Fatalf("from: %+v", p.FromEmail)
	}
	if len(p.To) != 1 || p.To[0].Email != "bob@dest.org" {
		t.Fatalf("to: %+v", p.To)
	}
	if p.Subject != "Hello there" {
		t.Fatalf("subject: %q", p.Subject)
	}
	if p.MessageID != "<m1@example.com>" {
		t.Fatalf("message-id: %q", p.MessageID)
	}
	if !strings.Contains(p.Text, "Line two") {
		t.Fatalf("text: %q", p.Text)
	}
}

func TestParseMultipartWithAttachment(t *testing.T) {
	raw := []byte("From: a@b.c\r\nTo: d@e.f\r\nSubject: att\r\nMIME-Version: 1.0\r\n" +
		"Content-Type: multipart/mixed; boundary=\"XYZ\"\r\n\r\n" +
		"--XYZ\r\nContent-Type: text/plain\r\n\r\nbody text here\r\n" +
		"--XYZ\r\nContent-Type: application/pdf\r\nContent-Disposition: attachment; filename=\"report.pdf\"\r\n\r\n" +
		"%PDF-fake-content\r\n--XYZ--\r\n")
	p, err := Parse(raw)
	if err != nil {
		t.Fatalf("parse: %v", err)
	}
	if !strings.Contains(p.Text, "body text") {
		t.Fatalf("text missing: %q", p.Text)
	}
	if len(p.Attachments) != 1 {
		t.Fatalf("attachments: %d", len(p.Attachments))
	}
	a := p.Attachments[0]
	if a.Filename != "report.pdf" || a.ContentType != "application/pdf" || len(a.Content) == 0 {
		t.Fatalf("attachment: %+v", a)
	}
	if !p.HasAttachments() {
		t.Fatal("HasAttachments should be true")
	}
}

func TestBuildRoundtrip(t *testing.T) {
	in := ComposeInput{
		From:    Addr{Email: "from@x.y", Name: "From Person"},
		To:      []Addr{{Email: "to@a.b", Name: "To Person"}},
		Cc:      []Addr{{Email: "cc@a.b"}},
		Subject: "Round trip: naïve résumé",
		Text:    "Line 1\nLine 2 with unicode ✓",
	}
	raw, msgID, err := Build(in)
	if err != nil {
		t.Fatalf("build: %v", err)
	}
	if msgID == "" || !strings.HasPrefix(msgID, "<") {
		t.Fatalf("message id: %q", msgID)
	}
	p, err := Parse(raw)
	if err != nil {
		t.Fatalf("parse built: %v", err)
	}
	if p.FromEmail != "from@x.y" {
		t.Fatalf("from: %q", p.FromEmail)
	}
	if len(p.To) != 1 || p.To[0].Email != "to@a.b" {
		t.Fatalf("to: %+v", p.To)
	}
	if !strings.Contains(p.Subject, "Round trip") {
		t.Fatalf("subject: %q", p.Subject)
	}
	if !strings.Contains(p.Text, "Line 2 with unicode") {
		t.Fatalf("text lost: %q", p.Text)
	}
}

func TestBuildWithAttachmentAndHTML(t *testing.T) {
	in := ComposeInput{
		From:    Addr{Email: "f@x.y"},
		To:      []Addr{{Email: "t@x.y"}},
		Subject: "html+att",
		Text:    "plain",
		HTML:    "<p>rich</p>",
		Attachments: []Att{
			{Filename: "data.bin", ContentType: "application/octet-stream", Content: bytes.Repeat([]byte{7}, 2000)},
		},
	}
	raw, _, err := Build(in)
	if err != nil {
		t.Fatalf("build: %v", err)
	}
	p, err := Parse(raw)
	if err != nil {
		t.Fatalf("parse: %v", err)
	}
	if !strings.Contains(p.HTML, "rich") {
		t.Fatalf("html: %q", p.HTML)
	}
	if len(p.Attachments) != 1 || len(p.Attachments[0].Content) != 2000 {
		t.Fatalf("attachment content: %d parts", len(p.Attachments))
	}
}

func TestNormalizeSubject(t *testing.T) {
	cases := map[string]string{
		"Re: Hello":            "Hello",
		"RE: RE: Fwd: Hello":   "Hello",
		"Fwd: Re[2]: Thing":    "Thing",
		"No prefix":            "No prefix",
		"  Re:   Spaced  Out ": "Spaced  Out",
	}
	for in, want := range cases {
		if got := NormalizeSubject(in); got != want {
			t.Fatalf("NormalizeSubject(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestSnippet(t *testing.T) {
	long := strings.Repeat("word ", 100)
	s := Snippet(long)
	if len([]rune(s)) > 200 {
		t.Fatalf("snippet too long: %d", len(s))
	}
	if Snippet("a\n\n b\t c") != "a b c" {
		t.Fatalf("snippet collapse: %q", Snippet("a\n\n b\t c"))
	}
}

func TestBuildHeaderOrderAndMessageID(t *testing.T) {
	in := ComposeInput{
		From:            Addr{Email: "from@customer.example", Name: `Doe, Jane "JD"`},
		To:              []Addr{{Email: "to@a.b", Name: "Ünïcode Recipient"}},
		Subject:         "order",
		Text:            "x",
		MessageIDDomain: "mx1.example",
	}
	raw, msgID, err := Build(in)
	if err != nil {
		t.Fatalf("build: %v", err)
	}
	if !strings.HasPrefix(msgID, "<") || !strings.HasSuffix(msgID, "@mx1.example>") {
		t.Fatalf("message id domain: %q", msgID)
	}
	head := string(raw[:bytes.Index(raw, []byte("\r\n\r\n"))])
	var names []string
	for _, line := range strings.Split(head, "\r\n") {
		if i := strings.IndexByte(line, ':'); i > 0 {
			names = append(names, line[:i])
		}
	}
	want := []string{"From", "To", "Subject", "Date", "Message-Id", "Mime-Version",
		"Content-Type", "Content-Transfer-Encoding", "X-Mailer"}
	if !slices.Equal(names, want) {
		t.Fatalf("header order = %v, want %v", names, want)
	}
	if !strings.Contains(head, `From: "Doe, Jane \"JD\"" <from@customer.example>`) {
		t.Fatalf("quoted display name missing: %q", head)
	}
	if !strings.Contains(head, "To: =?utf-8?q?") {
		t.Fatalf("encoded display name missing: %q", head)
	}
}

func TestBuildBccOnlyOmitsToHeader(t *testing.T) {
	raw, _, err := Build(ComposeInput{
		From:    Addr{Email: "f@x.y"},
		Bcc:     []Addr{{Email: "hidden@a.b"}},
		Subject: "bcc only",
		Text:    "x",
	})
	if err != nil {
		t.Fatalf("build: %v", err)
	}
	if strings.Contains(string(raw), "To:") {
		t.Fatalf("Bcc-only message must carry no To header:\n%s", raw)
	}
}

func TestValidAddress(t *testing.T) {
	valid := []string{
		"a@example.com",
		"first.last+tag@sub.example.co.za",
		"o'brien@example.com",
		"USER_1@EXAMPLE.IO",
		strings.Repeat("a", 64) + "@example.com",
	}
	for _, s := range valid {
		if !ValidAddress(s) {
			t.Fatalf("ValidAddress(%q) = false, want true", s)
		}
	}
	invalid := []string{
		"",
		"@example.com",
		"a@",
		"a@localhost",
		"a b@example.com",
		"a@b c.com",
		"Name <a@example.com>",
		"a@example.com\r\nBcc: x@y.z",
		strings.Repeat("a", 65) + "@example.com",
		"a@-example.com",
		"a@example-.com",
		"a@[192.0.2.1",
		"a@[not-a-literal]",
		"user@[192.0.2.1]",
		"user@[IPv6:2001:db8::1]",
		".dot@example.com",
		"dot.@example.com",
		"do..t@example.com",
		"a@example.com,",
		"user@example.com ",
	}
	for _, s := range invalid {
		if ValidAddress(s) {
			t.Fatalf("ValidAddress(%q) = true, want false", s)
		}
	}
}

func TestAddMissingHeaders(t *testing.T) {
	raw := []byte("From: a@b.c\r\n\r\nbody\r\n")
	out := AddMissingHeaders(raw,
		Header{"Message-ID", "<x@y.z>"},
		Header{"Date", "Mon, 02 Jan 2006 15:04:05 -0700"},
		Header{"X-Empty", ""})
	s := string(out)
	if !strings.HasPrefix(s, "Message-ID: <x@y.z>\r\nDate: Mon, 02 Jan 2006 15:04:05 -0700\r\nFrom: a@b.c\r\n") {
		t.Fatalf("prefix wrong: %q", s)
	}
	if strings.Contains(s, "X-Empty") {
		t.Fatal("empty value must be skipped")
	}
	if HasHeader(raw, "Message-ID") {
		t.Fatal("HasHeader must report on the original message")
	}
	if !HasHeader(out, "Message-ID") || !HasHeader(out, "Date") {
		t.Fatal("HasHeader must find the added headers")
	}
	if !HasHeader([]byte("from: a@b.c\r\n\r\nx"), "From") {
		t.Fatal("HasHeader is case-insensitive")
	}
	if HasHeader([]byte("X-Joe: 1\r\n\r\nx"), "Joe") {
		t.Fatal("HasHeader must match whole names, not prefixes")
	}
}

// Fix-list item 23: backscatter inputs — the parser flags bulk/automated
// mail, and Build stamps RFC 3834 markers on auto-replies.
func TestBackscatterInputs(t *testing.T) {
	p, err := Parse([]byte("From: robot@list.example\r\nPrecedence: bulk\r\nList-Id: <x.example>\r\nSubject: s\r\n\r\nbody"))
	if err != nil {
		t.Fatal(err)
	}
	if !p.Bulk {
		t.Fatalf("Precedence+List-Id not flagged bulk")
	}

	p, err = Parse([]byte("From: robot@x.example\r\nAuto-Submitted: auto-generated\r\nSubject: s\r\n\r\nbody"))
	if err != nil {
		t.Fatal(err)
	}
	if p.AutoSubmitted != "auto-generated" {
		t.Fatalf("AutoSubmitted = %q", p.AutoSubmitted)
	}

	p, err = Parse([]byte("From: human@x.example\r\nSubject: s\r\n\r\nbody"))
	if err != nil {
		t.Fatal(err)
	}
	if p.Bulk || p.AutoSubmitted != "" {
		t.Fatalf("plain mail flagged automated")
	}

	raw, _, err := Build(ComposeInput{
		From: Addr{Email: "me@example.org"}, To: []Addr{{Email: "you@example.net"}},
		Subject: "away", Text: "I am away", AutoReply: true,
	})
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(raw), "Auto-Submitted: auto-replied") || !strings.Contains(string(raw), "Precedence: bulk") {
		t.Fatalf("auto-reply headers missing:\n%s", raw[:400])
	}
}
