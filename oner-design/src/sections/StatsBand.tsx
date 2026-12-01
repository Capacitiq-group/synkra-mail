import type { StatItem } from '../contracts/section';
import { TreatedImage } from '../components/TreatedImage';

export type StatsVariant =
  | 'st.row-4' | 'st.count-up' | 'st.gradient-band' | 'st.glass-over-media'
  | 'st.minimal-rule' | 'st.bento-cells';

export const STATS_VARIANTS: readonly StatsVariant[] = [
  'st.row-4', 'st.count-up', 'st.gradient-band', 'st.glass-over-media',
  'st.minimal-rule', 'st.bento-cells',
];

export interface StatsContent {
  stats: StatItem[];
  /** Background media for st.glass-over-media. */
  media?: { src: string; alt: string };
}

export interface StatsProps {
  variant: StatsVariant;
  content: StatsContent;
}

export function StatsBand({ variant, content }: StatsProps) {
  const band = (
    <dl className="st__band" data-mode={variant}>
      {content.stats.map((s) => (
        <div key={s.label} className="st__cell">
          <dd>{s.value}</dd>
          <dt>{s.label}</dt>
        </div>
      ))}
    </dl>
  );

  return (
    <section className="sec st" data-st={variant}>
      {variant === 'st.glass-over-media' && content.media && (
        <div className="st__media"><TreatedImage src={content.media.src} alt={content.media.alt} ratio="21 / 9" styleId="im.fullbleed" /></div>
      )}
      <div className="sec__inner">
        {band}
      </div>
    </section>
  );
}
