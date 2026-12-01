import type { CollectionBinding } from '../contracts/binding';
import { boundRecords, isAppBound } from '../contracts/binding';
import type { JobRecord } from '../contracts/records';
import { formatZAR } from '../contracts/records';
import { Button } from '../components/Button';
import { EmptyState } from '../components/EmptyState';

export type JobsBoardVariant =
  | 'jb.list-rows' | 'jb.card-grid' | 'jb.sidebar-departments' | 'jb.search-first' | 'jb.featured-pinned'
  | 'jb.table-compact' | 'jb.glass-cards' | 'jb.grouped-location' | 'jb.timeline-recent' | 'jb.bento'
  | 'jb.salary-visible' | 'jb.minimal-index';

export const JOBS_BOARD_VARIANTS: readonly JobsBoardVariant[] = [
  'jb.list-rows', 'jb.card-grid', 'jb.sidebar-departments', 'jb.search-first', 'jb.featured-pinned',
  'jb.table-compact', 'jb.glass-cards', 'jb.grouped-location', 'jb.timeline-recent', 'jb.bento',
  'jb.salary-visible', 'jb.minimal-index',
];

export interface JobsContent {
  eyebrow?: string;
  heading: string;
  intro?: string;
}

export interface JobsBoardProps {
  variant: JobsBoardVariant;
  content: JobsContent;
  /** app:jobs — closing a listing in the app removes it from the site (§5.16). */
  binding: CollectionBinding<JobRecord>;
}

const salaryOf = (j: JobRecord) =>
  j.salaryVisible && j.salaryRangeCents
    ? `${formatZAR(j.salaryRangeCents[0])} – ${formatZAR(j.salaryRangeCents[1])} / month`
    : null;

export function JobsBoard({ variant, content, binding }: JobsBoardProps) {
  const jobs = boundRecords(binding).filter((j) => j.status === 'open');
  const empty = binding.status !== 'ready' || jobs.length === 0;

  const head = (
    <header className="jb__head">
      {content.eyebrow && <p className="jb__eyebrow">{content.eyebrow}</p>}
      <h2>{content.heading}</h2>
      {content.intro && <p className="jb__intro">{content.intro}</p>}
    </header>
  );

  const tagRow = (j: JobRecord) => (
    <p className="jb__tags">
      <span>{j.department}</span><span>{j.location}</span><span>{j.employment}</span>
      {salaryOf(j) && <span className="jb__salary">{salaryOf(j)}</span>}
    </p>
  );

  const jobCard = (j: JobRecord) => (
    <article key={j.id} className="jb__card" data-pinned={j.featured || undefined}>
      <h3><a href={`/jobs/${j.id}`}>{j.title}</a></h3>
      {tagRow(j)}
      <Button styleId="btn.text" href={`/jobs/${j.id}`}>View role</Button>
    </article>
  );

  return (
    <section className="sec jb" data-jb={variant}>
      <div className="sec__inner">
        {empty && isAppBound(binding.mode) ? (
          <>
            {head}
            <EmptyState
              title="No open roles right now"
              body="Post a listing in the Jobs app and it will appear here automatically."
              deepLink={binding.deepLink}
            />
          </>
        ) : (
          <>
            {head}

            {(variant === 'jb.card-grid' || variant === 'jb.glass-cards' || variant === 'jb.salary-visible' || variant === 'jb.bento') && (
              <div className="jb__grid" data-mode={variant}>{jobs.map(jobCard)}</div>
            )}

            {variant === 'jb.list-rows' && (
              <ol className="jb__rows">
                {jobs.map((j) => (
                  <li key={j.id}>
                    <div><h3><a href={`/jobs/${j.id}`}>{j.title}</a></h3>{tagRow(j)}</div>
                    <Button styleId="btn.icon-lead" href={`/jobs/${j.id}`}>Apply</Button>
                  </li>
                ))}
              </ol>
            )}

            {variant === 'jb.sidebar-departments' && (
              <div className="jb__with-sidebar">
                <aside className="jb__sidebar" aria-label="Departments">
                  {Array.from(new Set(jobs.map((j) => j.department))).map((d) => (
                    <a key={d} href={`#dept-${d.toLowerCase().replace(/\W+/g, '-')}`}>{d}</a>
                  ))}
                </aside>
                <div className="jb__grouped">
                  {Array.from(new Set(jobs.map((j) => j.department))).map((d) => (
                    <div key={d} id={`dept-${d.toLowerCase().replace(/\W+/g, '-')}`}>
                      <h3 className="jb__dept-title">{d}</h3>
                      <ol className="jb__rows">{jobs.filter((j) => j.department === d).map((j) => (
                        <li key={j.id}><div><h3><a href={`/jobs/${j.id}`}>{j.title}</a></h3>{tagRow(j)}</div><Button styleId="btn.text" href={`/jobs/${j.id}`}>View</Button></li>
                      ))}</ol>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {variant === 'jb.search-first' && (
              <>
                <form className="jb__search" role="search" onSubmit={(e) => e.preventDefault()}>
                  <input placeholder="Search roles, departments or locations" aria-label="Search jobs" />
                  <Button>Search</Button>
                </form>
                <ol className="jb__rows">{jobs.map((j) => (
                  <li key={j.id}><div><h3><a href={`/jobs/${j.id}`}>{j.title}</a></h3>{tagRow(j)}</div><Button styleId="btn.text" href={`/jobs/${j.id}`}>View</Button></li>
                ))}</ol>
              </>
            )}

            {variant === 'jb.featured-pinned' && (
              <>
                <div className="jb__pinned">{jobs.filter((j) => j.featured).map(jobCard)}</div>
                <ol className="jb__rows">{jobs.filter((j) => !j.featured).map((j) => (
                  <li key={j.id}><div><h3><a href={`/jobs/${j.id}`}>{j.title}</a></h3>{tagRow(j)}</div><Button styleId="btn.text" href={`/jobs/${j.id}`}>View</Button></li>
                ))}</ol>
              </>
            )}

            {variant === 'jb.table-compact' && (
              <table className="jb__table">
                <thead><tr><th>Role</th><th>Department</th><th>Location</th><th>Type</th><th>Closes</th><th /></tr></thead>
                <tbody>
                  {jobs.map((j) => (
                    <tr key={j.id}>
                      <td><a href={`/jobs/${j.id}`}>{j.title}</a></td>
                      <td>{j.department}</td>
                      <td>{j.location}</td>
                      <td>{j.employment}</td>
                      <td>{j.closesOn ?? '—'}</td>
                      <td><Button styleId="btn.text" href={`/jobs/${j.id}`}>Apply</Button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {variant === 'jb.grouped-location' && (
              <div className="jb__grouped">
                {Array.from(new Set(jobs.map((j) => j.location))).map((loc) => (
                  <div key={loc}>
                    <h3 className="jb__dept-title">{loc}</h3>
                    <div className="jb__grid" data-mode="grid">{jobs.filter((j) => j.location === loc).map(jobCard)}</div>
                  </div>
                ))}
              </div>
            )}

            {variant === 'jb.timeline-recent' && (
              <ol className="jb__timeline">
                {jobs.map((j) => (
                  <li key={j.id}>
                    <span className="jb__dot" aria-hidden />
                    <div><h3><a href={`/jobs/${j.id}`}>{j.title}</a></h3>{tagRow(j)}</div>
                  </li>
                ))}
              </ol>
            )}

            {variant === 'jb.minimal-index' && (
              <ul className="jb__index">
                {jobs.map((j) => (
                  <li key={j.id}>
                    <a href={`/jobs/${j.id}`}>{j.title}</a>
                    <span>{j.department} · {j.location}</span>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </section>
  );
}
