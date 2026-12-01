import type { MediaRef, StatItem } from '../contracts/section';
import type { TeamMemberRecord } from '../contracts/records';
import { TreatedImage } from '../components/TreatedImage';

export type AboutVariant =
  | 'ab.centered' | 'ab.split-photo' | 'ab.timeline' | 'ab.values-grid' | 'ab.founder-note'
  | 'ab.stats' | 'ab.two-col' | 'ab.gallery-intro' | 'ab.quote-banner' | 'ab.team-teaser'
  | 'ab.video-story' | 'ab.pillars';

export const ABOUT_VARIANTS: readonly AboutVariant[] = [
  'ab.centered', 'ab.split-photo', 'ab.timeline', 'ab.values-grid', 'ab.founder-note',
  'ab.stats', 'ab.two-col', 'ab.gallery-intro', 'ab.quote-banner', 'ab.team-teaser',
  'ab.video-story', 'ab.pillars',
];

/** One shared schema across all 12 variants — switching variants never loses text (§5.2). */
export interface AboutContent {
  eyebrow?: string;
  heading: string;
  body: string[];
  media?: MediaRef;
  timeline?: { year: string; title: string; body: string }[];
  values?: { icon: string; title: string; body: string }[];
  stats?: StatItem[];
  quote?: { text: string; attribution: string };
  gallery?: MediaRef[];
  team?: TeamMemberRecord[];
  founder?: { name: string; role: string; avatar?: MediaRef; note: string };
  video?: MediaRef;
  pillars?: { icon: string; title: string; body: string }[];
}

export function About({ variant, content }: { variant: AboutVariant; content: AboutContent }) {
  return (
    <section className="sec ab" data-ab={variant}>
      <div className="sec__inner">
        {variant === 'ab.quote-banner' && content.quote && (
          <blockquote className="ab__quote-banner">
            <p>{content.quote.text}</p>
            <cite>{content.quote.attribution}</cite>
          </blockquote>
        )}

        {variant === 'ab.founder-note' && content.founder ? (
          <div className="ab__founder">
            {content.founder.avatar && <TreatedImage src={content.founder.avatar.src} alt={content.founder.avatar.alt} styleId="im.circle" ratio="1 / 1" />}
            <div>
              <p className="ab__eyebrow">{content.eyebrow ?? 'A note from the owner'}</p>
              <h2 className="ab__heading">{content.heading}</h2>
              {content.founder.note.split('\n').map((p, i) => <p key={i}>{p}</p>)}
              <p className="ab__founder-sign">
                <strong>{content.founder.name}</strong> — {content.founder.role}
              </p>
            </div>
          </div>
        ) : (
          <>
            <header className="ab__head">
              {content.eyebrow && <p className="ab__eyebrow">{content.eyebrow}</p>}
              <h2 className="ab__heading">{content.heading}</h2>
            </header>

            <div className="ab__body">
              {variant === 'ab.two-col'
                ? <div className="ab__cols">{content.body.map((p, i) => <p key={i}>{p}</p>)}</div>
                : content.body.map((p, i) => <p key={i}>{p}</p>)}
            </div>

            {variant === 'ab.split-photo' && content.media && (
              <div className="ab__photo">
                <TreatedImage src={content.media.src} alt={content.media.alt} ratio="4 / 3" />
              </div>
            )}

            {variant === 'ab.timeline' && content.timeline && (
              <ol className="ab__timeline">
                {content.timeline.map((t) => (
                  <li key={t.year}>
                    <span className="ab__year">{t.year}</span>
                    <div><h3>{t.title}</h3><p>{t.body}</p></div>
                  </li>
                ))}
              </ol>
            )}

            {variant === 'ab.values-grid' && content.values && (
              <div className="ab__values">
                {content.values.map((v) => (
                  <div key={v.title} className="ab__value">
                    <span className="ab__icon" aria-hidden>{v.icon}</span>
                    <h3>{v.title}</h3>
                    <p>{v.body}</p>
                  </div>
                ))}
              </div>
            )}

            {variant === 'ab.pillars' && content.pillars && (
              <div className="ab__pillars">
                {content.pillars.map((p) => (
                  <div key={p.title} className="ab__pillar">
                    <span className="ab__icon" aria-hidden>{p.icon}</span>
                    <h3>{p.title}</h3>
                    <p>{p.body}</p>
                  </div>
                ))}
              </div>
            )}

            {variant === 'ab.stats' && content.stats && (
              <dl className="ab__stats">
                {content.stats.map((s) => (
                  <div key={s.label}><dd>{s.value}</dd><dt>{s.label}</dt></div>
                ))}
              </dl>
            )}

            {variant === 'ab.gallery-intro' && content.gallery && (
              <div className="ab__gallery">
                {content.gallery.slice(0, 3).map((g) => (
                  <TreatedImage key={g.src} src={g.src} alt={g.alt} ratio="3 / 4" />
                ))}
              </div>
            )}

            {variant === 'ab.team-teaser' && content.team && (
              <ul className="ab__team-strip">
                {content.team.slice(0, 5).map((m) => (
                  <li key={m.id}>
                    {m.avatar && <TreatedImage src={m.avatar.src} alt={m.avatar.alt} styleId="im.circle" ratio="1 / 1" />}
                    <span>{m.name}</span>
                    <small>{m.role}</small>
                  </li>
                ))}
              </ul>
            )}

            {variant === 'ab.video-story' && content.video && (
              <figure className="ab__video">
                <video src={content.video.src} controls playsInline aria-label={content.video.alt} />
                <figcaption>{content.video.alt}</figcaption>
              </figure>
            )}
          </>
        )}
      </div>
    </section>
  );
}