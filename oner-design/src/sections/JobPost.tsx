import type { JobRecord } from '../contracts/records';
import { formatZAR } from '../contracts/records';
import { Button } from '../components/Button';

export type JobPostVariant =
  | 'jd.classic-doc' | 'jd.split-apply' | 'jd.card-hero' | 'jd.sections-tabs' | 'jd.minimal-lux'
  | 'jd.company-side' | 'jd.qa-fold' | 'jd.glass-panel' | 'jd.timeline-role' | 'jd.apply-first'
  | 'jd.related-bottom' | 'jd.print-friendly';

export const JOB_POST_VARIANTS: readonly JobPostVariant[] = [
  'jd.classic-doc', 'jd.split-apply', 'jd.card-hero', 'jd.sections-tabs', 'jd.minimal-lux',
  'jd.company-side', 'jd.qa-fold', 'jd.glass-panel', 'jd.timeline-role', 'jd.apply-first',
  'jd.related-bottom', 'jd.print-friendly',
];

export interface JobPostContent {
  companyName: string;
  aboutCompany?: string;
  /** Inline FAQ (jd.qa-fold). */
  faq?: { question: string; answer: string }[];
  responsibilities?: string[];
}

export interface JobPostProps {
  variant: JobPostVariant;
  /** surface:jobs — description content from the job record; apply flow is app-owned (§5.17). */
  job: JobRecord;
  content: JobPostContent;
  related?: { id: string; title: string; href: string }[];
}

export function JobPost({ variant, job, content, related = [] }: JobPostProps) {
  const salary = job.salaryVisible && job.salaryRangeCents
    ? `${formatZAR(job.salaryRangeCents[0])} – ${formatZAR(job.salaryRangeCents[1])} / month`
    : null;

  const heroTags = (
    <p className="jd__tags">
      <span>{job.department}</span><span>{job.location}</span><span>{job.employment}</span>
      {salary && <span className="jb__salary">{salary}</span>}
      {job.closesOn && <span>Closes {job.closesOn}</span>}
    </p>
  );

  const doc = (
    <div className="jd__doc">
      {job.description && <p>{job.description}</p>}
      {(content.responsibilities ?? job.responsibilities) && (
        <>
          <h3>What you will do</h3>
          <ul className="jd__list">
            {(content.responsibilities ?? job.responsibilities ?? []).map((r) => <li key={r}>{r}</li>)}
          </ul>
        </>
      )}
    </div>
  );

  const applyCard = (
    <aside className="jd__apply">
      <h3>Apply</h3>
      <p>CV upload and screening questions live in the application flow.</p>
      <Button block href={job.applyHref ?? `/jobs/${job.id}/apply`}>Start application</Button>
    </aside>
  );

  return (
    <article className="sec jd" data-jd={variant}>
      <div className="sec__inner">
        {variant === 'jd.card-hero' && (
          <header className="jd__hero-card">
            <h1>{job.title}</h1>
            <p className="jd__company">{content.companyName}</p>
            {heroTags}
            <Button href={job.applyHref ?? `/jobs/${job.id}/apply`}>Apply now</Button>
          </header>
        )}

        {variant !== 'jd.card-hero' && variant !== 'jd.apply-first' && (
          <header className="jd__head">
            <h1>{job.title}</h1>
            <p className="jd__company">{content.companyName}</p>
            {heroTags}
          </header>
        )}

        {variant === 'jd.apply-first' && (
          <header className="jd__head">
            <h1>{job.title}</h1>
            {heroTags}
          </header>
        )}

        {(variant === 'jd.split-apply' || variant === 'jd.company-side' || variant === 'jd.glass-panel' || variant === 'jd.apply-first') && (
          <div className="jd__split" data-glass={variant === 'jd.glass-panel' || undefined}>
            <div>{doc}{applyCard}</div>
            {variant === 'jd.company-side' && content.aboutCompany && (
              <aside className="jd__side"><h3>About {content.companyName}</h3><p>{content.aboutCompany}</p></aside>
            )}
            {variant !== 'jd.company-side' && (
              <aside className="jd__side">{variant !== 'jd.apply-first' && content.aboutCompany && (
                <>
                  <h3>About {content.companyName}</h3>
                  <p>{content.aboutCompany}</p>
                </>
              )}</aside>
            )}
          </div>
        )}

        {variant === 'jd.classic-doc' && doc}

        {variant === 'jd.sections-tabs' && (
          <div className="jd__tabs">
            <details open><summary>The role</summary>{doc}</details>
            <details><summary>About us</summary><p>{content.aboutCompany}</p></details>
            <details><summary>Apply</summary><Button href={job.applyHref ?? `/jobs/${job.id}/apply`}>Start application</Button></details>
          </div>
        )}

        {variant === 'jd.minimal-lux' && (
          <div className="jd__lux">
            <h2>{job.title}</h2>
            {heroTags}
            {doc}
            <Button href={job.applyHref ?? `/jobs/${job.id}/apply`}>Start application</Button>
          </div>
        )}

        {variant === 'jd.qa-fold' && (
          <>{doc}
            <div className="jd__qa">
              {(content.faq ?? []).map((f) => (
                <details key={f.question}><summary>{f.question}</summary><p>{f.answer}</p></details>
              ))}
            </div>
          </>
        )}

        {variant === 'jd.timeline-role' && (
          <ol className="jd__timeline">
            {(content.responsibilities ?? job.responsibilities ?? []).map((r, i) => (
              <li key={r}><span className="jd__step">{i + 1}</span><p>{r}</p></li>
            ))}
          </ol>
        )}

        {(variant === 'jd.related-bottom' || variant === 'jd.print-friendly') && (
          <>
            {doc}
            {variant === 'jd.print-friendly' && (
              <p className="jd__print-hint" role="note">This posting is print-optimised — clean typography, no decorations.</p>
            )}
          </>
        )}

        {(variant === 'jd.related-bottom' || variant === 'jd.classic-doc') && related.length > 0 && (
          <aside className="jd__related">
            <h3>Other openings</h3>
            <ul>{related.map((r) => <li key={r.id}><a href={r.href}>{r.title}</a></li>)}</ul>
          </aside>
        )}
      </div>
    </article>
  );
}
