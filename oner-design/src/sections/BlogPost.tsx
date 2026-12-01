import type { BlogPostRecord } from '../contracts/records';
import { TreatedImage } from '../components/TreatedImage';

export type BlogPostVariant =
  | 'bp.classic' | 'bp.narrow-read' | 'bp.hero-image' | 'bp.magazine-columns'
  | 'bp.sidebar-toc' | 'bp.minimal-type' | 'bp.author-banner' | 'bp.related-inline';

export const BLOG_POST_VARIANTS: readonly BlogPostVariant[] = [
  'bp.classic', 'bp.narrow-read', 'bp.hero-image', 'bp.magazine-columns',
  'bp.sidebar-toc', 'bp.minimal-type', 'bp.author-banner', 'bp.related-inline',
];

export interface BlogPostContent {
  /** Editor copy around the app-owned body. */
  relatedHeading?: string;
  /** Table of contents entries (bp.sidebar-toc). */
  toc?: { label: string; href: string }[];
}

export interface BlogPostProps {
  variant: BlogPostVariant;
  /** surface:blog — content from the post record; style chosen in builder (§5.23.1). */
  post: BlogPostRecord;
  related?: BlogPostRecord[];
  content?: BlogPostContent;
}

const dateOf = (iso: string) =>
  new Date(iso).toLocaleDateString('en-ZA', { year: 'numeric', month: 'long', day: 'numeric' });

export function BlogPost({ variant, post, related = [], content }: BlogPostProps) {
  const byline = (
    <p className="bp__byline">
      By <strong>{post.author.name}</strong> · <time dateTime={post.publishedAt}>{dateOf(post.publishedAt)}</time>
      {post.readingMinutes != null && <> · {post.readingMinutes} min read</>}
    </p>
  );

  const body = <div className="bp__body" dangerouslySetInnerHTML={{ __html: post.bodyHtml ?? `<p>${post.excerpt ?? ''}</p>` }} />;

  return (
    <article className="sec bp" data-bp={variant}>
      {variant === 'bp.hero-image' && post.hero && (
        <div className="bp__hero"><TreatedImage src={post.hero.src} alt={post.hero.alt} ratio="21 / 9" styleId="im.fullbleed" /></div>
      )}

      {variant === 'bp.author-banner' && (
        <div className="bp__banner">
          {post.author.avatar && <TreatedImage src={post.author.avatar.src} alt={post.author.avatar.alt ?? post.author.name} styleId="im.circle" ratio="1 / 1" />}
          <div><p className="bp__banner-name">{post.author.name}</p>{byline}</div>
        </div>
      )}

      <div className="sec__inner">
        {variant !== 'bp.author-banner' && (
          <header className="bp__head">
            {post.category && <p className="bp__cat">{post.category}</p>}
            <h1>{post.title}</h1>
            {byline}
          </header>
        )}

        {variant === 'bp.magazine-columns' && <div className="bp__columns">{body}</div>}

        {variant === 'bp.sidebar-toc' && (
          <div className="bp__with-toc">
            <aside className="bp__toc" aria-label="On this page">
              <p className="bp__toc-title">On this page</p>
              <ol>{(content?.toc ?? []).map((t) => <li key={t.href}><a href={t.href}>{t.label}</a></li>)}</ol>
            </aside>
            {body}
          </div>
        )}

        {(variant === 'bp.classic' || variant === 'bp.narrow-read' || variant === 'bp.minimal-type'
          || variant === 'bp.hero-image' || variant === 'bp.author-banner' || variant === 'bp.related-inline') && body}

        {(variant === 'bp.related-inline' || (variant === 'bp.classic' && related.length > 0)) && related.length > 0 && (
          <aside className="bp__related">
            <h2>{content?.relatedHeading ?? 'Keep reading'}</h2>
            <ul>
              {related.slice(0, 3).map((r) => (
                <li key={r.id}><a href={`/blog/${r.slug}`}>{r.title}</a><span>{dateOf(r.publishedAt)}</span></li>
              ))}
            </ul>
          </aside>
        )}
      </div>
    </article>
  );
}
