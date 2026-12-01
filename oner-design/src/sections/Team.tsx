import type { TeamMemberRecord } from '../contracts/records';
import { TreatedImage } from '../components/TreatedImage';

export type TeamVariant =
  | 'tm.grid-4-photo' | 'tm.grid-3-card' | 'tm.list-rows' | 'tm.circle-row' | 'tm.hover-bio'
  | 'tm.masonry-photos' | 'tm.departments' | 'tm.featured-founder' | 'tm.minimal-names'
  | 'tm.bento-mixed' | 'tm.slider' | 'tm.cards-overlay';

export const TEAM_VARIANTS: readonly TeamVariant[] = [
  'tm.grid-4-photo', 'tm.grid-3-card', 'tm.list-rows', 'tm.circle-row', 'tm.hover-bio',
  'tm.masonry-photos', 'tm.departments', 'tm.featured-founder', 'tm.minimal-names',
  'tm.bento-mixed', 'tm.slider', 'tm.cards-overlay',
];

export interface TeamContent {
  eyebrow?: string;
  heading: string;
  intro?: string;
  /** Optional department grouping labels (tm.departments). */
  departments?: string[];
  /** Editor-managed members (R14: image + caption on one page → editor content). */
  members: TeamMemberRecord[];
  founderId?: string;
}

export interface TeamProps {
  variant: TeamVariant;
  content: TeamContent;
}

const avatarOf = (m: TeamMemberRecord, styleId?: 'im.circle') =>
  m.avatar
    ? <TreatedImage src={m.avatar.src} alt={m.avatar.alt ?? m.name} styleId={styleId} ratio="1 / 1" />
    : <div className="tm__placeholder" aria-hidden>{m.name.slice(0, 1)}</div>;

export function Team({ variant, content }: TeamProps) {
  const members = content.members;
  const founder = members.find((m) => m.id === content.founderId) ?? members[0];
  const rest = founder ? members.filter((m) => m !== founder) : [];

  return (
    <section className="sec tm" data-tm={variant}>
      <div className="sec__inner">
        <header className="tm__head">
          {content.eyebrow && <p className="tm__eyebrow">{content.eyebrow}</p>}
          <h2>{content.heading}</h2>
          {content.intro && <p className="tm__intro">{content.intro}</p>}
        </header>

        {(variant === 'tm.grid-4-photo' || variant === 'tm.grid-3-card' || variant === 'tm.masonry-photos'
          || variant === 'tm.bento-mixed' || variant === 'tm.slider') && (
          <div className="tm__grid" data-mode={variant}>
            {members.map((m) => (
              <article key={m.id} className="tm__card">
                {avatarOf(m, variant === 'tm.slider' ? undefined : 'im.circle')}
                <h3>{m.name}</h3>
                <p className="tm__role">{m.role}</p>
                {m.bio && (variant === 'tm.grid-3-card' || variant === 'tm.bento-mixed') && <p className="tm__bio">{m.bio}</p>}
              </article>
            ))}
          </div>
        )}

        {variant === 'tm.circle-row' && (
          <div className="tm__circle-row">
            {members.map((m) => (
              <figure key={m.id}>
                {avatarOf(m, 'im.circle')}
                <figcaption><strong>{m.name}</strong><span>{m.role}</span></figcaption>
              </figure>
            ))}
          </div>
        )}

        {variant === 'tm.list-rows' && (
          <ol className="tm__rows">
            {members.map((m) => (
              <li key={m.id}>
                {m.avatar && <TreatedImage src={m.avatar.src} alt={m.avatar.alt ?? m.name} ratio="1 / 1" />}
                <div><h3>{m.name}</h3><p className="tm__role">{m.role}</p>{m.bio && <p>{m.bio}</p>}</div>
              </li>
            ))}
          </ol>
        )}

        {variant === 'tm.hover-bio' && (
          <div className="tm__grid" data-mode="hover">
            {members.map((m) => (
              <figure key={m.id} className="tm__hover" tabIndex={0}>
                {avatarOf(m)}
                <figcaption className="tm__hover-bio">
                  <strong>{m.name}</strong>
                  <span>{m.role}</span>
                  {m.bio && <p>{m.bio}</p>}
                </figcaption>
              </figure>
            ))}
          </div>
        )}

        {variant === 'tm.departments' && (
          <div className="tm__depts">
            {(content.departments ?? Array.from(new Set(members.map((m) => m.role.split(' ')[0])))).map((dept) => (
              <details key={dept} open>
                <summary>{dept}</summary>
                <div className="tm__grid" data-mode="grid-3">
                  {members
                    .filter((m) => m.role.includes(dept) || m.role.split(' ')[0] === dept)
                    .map((m) => (
                      <article key={m.id} className="tm__card">
                        {avatarOf(m, 'im.circle')}
                        <h3>{m.name}</h3><p className="tm__role">{m.role}</p>
                      </article>
                    ))}
                </div>
              </details>
            ))}
          </div>
        )}

        {variant === 'tm.featured-founder' && founder && (
          <>
            <article className="tm__founder">
              {founder.avatar && <TreatedImage src={founder.avatar.src} alt={founder.avatar.alt ?? founder.name} ratio="1 / 1" />}
              <div>
                <p className="tm__eyebrow">Founder</p>
                <h3>{founder.name}</h3>
                <p className="tm__role">{founder.role}</p>
                {founder.bio && <p className="tm__bio">{founder.bio}</p>}
              </div>
            </article>
            <div className="tm__grid" data-mode="grid-4">
              {rest.map((m) => (
                <article key={m.id} className="tm__card">
                  {avatarOf(m, 'im.circle')}
                  <h3>{m.name}</h3><p className="tm__role">{m.role}</p>
                </article>
              ))}
            </div>
          </>
        )}

        {variant === 'tm.minimal-names' && (
          <ul className="tm__minimal">
            {members.map((m) => <li key={m.id}><strong>{m.name}</strong><span>{m.role}</span></li>)}
          </ul>
        )}

        {variant === 'tm.cards-overlay' && (
          <div className="tm__grid" data-mode="overlay">
            {members.map((m) => (
              <figure key={m.id} className="tm__overlay-card">
                {avatarOf(m)}
                <figcaption><strong>{m.name}</strong><span>{m.role}</span></figcaption>
              </figure>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
