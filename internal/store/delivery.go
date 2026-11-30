package store

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"synkra.email/mail/internal/model"
)

// ---- delivery queue (Section 5.3: durable truth is delivery_job; SKIP LOCKED claiming) ----

func CreateDeliveryJob(ctx context.Context, tx pgx.Tx, j *model.DeliveryJob) error {
	_, err := tx.Exec(ctx, `
		insert into mail.delivery_job (id, org_id, mailbox_id, message_id, envelope_from, envelope_to, recipient_domain, is_dsn, scheduled_send_at)
		values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
		j.ID, j.OrgID, j.MailboxID, j.MessageID, j.EnvelopeFrom, j.EnvelopeTo, j.RecipientDomain, j.IsDSN, j.ScheduledSendAt)
	return err
}

func GetDeliveryJob(ctx context.Context, q Querier, id uuid.UUID) (*model.DeliveryJob, error) {
	row := q.QueryRow(ctx, `select id, org_id, mailbox_id, message_id, envelope_from, envelope_to, recipient_domain,
		is_dsn, status, attempts, next_attempt_at, lease_until, coalesce(leased_by,''), coalesce(last_code,''),
		coalesce(last_msg,''), scheduled_send_at, created_at, updated_at
		from mail.delivery_job where id=$1`, id)
	return scanDeliveryJob(row)
}

func scanDeliveryJob(row pgx.Row) (*model.DeliveryJob, error) {
	var j model.DeliveryJob
	err := row.Scan(&j.ID, &j.OrgID, &j.MailboxID, &j.MessageID, &j.EnvelopeFrom, &j.EnvelopeTo, &j.RecipientDomain,
		&j.IsDSN, &j.Status, &j.Attempts, &j.NextAttemptAt, &j.LeaseUntil, &j.LeasedBy,
		&j.LastCode, &j.LastMsg, &j.ScheduledSendAt, &j.CreatedAt, &j.UpdatedAt)
	if err != nil {
		return nil, notFound(err)
	}
	return &j, nil
}

// ClaimDueJobs leases up to limit jobs atomically (FOR UPDATE SKIP LOCKED,
// Section 5.3). Jobs still in_flight whose lease expired are reclaimed: the
// leasing worker died mid-delivery, so the job is retried on this worker.
func ClaimDueJobs(ctx context.Context, q Querier, workerID string, lease time.Duration, limit int) ([]model.DeliveryJob, error) {
	rows, err := q.Query(ctx, `
		with due as (
			select id from mail.delivery_job
			where status in ('queued','deferred','in_flight')
			  and next_attempt_at <= now()
			  and (lease_until is null or lease_until < now())
			order by next_attempt_at
			limit $1
			for update skip locked
		)
		update mail.delivery_job j
		set status='in_flight', lease_until = now() + make_interval(secs => $2), leased_by=$3, updated_at=now()
		from due
		where j.id = due.id
		returning j.id, j.org_id, j.mailbox_id, j.message_id, j.envelope_from, j.envelope_to, j.recipient_domain,
			j.is_dsn, j.status, j.attempts, j.next_attempt_at, j.lease_until, coalesce(j.leased_by,''),
			coalesce(j.last_code,''), coalesce(j.last_msg,''), j.scheduled_send_at, j.created_at, j.updated_at`,
		limit, int(lease.Seconds()), workerID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []model.DeliveryJob
	for rows.Next() {
		j, err := scanDeliveryJob(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, *j)
	}
	return out, rows.Err()
}

// ErrLeaseLost means the job was reclaimed by another worker between claim and
// completion: the current result must be discarded, never written (audit item
// 17 — the tail of a slow batch expired and both workers delivered).
var ErrLeaseLost = errors.New("delivery job lease lost")

func MarkJobDelivered(ctx context.Context, tx pgx.Tx, id uuid.UUID, code, msg string) error {
	ct, err := tx.Exec(ctx, `update mail.delivery_job set status='delivered', last_code=$2, last_msg=$3,
		lease_until=null, updated_at=now() where id=$1 and status='in_flight'`, id, code, msg)
	return leaseCheck(ct, err)
}

func DeferJob(ctx context.Context, tx pgx.Tx, id uuid.UUID, attempts int, nextAt time.Time, code, msg string) error {
	ct, err := tx.Exec(ctx, `update mail.delivery_job set status='deferred', attempts=$2, next_attempt_at=$3,
		last_code=$4, last_msg=$5, lease_until=null, updated_at=now() where id=$1 and status='in_flight'`, id, attempts, nextAt, code, msg)
	return leaseCheck(ct, err)
}

func BounceJob(ctx context.Context, tx pgx.Tx, id uuid.UUID, attempts int, code, msg string) error {
	ct, err := tx.Exec(ctx, `update mail.delivery_job set status='bounced', attempts=$2, last_code=$3, last_msg=$4,
		lease_until=null, updated_at=now() where id=$1 and status='in_flight'`, id, attempts, code, msg)
	return leaseCheck(ct, err)
}

// leaseCheck converts a zero-row guarded update into ErrLeaseLost.
func leaseCheck(ct pgconn.CommandTag, err error) error {
	if err != nil {
		return err
	}
	if ct.RowsAffected() == 0 {
		return ErrLeaseLost
	}
	return nil
}

func RecordDSN(ctx context.Context, tx pgx.Tx, d *model.DSN) error {
	_, err := tx.Exec(ctx, `insert into mail.dsn (id, delivery_job_id, kind, is_hard, smtp_code, reason)
		values ($1,$2,$3,$4,$5,$6)`,
		d.ID, d.DeliveryJobID, d.Kind, d.IsHard, optText(d.SMTPCode), optText(d.Reason))
	return err
}

// ListJobsByOrg: admin queue inspection (Section 11.1).
func ListJobsByOrg(ctx context.Context, q Querier, orgID uuid.UUID, limit int) ([]model.DeliveryJob, error) {
	rows, err := q.Query(ctx, `select id, org_id, mailbox_id, message_id, envelope_from, envelope_to, recipient_domain,
		is_dsn, status, attempts, next_attempt_at, lease_until, coalesce(leased_by,''), coalesce(last_code,''),
		coalesce(last_msg,''), scheduled_send_at, created_at, updated_at
		from mail.delivery_job where org_id=$1 order by created_at desc limit $2`, orgID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []model.DeliveryJob
	for rows.Next() {
		j, err := scanDeliveryJob(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, *j)
	}
	return out, rows.Err()
}

func QueueDepth(ctx context.Context, q Querier) (int, error) {
	var n int
	err := q.QueryRow(ctx, `select count(*) from mail.delivery_job where status in ('queued','deferred','in_flight')`).Scan(&n)
	return n, err
}

// ---- suppression (Section 7.3) ----

func Suppress(ctx context.Context, tx pgx.Tx, orgID uuid.UUID, email, reason string) error {
	_, err := tx.Exec(ctx, `insert into mail.suppression (org_id, email, reason) values ($1,$2,$3)
		on conflict (org_id, email) do update set reason=excluded.reason`, orgID, email, reason)
	return err
}

// DeleteSuppression: the owner-facing removal (audit item 18 — the list had no
// management surface at all; a corrected address could never be re-enabled).
func DeleteSuppression(ctx context.Context, tx pgx.Tx, orgID uuid.UUID, email string) error {
	ct, err := tx.Exec(ctx, `delete from mail.suppression where org_id=$1 and email=$2`, orgID, email)
	if err != nil {
		return err
	}
	if ct.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

func IsSuppressed(ctx context.Context, q Querier, orgID uuid.UUID, email string) (bool, error) {
	var n int
	err := q.QueryRow(ctx, `select count(*) from mail.suppression where org_id=$1 and email=$2`, orgID, email).Scan(&n)
	return n > 0, err
}

func ListSuppression(ctx context.Context, q Querier, orgID uuid.UUID) ([]model.Suppression, error) {
	rows, err := q.Query(ctx, `select org_id, email, reason, created_at from mail.suppression where org_id=$1 order by created_at desc`, orgID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []model.Suppression
	for rows.Next() {
		var s model.Suppression
		if err := rows.Scan(&s.OrgID, &s.Email, &s.Reason, &s.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, s)
	}
	return out, rows.Err()
}

// ---- outbound accounting for limits + circuit breaker (Section 7.3) ----

// CountSentSince counts non-DSN delivery attempts since t.
func CountSentSince(ctx context.Context, q Querier, orgID uuid.UUID, mailboxID *uuid.UUID, since time.Time) (int, error) {
	var n int
	var err error
	if mailboxID != nil {
		err = q.QueryRow(ctx, `select count(*) from mail.delivery_job
			where org_id=$1 and mailbox_id=$2 and is_dsn=false and created_at > $3`,
			orgID, *mailboxID, since).Scan(&n)
	} else {
		err = q.QueryRow(ctx, `select count(*) from mail.delivery_job
			where org_id=$1 and is_dsn=false and created_at > $2`, orgID, since).Scan(&n)
	}
	return n, err
}

// BounceStats: hard-bounce rate over the rolling window (owner decision: hard bounces
// only — 4xx deferrals never count; minimum attempts before the breaker can trip).
func BounceStats(ctx context.Context, q Querier, mailboxID uuid.UUID, window time.Duration, minAttempts int) (attempts, hardBounces int, rate float64, tripped bool, err error) {
	err = q.QueryRow(ctx, `
		select count(*), count(*) filter (where status='bounced' and coalesce(last_msg,'') like '5%')
		from mail.delivery_job
		where mailbox_id=$1 and is_dsn=false and updated_at > now() - make_interval(secs => $2)`,
		mailboxID, int(window.Seconds())).Scan(&attempts, &hardBounces)
	if err != nil {
		return 0, 0, 0, false, err
	}
	if attempts < minAttempts {
		return attempts, hardBounces, 0, false, nil
	}
	rate = float64(hardBounces) / float64(attempts) * 100
	return attempts, hardBounces, rate, rate > 0, nil
}

// BounceRatePct returns the hard-bounce rate for a mailbox over the window,
// keyed on recorded DSNs: attempts are completed attempts only (a queued,
// deferred or in-flight job is not an attempt), and "hard" is the is_hard
// flag the DSN carried — not a guess from the last message text.
func BounceRatePct(ctx context.Context, q Querier, mailboxID uuid.UUID, window time.Duration) (attempts, hard int, pct float64, err error) {
	err = q.QueryRow(ctx, `
		select count(*), count(*) filter (where d.is_hard)
		from mail.dsn d
		join mail.delivery_job j on j.id = d.delivery_job_id
		where j.mailbox_id=$1 and j.is_dsn=false and d.created_at > now() - make_interval(secs => $2)`,
		mailboxID, int(window.Seconds())).Scan(&attempts, &hard)
	if err != nil {
		return 0, 0, 0, err
	}
	if attempts == 0 {
		return 0, 0, 0, nil
	}
	return attempts, hard, float64(hard) / float64(attempts) * 100, nil
}

func RecordRateEvent(ctx context.Context, tx pgx.Tx, orgID uuid.UUID, mailboxID *uuid.UUID, kind, detailJSON string) error {
	_, err := tx.Exec(ctx, `insert into mail.rate_event (id, org_id, mailbox_id, kind, detail) values ($1,$2,$3,$4,$5::jsonb)`,
		uuid.New(), orgID, optUUID(mailboxID), kind, detailJSON)
	return err
}

// CountRateEvents: how many `kind` events the mailbox/org logged inside the
// window (fix-list item 24: policy rejects feed a capped breaker escalation).
func CountRateEvents(ctx context.Context, tx pgx.Tx, orgID uuid.UUID, mailboxID *uuid.UUID, kind string, window time.Duration) (int, error) {
	var n int
	err := tx.QueryRow(ctx, `select count(*) from mail.rate_event
                where org_id=$1 and kind=$2 and created_at > $3::timestamptz
                  and (mailbox_id = $4 or ($4 is null and mailbox_id is null))`,
		orgID, kind, time.Now().Add(-window), optUUID(mailboxID)).Scan(&n)
	return n, err
}

// ListSuppressionAll lists suppressions across orgs (admin console, register §2.4).
func ListSuppressionAll(ctx context.Context, q Querier, limit int) ([]model.Suppression, error) {
	rows, err := q.Query(ctx, `select org_id, email, reason, created_at from mail.suppression order by created_at desc limit $1`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []model.Suppression
	for rows.Next() {
		var s model.Suppression
		if err := rows.Scan(&s.OrgID, &s.Email, &s.Reason, &s.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, s)
	}
	return out, rows.Err()
}

// ---- atomic send-limit counters (audit item 20: the COUNT-then-send checks
// raced, so concurrent submissions could overshoot every cap) ----

// ReserveSend atomically reserves n sends against a counter key
// ("org:<uuid>:<yyyymmdd>" or "mb:<uuid>:<yyyymmddhh>") and returns false when
// the cap is already exhausted. One statement — no read-modify-write race.
func ReserveSend(ctx context.Context, q Querier, counterKey string, n, limit int) (bool, error) {
	var used int
	err := q.QueryRow(ctx, `
		insert into mail.send_counter (counter_key, used) values ($1, $2)
		on conflict (counter_key) do update set used = send_counter.used + $2, updated_at = now()
		where send_counter.used + $2 <= $3
		returning used`, counterKey, n, limit).Scan(&used)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	return true, nil
}

// PruneSendCounters drops counter rows older than the retention window.
func PruneSendCounters(ctx context.Context, q Querier, olderThan time.Time) (int64, error) {
	ct, err := q.Exec(ctx, `delete from mail.send_counter where updated_at < $1`, olderThan)
	if err != nil {
		return 0, err
	}
	return ct.RowsAffected(), nil
}

// WarmupSendTotal counts today's sends across ALL orgs (audit item 20: the
// warmup cap was per-org, so N tenants each got the whole IP budget).
func WarmupSendTotal(ctx context.Context, q Querier, dayStart time.Time) (int, error) {
	var n int
	err := q.QueryRow(ctx, `select coalesce(sum(used),0) from mail.send_counter
		where counter_key like 'org:%' and updated_at > $1`, dayStart).Scan(&n)
	return n, err
}

// RecordDeliveryEvent appends one state-machine row (register §7.3: the most
// consequential schema in the product — locked in migration 005).
func RecordDeliveryEvent(ctx context.Context, tx pgx.Tx, e *model.DeliveryEvent) error {
	_, err := tx.Exec(ctx, `insert into mail.delivery_event (id, message_id, org_id, mailbox_id, state, detail)
		values ($1,$2,$3,$4,$5,$6)`,
		e.ID, e.MessageID, e.OrgID, optUUID(e.MailboxID), e.State, e.Detail)
	return err
}

// DeliveryEventsForMessage returns the message's journey in order.
func DeliveryEventsForMessage(ctx context.Context, q Querier, messageID uuid.UUID) ([]model.DeliveryEvent, error) {
	rows, err := q.Query(ctx, `select id, message_id, org_id, mailbox_id, state, coalesce(detail,'{}'::jsonb), occurred_at
		from mail.delivery_event where message_id=$1 order by occurred_at, id`, messageID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []model.DeliveryEvent
	for rows.Next() {
		var e model.DeliveryEvent
		var detail []byte
		if err := rows.Scan(&e.ID, &e.MessageID, &e.OrgID, &e.MailboxID, &e.State, &detail, &e.OccurredAt); err != nil {
			return nil, err
		}
		e.Detail = detail
		out = append(out, e)
	}
	return out, rows.Err()
}
