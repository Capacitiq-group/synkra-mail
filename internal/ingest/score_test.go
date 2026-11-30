package ingest

import "testing"

// Fix-list item 21: the HELO-identity SPF verdict carries a light penalty.
func TestScoreSPFHelo(t *testing.T) {
	base := Score(&AuthVerdicts{SPF: "pass", SPFHelo: "none"})

	fail := Score(&AuthVerdicts{SPF: "pass", SPFHelo: "fail"})
	if fail != base+1.5 {
		t.Fatalf("helo fail score = %v, want base+%v", fail, base+1.5)
	}

	soft := Score(&AuthVerdicts{SPF: "pass", SPFHelo: "softfail"})
	if soft != base+0.5 {
		t.Fatalf("helo softfail score = %v, want base+%v", soft, base+0.5)
	}

	if Score(&AuthVerdicts{SPF: "pass", SPFHelo: "pass"}) != base {
		t.Fatalf("helo pass must not move the score")
	}
}
