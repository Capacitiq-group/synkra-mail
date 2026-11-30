// Package mimeutil: MIME parse (via enmime — Section 3.1 "adopt a library") and
// outbound message building. Our policy lives here; the library never decides.
package mimeutil

import (
	"bytes"
	"encoding/base64"
	"fmt"
	"io"
	"mime"
	"mime/multipart"
	"mime/quotedprintable"
	"net/textproto"
	"regexp"
	"sort"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jhillyerd/enmime"
)

// Parsed is the ingest-time extraction (Section 4.4: computed once at receive).
type Parsed struct {
	MessageID   string
	InReplyTo   string
	Refs        []string
	Subject     string
	FromEmail   string
	FromName    string
	To          []Addr
	Cc          []Addr
	Text        string
	HTML        string
	Attachments []Att
	SizeBytes   int64
	Date        time.Time
	// Fix-list item 23 (backscatter): Bulk marks list/auto-generated mail;
	// AutoSubmitted carries the RFC 3834 header ("" when absent).
	Bulk          bool
	AutoSubmitted string
}

// HasAttachments reports whether the message carries real attachments
// (inlines are not attachments).
func (p *Parsed) HasAttachments() bool {
	for _, a := range p.Attachments {
		if !a.IsInline {
			return true
		}
	}
	return false
}

type Addr struct {
	Name  string
	Email string
}

type Att struct {
	Filename    string `json:"filename"`
	ContentType string `json:"content_type"`
	Content     []byte `json:"content"`
	IsInline    bool   `json:"is_inline"`
	ContentID   string `json:"content_id"`
}

// Parse decodes an RFC 822 message.
func Parse(raw []byte) (*Parsed, error) {
	env, err := enmime.ReadEnvelope(bytes.NewReader(raw))
	if err != nil {
		return nil, fmt.Errorf("mime parse: %w", err)
	}
	p := &Parsed{
		MessageID: env.GetHeader("Message-Id"),
		InReplyTo: env.GetHeader("In-Reply-To"),
		Subject:   env.GetHeader("Subject"),
		SizeBytes: int64(len(raw)),
	}
	// Fix-list item 23: backscatter inputs — automated-sender markers.
	// Bulk: list mail and other auto-generated mail must never trigger an
	// auto-reply (RFC 3834 §5.1); AutoSubmitted: "no" is the default absence,
	// anything else means a robot sent it.
	switch strings.ToLower(env.GetHeader("Precedence")) {
	case "bulk", "junk", "list":
		p.Bulk = true
	}
	if env.GetHeader("List-Id") != "" || env.GetHeader("List-Unsubscribe") != "" ||
		env.GetHeader("X-Autorespond") != "" || env.GetHeader("X-Autoreply") != "" ||
		env.GetHeader("X-Auto-Response-Suppress") != "" {
		p.Bulk = true
	}
	p.AutoSubmitted = env.GetHeader("Auto-Submitted")
	p.Refs = parseReferences(env.GetHeader("References"))
	if from, err := env.AddressList("From"); err == nil && len(from) > 0 {
		p.FromEmail = from[0].Address
		p.FromName = from[0].Name
	}
	if to, err := env.AddressList("To"); err == nil {
		for _, a := range to {
			p.To = append(p.To, Addr{Name: a.Name, Email: a.Address})
		}
	}
	if cc, err := env.AddressList("Cc"); err == nil {
		for _, a := range cc {
			p.Cc = append(p.Cc, Addr{Name: a.Name, Email: a.Address})
		}
	}
	p.Text = strings.TrimSpace(env.Text)
	p.HTML = strings.TrimSpace(env.HTML)

	for _, a := range env.Inlines {
		p.Attachments = append(p.Attachments, Att{
			Filename: a.FileName, ContentType: a.ContentType,
			Content: a.Content, IsInline: true, ContentID: strings.Trim(a.ContentID, "<>"),
		})
	}
	for _, a := range env.Attachments {
		p.Attachments = append(p.Attachments, Att{
			Filename: a.FileName, ContentType: a.ContentType,
			Content: a.Content, IsInline: false,
		})
	}
	if d, derr := env.Date(); derr == nil && !d.IsZero() {
		p.Date = d
	} else {
		p.Date = time.Now()
	}
	return p, nil
}

func parseReferences(v string) []string {
	if strings.TrimSpace(v) == "" {
		return nil
	}
	fields := strings.FieldsFunc(v, func(r rune) bool { return r == '<' || r == '>' || r == ' ' || r == '\t' || r == '\r' || r == '\n' })
	var out []string
	for _, f := range fields {
		if strings.TrimSpace(f) != "" {
			out = append(out, strings.TrimSpace(f))
		}
	}
	return out
}

// NormalizeSubject strips Re:/Fwd: prefixes for threading (Section 4.2).
var subjPrefix = regexp.MustCompile(`(?i)^\s*((re|fwd?|aw|sv)(\[\d+\])?\s*:\s*)+`)

// NormalizeWire rewrites bare LF line endings to CRLF (RFC 5321 2.3.8: mail
// data is SMTP-normalised before storage or relay). go-smtp passes DATA bytes
// through unmodified, so a client sending bare LF would otherwise store and
// relay it verbatim (build register 3.7). Bare CR bytes are left untouched.
func NormalizeWire(raw []byte) []byte {
	if bytes.IndexByte(raw, '\n') < 0 {
		return raw
	}
	step := bytes.ReplaceAll(raw, []byte("\r\n"), []byte("\n"))
	return bytes.ReplaceAll(step, []byte("\n"), []byte("\r\n"))
}

func NormalizeSubject(s string) string {
	s = strings.TrimSpace(s)
	for subjPrefix.MatchString(s) {
		s = subjPrefix.ReplaceAllString(s, "")
	}
	return strings.TrimSpace(s)
}

// Snippet: first ~200 chars of text body, whitespace collapsed.
func Snippet(text string) string {
	s := strings.Join(strings.Fields(text), " ")
	r := []rune(s)
	if len(r) > 200 {
		r = r[:200]
	}
	return string(r)
}

// ---- outbound building ----

// ComposeInput describes an outbound message to build.
type ComposeInput struct {
	From        Addr
	To          []Addr
	Cc          []Addr
	Bcc         []Addr // envelope only, never a header
	Subject     string
	Text        string
	HTML        string
	InReplyTo   string
	References  []string
	Attachments []Att
	Date        time.Time

	// MessageIDDomain is the domain of the minted Message-ID. Empty: derived
	// from the From address's domain; no domain there either: "localhost".
	MessageIDDomain string

	// ListUnsubscribe / ListID: RFC 2369 + RFC 2919 headers for bulk mail
	// (register §12e). Empty: no header.
	ListUnsubscribe string
	ListID          string

	// AutoReply: RFC 3834 machine-generated marker for autoresponder output
	// (fix-list item 23) — adds Auto-Submitted: auto-replied + Precedence: bulk.
	AutoReply bool
}

// Build renders an RFC 822 message (quoted-printable text, multipart when
// attachments/HTML exist). Message-ID is minted here and returned.
// Header-injection rule (audit item 9): every caller-supplied header value is
// CR/LF-free before it reaches the wire — in_reply_to and attachment
// content types carried raw bytes before, which forged extra headers.
func Build(in ComposeInput) (raw []byte, messageID string, err error) {
	for _, v := range []string{in.Subject, in.InReplyTo, in.ListUnsubscribe, in.ListID} {
		if err := checkNoNewlines(v); err != nil {
			return nil, "", err
		}
	}
	for _, r := range in.References {
		if err := checkNoNewlines(r); err != nil {
			return nil, "", err
		}
	}
	for _, a := range in.Attachments {
		if err := checkNoNewlines(a.ContentType); err != nil {
			return nil, "", fmt.Errorf("attachment content-type: %w", err)
		}
		if err := checkNoNewlines(a.Filename); err != nil {
			return nil, "", fmt.Errorf("attachment filename: %w", err)
		}
		if err := checkNoNewlines(a.ContentID); err != nil {
			return nil, "", fmt.Errorf("attachment content-id: %w", err)
		}
	}
	if err := checkNoNewlines(in.From.Email); err != nil {
		return nil, "", err
	}
	for _, l := range [][]Addr{in.To, in.Cc, in.Bcc} {
		for _, a := range l {
			if err := checkNoNewlines(a.Email); err != nil {
				return nil, "", err
			}
			if err := checkNoNewlines(a.Name); err != nil {
				return nil, "", err
			}
		}
	}
	if in.Date.IsZero() {
		in.Date = time.Now()
	}
	messageID = NewMessageID(messageIDDomain(in))
	h := textproto.MIMEHeader{}
	h.Set("From", formatAddr(in.From))
	// A message with no visible recipients (Bcc only, Section 3.6.3) carries
	// no To header — an empty one would be invalid.
	if len(in.To) > 0 {
		h.Set("To", formatAddrList(in.To))
	}
	if len(in.Cc) > 0 {
		h.Set("Cc", formatAddrList(in.Cc))
	}
	h.Set("Subject", mime.QEncoding.Encode("utf-8", in.Subject))
	h.Set("Date", in.Date.Format(time.RFC1123Z))
	h.Set("Message-ID", messageID)
	h.Set("MIME-Version", "1.0")
	if in.InReplyTo != "" {
		h.Set("In-Reply-To", ensureAngle(in.InReplyTo))
	}
	if len(in.References) > 0 {
		refs := make([]string, 0, len(in.References))
		for _, r := range in.References {
			refs = append(refs, ensureAngle(r))
		}
		h.Set("References", strings.Join(refs, " "))
	}
	h.Set("X-Mailer", "Synkra-Email/1.0")
	if in.ListUnsubscribe != "" {
		// RFC 2369 one-click for the one-click methods (RFC 8058).
		h.Set("List-Unsubscribe", in.ListUnsubscribe)
		h.Set("List-Unsubscribe-Post", "List-Unsubscribe=One-Click")
	}
	if in.ListID != "" {
		h.Set("List-Id", in.ListID)
	}
	// Fix-list item 23: RFC 3834 — an auto-reply must mark itself so other
	// autoresponders (and mail clients) stay quiet in turn.
	if in.AutoReply {
		h.Set("Auto-Submitted", "auto-replied")
		h.Set("Precedence", "bulk")
	}

	hasAttachments := false
	hasInlines := false
	for _, a := range in.Attachments {
		if a.IsInline {
			hasInlines = true
		} else {
			hasAttachments = true
		}
	}

	var buf bytes.Buffer

	if !hasAttachments && !hasInlines && len(in.HTML) == 0 {
		h.Set("Content-Type", "text/plain; charset=utf-8")
		h.Set("Content-Transfer-Encoding", "quoted-printable")
		if err := writeHeader(&buf, h); err != nil {
			return nil, "", err
		}
		qp := quotedprintable.NewWriter(&buf)
		if _, err := qp.Write([]byte(in.Text)); err != nil {
			return nil, "", err
		}
		if err := qp.Close(); err != nil {
			return nil, "", err
		}
		return buf.Bytes(), messageID, nil
	}

	boundary := "synkra-" + uuid.NewString()
	h.Set("Content-Type", fmt.Sprintf("multipart/mixed; boundary=%q", boundary))
	if err := writeHeader(&buf, h); err != nil {
		return nil, "", err
	}

	mw := multipart.NewWriter(&buf)
	mw.SetBoundary(boundary)

	// Body part: plain text, multipart/alternative, or (with inline images)
	// multipart/related so inline parts stay inline instead of being dropped
	// (audit item 9: inline attachments vanished from API-sent mail while the
	// Sent copy still recorded them).
	altBoundary := "synkra-alt-" + uuid.NewString()
	var bodyHeader textproto.MIMEHeader
	switch {
	case len(in.HTML) > 0 && hasInlines:
		relBoundary := "synkra-rel-" + uuid.NewString()
		relHdr := textproto.MIMEHeader{}
		relHdr.Set("Content-Type", fmt.Sprintf("multipart/related; boundary=%q; type=%q", relBoundary, "multipart/alternative"))
		relW, err := mw.CreatePart(relHdr)
		if err != nil {
			return nil, "", err
		}
		related := multipart.NewWriter(relW)
		related.SetBoundary(relBoundary)
		altPart, err := related.CreatePart(textproto.MIMEHeader{
			"Content-Type": []string{fmt.Sprintf("multipart/alternative; boundary=%q", altBoundary)},
		})
		if err != nil {
			return nil, "", err
		}
		if err := writeAlternative(altPart, in, altBoundary); err != nil {
			return nil, "", err
		}
		for _, a := range in.Attachments {
			if !a.IsInline {
				continue
			}
			if err := writeInlinePart(related, a); err != nil {
				return nil, "", err
			}
		}
		if err := related.Close(); err != nil {
			return nil, "", err
		}
		bodyHeader = nil
	case len(in.HTML) > 0:
		bodyHeader = textproto.MIMEHeader{
			"Content-Type": []string{fmt.Sprintf("multipart/alternative; boundary=%q", altBoundary)},
		}
		p, err := mw.CreatePart(bodyHeader)
		if err != nil {
			return nil, "", err
		}
		if err := writeAlternative(p, in, altBoundary); err != nil {
			return nil, "", err
		}
	default:
		hdr := textproto.MIMEHeader{}
		hdr.Set("Content-Type", "text/plain; charset=utf-8")
		hdr.Set("Content-Transfer-Encoding", "quoted-printable")
		p, err := mw.CreatePart(hdr)
		if err != nil {
			return nil, "", err
		}
		qp := quotedprintable.NewWriter(p)
		qp.Write([]byte(in.Text))
		qp.Close()
	}

	for _, a := range in.Attachments {
		if a.IsInline && len(in.HTML) > 0 {
			continue // already written inside multipart/related
		}
		if a.IsInline {
			if err := writeInlinePart(mw, a); err != nil {
				return nil, "", err
			}
			continue
		}
		hdr := textproto.MIMEHeader{}
		if a.ContentType != "" {
			hdr.Set("Content-Type", a.ContentType)
		} else {
			hdr.Set("Content-Type", "application/octet-stream")
		}
		hdr.Set("Content-Transfer-Encoding", "base64")
		hdr.Set("Content-Disposition", fmt.Sprintf("attachment; filename=%q", a.Filename))
		pw, err := mw.CreatePart(hdr)
		if err != nil {
			return nil, "", err
		}
		if _, err := pw.Write(base64Lines(a.Content)); err != nil {
			return nil, "", err
		}
	}

	if err := mw.Close(); err != nil {
		return nil, "", err
	}
	return buf.Bytes(), messageID, nil
}

// writeAlternative writes the text/plain + text/html pair into w.
func writeAlternative(w io.Writer, in ComposeInput, altBoundary string) error {
	altW := multipart.NewWriter(w)
	altW.SetBoundary(altBoundary)
	ph := textproto.MIMEHeader{}
	ph.Set("Content-Type", "text/plain; charset=utf-8")
	ph.Set("Content-Transfer-Encoding", "quoted-printable")
	p1, err := altW.CreatePart(ph)
	if err != nil {
		return err
	}
	q1 := quotedprintable.NewWriter(p1)
	q1.Write([]byte(in.Text))
	q1.Close()
	ph2 := textproto.MIMEHeader{}
	ph2.Set("Content-Type", "text/html; charset=utf-8")
	ph2.Set("Content-Transfer-Encoding", "quoted-printable")
	p2, err := altW.CreatePart(ph2)
	if err != nil {
		return err
	}
	q2 := quotedprintable.NewWriter(p2)
	q2.Write([]byte(in.HTML))
	q2.Close()
	return altW.Close()
}

// writeInlinePart writes one inline (content-id referenced) part.
func writeInlinePart(w *multipart.Writer, a Att) error {
	hdr := textproto.MIMEHeader{}
	if a.ContentType != "" {
		hdr.Set("Content-Type", a.ContentType)
	} else {
		hdr.Set("Content-Type", "application/octet-stream")
	}
	hdr.Set("Content-Transfer-Encoding", "base64")
	disp := "inline"
	if a.Filename != "" {
		disp = fmt.Sprintf("inline; filename=%q", a.Filename)
	}
	hdr.Set("Content-Disposition", disp)
	if a.ContentID != "" {
		hdr.Set("Content-Id", "<"+a.ContentID+">")
	}
	pw, err := w.CreatePart(hdr)
	if err != nil {
		return err
	}
	_, err = pw.Write(base64Lines(a.Content))
	return err
}

// checkNoNewlines rejects CR/LF in anything that becomes a header value:
// an attacker-supplied "\r\nBcc: victim@…" line is header injection (audit
// item 9: in_reply_to and attachment content types reached the wire raw).
func checkNoNewlines(v string) error {
	if strings.ContainsAny(v, "\r\n") {
		return fmt.Errorf("header value contains a line break (header injection rejected)")
	}
	return nil
}

// CountHeader counts occurrences of a header name in raw (case-insensitive).
// More than one From/Subject/Date is an RFC 5322 violation and the known
// signature-bypass trick (audit item 9: only the first From was authorized).
func CountHeader(raw []byte, name string) int {
	nameL := strings.ToLower(name)
	n := 0
	for _, line := range bytes.Split(raw, []byte("\n")) {
		line = bytes.TrimRight(line, "\r")
		if len(line) == 0 {
			break // header block ended
		}
		if line[0] == ' ' || line[0] == '\t' {
			continue // continuation
		}
		if i := bytes.IndexByte(line, ':'); i > 0 && strings.EqualFold(string(line[:i]), nameL) {
			n++
		}
	}
	return n
}

// headerOrder fixes the wire order of our own headers: deterministic output
// for tests, DKIM and spam filters. Keys are canonical MIME header names;
// anything not listed is appended after them, alphabetically.
var headerOrder = []string{
	"From", "To", "Cc", "Subject", "Date", "Message-Id", "In-Reply-To",
	"References", "Mime-Version", "Content-Type", "Content-Transfer-Encoding",
	"Content-Disposition", "Content-Id", "X-Mailer",
}

func headerRank(k string) int {
	k = textproto.CanonicalMIMEHeaderKey(k)
	for i, name := range headerOrder {
		if name == k {
			return i
		}
	}
	return len(headerOrder)
}

func writeHeader(buf *bytes.Buffer, h textproto.MIMEHeader) error {
	keys := make([]string, 0, len(h))
	for k := range h {
		keys = append(keys, k)
	}
	sort.Slice(keys, func(i, j int) bool {
		ri, rj := headerRank(keys[i]), headerRank(keys[j])
		if ri != rj {
			return ri < rj
		}
		return keys[i] < keys[j]
	})
	for _, k := range keys {
		for _, v := range h[k] {
			if _, err := fmt.Fprintf(buf, "%s: %s\r\n", k, v); err != nil {
				return err
			}
		}
	}
	buf.WriteString("\r\n")
	return nil
}

func base64Lines(b []byte) []byte {
	const lineLen = 76
	var out bytes.Buffer
	for len(b) > 0 {
		n := lineLen / 4 * 3
		if n > len(b) {
			n = len(b)
		}
		out.WriteString(base64.StdEncoding.EncodeToString(b[:n]))
		out.WriteString("\r\n")
		b = b[n:]
	}
	return out.Bytes()
}

// addrSpecials: characters that change header parsing (RFC 5322 3.2.3);
// a display name containing one must be quoted.
const addrSpecials = `()<>[]:;@\,.">`

func formatAddr(a Addr) string {
	if a.Name == "" {
		return a.Email
	}
	// Header values are single lines: folded whitespace becomes spaces.
	name := strings.Join(strings.Fields(a.Name), " ")
	if name == "" {
		return a.Email
	}
	ascii := true
	for _, r := range name {
		if r < 0x20 || r > 0x7e {
			ascii = false
			break
		}
	}
	if !ascii {
		return fmt.Sprintf("%s <%s>", mime.QEncoding.Encode("utf-8", name), a.Email)
	}
	if strings.ContainsAny(name, addrSpecials) {
		return fmt.Sprintf("%q <%s>", name, a.Email)
	}
	return fmt.Sprintf("%s <%s>", name, a.Email)
}

func formatAddrList(l []Addr) string {
	if len(l) == 0 {
		return ""
	}
	parts := make([]string, 0, len(l))
	for _, a := range l {
		parts = append(parts, formatAddr(a))
	}
	return strings.Join(parts, ", ")
}

func ensureAngle(s string) string {
	s = strings.TrimSpace(s)
	if s == "" {
		return s
	}
	if !strings.HasPrefix(s, "<") {
		s = "<" + s
	}
	if !strings.HasSuffix(s, ">") {
		s = s + ">"
	}
	return s
}

// NewMessageID mints an RFC 5322 msg-id for the given domain.
func NewMessageID(domain string) string {
	return fmt.Sprintf("<%s@%s>", uuid.NewString(), domain)
}

// messageIDDomain resolves the Message-ID domain: the explicit override, else
// the From address's domain, else localhost (nothing leaves without one).
func messageIDDomain(in ComposeInput) string {
	if in.MessageIDDomain != "" {
		return in.MessageIDDomain
	}
	if i := strings.LastIndex(in.From.Email, "@"); i > 0 && i < len(in.From.Email)-1 {
		return in.From.Email[i+1:]
	}
	return "localhost"
}

// ---- header patching (the submission path keeps the client's message) ----

// HasHeader reports whether raw already carries a header with that name
// (case-insensitive; folded continuation lines are skipped).
func HasHeader(raw []byte, name string) bool {
	nameL := strings.ToLower(name)
	for _, line := range bytes.Split(raw, []byte("\n")) {
		line = bytes.TrimRight(line, "\r")
		if len(line) == 0 {
			break // header block ended
		}
		if line[0] == ' ' || line[0] == '\t' {
			continue // continuation
		}
		if i := bytes.IndexByte(line, ':'); i > 0 && strings.EqualFold(string(line[:i]), nameL) {
			return true
		}
	}
	return false
}

// Header is one name/value pair for AddMissingHeaders.
type Header struct {
	Name  string
	Value string
}

// AddMissingHeaders prepends headers the client omitted. Nothing the client
// wrote is rewritten, and values are stripped of CR/LF (header injection).
func AddMissingHeaders(raw []byte, headers ...Header) []byte {
	if len(headers) == 0 {
		return raw
	}
	var b bytes.Buffer
	for _, h := range headers {
		v := strings.Join(strings.Fields(strings.ReplaceAll(h.Value, "\r", " ")), " ")
		if v == "" {
			continue
		}
		b.WriteString(h.Name)
		b.WriteString(": ")
		b.WriteString(v)
		b.WriteString("\r\n")
	}
	b.Write(raw)
	return b.Bytes()
}

// ---- address validation (RFC 5322 3.4.1 dot-atom, RFC 5321 4.1.2/4.1.3) ----

var literalRe = regexp.MustCompile(`^(?:\[[0-9]{1,3}(?:\.[0-9]{1,3}){3}\]|\[IPv6:[0-9A-Fa-f:.]{2,39}\])$`)

// isAtext reports whether r may appear in an atom (RFC 5322 3.2.3 atext).
func isAtext(r rune) bool {
	if r >= 'a' && r <= 'z' || r >= 'A' && r <= 'Z' || r >= '0' && r <= '9' {
		return true
	}
	return strings.ContainsRune("!#$%&'*+-/=?^_`{|}~", r)
}

// ValidAddress accepts exactly what we will put on the wire: a dot-atom local
// part and a dotted domain, 254 octets overall, local part at most 64.
// Display names, folding whitespace and control characters are rejected
// outright, and so are address literals (user@[10.0.0.1]) — they are an
// outbound-SSRF door (audit item 10) and no legitimate customer uses them.
func ValidAddress(s string) bool {
	if len(s) > 254 {
		return false
	}
	i := strings.LastIndexByte(s, '@')
	if i <= 0 || i > 64 || i == len(s)-1 {
		return false
	}
	// A dotted local part (first.last+tag) is fine; a dot may not lead,
	// trail or double up.
	local := s[:i]
	for n := 0; n < len(local); n++ {
		c := local[n]
		if c == '.' {
			if n == 0 || n == len(local)-1 || local[n-1] == '.' {
				return false
			}
			continue
		}
		if !isAtext(rune(c)) {
			return false
		}
	}
	domain := s[i+1:]
	if strings.HasPrefix(domain, "[") {
		return false // no address literals on the outbound path (audit item 10)
	}
	labels := strings.Split(domain, ".")
	top := len(labels) - 1
	for n, label := range labels {
		if label == "" || len(label) > 63 {
			return false
		}
		if strings.HasPrefix(label, "-") || strings.HasSuffix(label, "-") {
			return false
		}
		for _, r := range label {
			if r >= 'a' && r <= 'z' || r >= 'A' && r <= 'Z' || r == '-' {
				continue
			}
			if r >= '0' && r <= '9' {
				if n == top {
					return false // all-numeric TLD
				}
				continue
			}
			return false
		}
	}
	return top >= 1 && len(labels[top]) >= 2
}
