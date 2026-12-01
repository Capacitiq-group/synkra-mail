import type { CollectionBinding } from '../contracts/binding';
import { boundRecords, isAppBound } from '../contracts/binding';
import type { BookingSlotRecord, ServiceRecord } from '../contracts/records';
import { formatZAR } from '../contracts/records';
import { Button } from '../components/Button';
import { EmptyState } from '../components/EmptyState';

export type BookingVariant =
  | 'bk.calendar-card' | 'bk.slot-picker' | 'bk.staff-select' | 'bk.wizard-steps'
  | 'bk.inline-mini' | 'bk.class-list' | 'bk.glass-panel' | 'bk.deposit-first';

export const BOOKING_VARIANTS: readonly BookingVariant[] = [
  'bk.calendar-card', 'bk.slot-picker', 'bk.staff-select', 'bk.wizard-steps',
  'bk.inline-mini', 'bk.class-list', 'bk.glass-panel', 'bk.deposit-first',
];

export interface BookingContent {
  eyebrow?: string;
  heading: string;
  intro?: string;
  /** Deposit note for bk.deposit-first. */
  depositNote?: string;
}

export interface BookingProps {
  variant: BookingVariant;
  content: BookingContent;
  /** app:bookings — availability, staff calendars and deposits live in the app (§5.24). */
  binding: CollectionBinding<BookingSlotRecord>;
  /** Bookable services shown alongside (bookable ServiceRecords from Shop). */
  services?: readonly ServiceRecord[];
}

export function Booking({ variant, content, binding, services = [] }: BookingProps) {
  const slots = boundRecords(binding);
  const empty = binding.status !== 'ready' || slots.length === 0;
  const time = (iso: string) =>
    new Date(iso).toLocaleString('en-ZA', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  const slotList = (
    <ul className="bk__slots">
      {slots.map((s) => (
        <li key={s.id}>
          <span>{time(s.startsAt)}</span>
          {s.spotsLeft != null && <em>{s.spotsLeft} left</em>}
          <Button styleId="btn.icon-lead" href={`/book/${s.id}`}>Book</Button>
        </li>
      ))}
    </ul>
  );

  return (
    <section className="sec bk" data-bk={variant}>
      <div className="sec__inner">
        <header className="bk__head">
          {content.eyebrow && <p className="bk__eyebrow">{content.eyebrow}</p>}
          <h2>{content.heading}</h2>
          {content.intro && <p className="bk__intro">{content.intro}</p>}
        </header>

        {empty && isAppBound(binding.mode) ? (
          <EmptyState
            title="No slots available"
            body="Open your calendar in the Bookings app — available slots appear here automatically."
            deepLink={binding.deepLink}
          />
        ) : (
          <>
            {variant === 'bk.calendar-card' && (
              <div className="bk__card">
                <div className="bk__month" aria-hidden>
                  <span>‹</span>
                  <strong>{new Date(slots[0]?.startsAt ?? Date.now()).toLocaleDateString('en-ZA', { month: 'long', year: 'numeric' })}</strong>
                  <span>›</span>
                </div>
                {slotList}
              </div>
            )}

            {variant === 'bk.slot-picker' && (
              <div className="bk__picker">
                <div className="bk__step"><h3>1 · Pick a date</h3><p>The first available days are shown.</p></div>
                <div className="bk__step"><h3>2 · Pick a time</h3>{slotList}</div>
              </div>
            )}

            {variant === 'bk.staff-select' && (
              <div className="bk__picker">
                <div className="bk__step"><h3>1 · Choose a team member</h3><p>Anyone available — or a favourite.</p></div>
                <div className="bk__step"><h3>2 · Choose a time</h3>{slotList}</div>
              </div>
            )}

            {variant === 'bk.wizard-steps' && (
              <div className="bk__card" data-wizard>
                <ol className="bk__wizard">
                  {['Service', 'Date & time', 'Confirm'].map((s, i) => <li key={s} data-active={i === 0 || undefined}>{s}</li>)}
                </ol>
                {slotList}
              </div>
            )}

            {variant === 'bk.inline-mini' && (
              <div className="bk__mini">{slotList}</div>
            )}

            {(variant === 'bk.glass-panel') && (
              <div className="bk__card" data-glass>{slotList}</div>
            )}

            {variant === 'bk.class-list' && (
              <table className="bk__table">
                <thead><tr><th>When</th><th>Duration</th><th>Seats left</th><th /></tr></thead>
                <tbody>
                  {slots.map((s) => (
                    <tr key={s.id}>
                      <td>{time(s.startsAt)}</td>
                      <td>{s.durationMinutes} min</td>
                      <td>{s.spotsLeft ?? '—'}</td>
                      <td><Button styleId="btn.text" href={`/book/${s.id}`}>Book</Button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {variant === 'bk.deposit-first' && (
              <div className="bk__card">
                {slotList}
                <p className="bk__deposit" role="note">
                  {content.depositNote ?? 'A deposit is required to confirm — the balance is due on the day.'}
                  {services.some((s) => s.fromPriceCents != null) && (
                    <> From {formatZAR(Math.min(...services.filter((s) => s.fromPriceCents != null).map((s) => s.fromPriceCents!)))}.</>
                  )}
                </p>
              </div>
            )}

            {services.length > 0 && (
              <ul className="bk__services">
                {services.map((s) => (
                  <li key={s.id}><strong>{s.title}</strong>{s.fromPriceCents != null && <span> from {formatZAR(s.fromPriceCents)}</span>}</li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </section>
  );
}
