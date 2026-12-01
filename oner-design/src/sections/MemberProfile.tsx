import type { TeamMemberRecord } from '../contracts/records';
import { TreatedImage } from '../components/TreatedImage';

export type MemberProfileVariant =
  | 'mp.classic' | 'mp.timeline' | 'mp.quote-first' | 'mp.split-photo' | 'mp.minimal' | 'mp.contact-cta';

export const MEMBER_PROFILE_VARIANTS: readonly MemberProfileVariant[] = [
  'mp.classic', 'mp.timeline', 'mp.quote-first', 'mp.split-photo', 'mp.minimal', 'mp.contact-cta',
];

export interface MemberProfileContent {
  /** Career milestones (mp.timeline). */
  milestones?: { year: string; note: string }[];
  /** Personal quote (mp.quote-first). */
  quote?: string;
  contactHref?: string;
}

export interface MemberProfileProps {
  variant: MemberProfileVariant;
  /** editor — profile page opened from any team variant (§5.12.1). */
  member: TeamMemberRecord;
  content: MemberProfileContent;
}

export function MemberProfile({ variant, member, content }: MemberProfileProps) {
  const portrait = member.avatar
    ? <TreatedImage src={member.avatar.src} alt={member.avatar.alt ?? member.name} ratio="4 / 5" />
    : <div className="tm__placeholder" aria-hidden>{member.name.slice(0, 1)}</div>;

  return (
    <section className="sec mp" data-mp={variant}>
      <div className="sec__inner">

        {(variant === 'mp.classic' || variant === 'mp.split-photo' || variant === 'mp.minimal' || variant === 'mp.contact-cta') && (
          <div className="mp__split" data-min={variant === 'mp.minimal' || undefined}>
            {portrait}
            <div className="mp__bio">
              <h2>{member.name}</h2>
              <p className="tm__role">{member.role}</p>
              {member.bio && <p>{member.bio}</p>}
              {(variant === 'mp.contact-cta' && content.contactHref) && (
                <a className="mp__contact" href={content.contactHref}>Get in touch</a>
              )}
            </div>
          </div>
        )}

        {variant === 'mp.timeline' && (
          <div className="mp__split">
            {portrait}
            <div className="mp__bio">
              <h2>{member.name}</h2>
              <p className="tm__role">{member.role}</p>
              {member.bio && <p>{member.bio}</p>}
              {content.milestones && (
                <ol className="mp__timeline">
                  {content.milestones.map((m) => (
                    <li key={m.year}><span className="mp__year">{m.year}</span><p>{m.note}</p></li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        )}

        {variant === 'mp.quote-first' && (
          <div className="mp__quote-first">
            {content.quote && <blockquote className="mp__quote">{content.quote}</blockquote>}
            <div className="mp__split" data-min>
              {portrait}
              <div className="mp__bio">
                <h2>{member.name}</h2>
                <p className="tm__role">{member.role}</p>
                {member.bio && <p>{member.bio}</p>}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
