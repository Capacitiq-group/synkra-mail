import { useState } from 'react';
import type { GalleryImageRecord } from '../contracts/records';

export type GalleryVariant =
  | 'gl.grid-uniform' | 'gl.masonry' | 'gl.slider' | 'gl.lightbox-grid' | 'gl.fullbleed-strip'
  | 'gl.justified-rows' | 'gl.thumbnail-rail' | 'gl.two-col-large' | 'gl.hover-reveal'
  | 'gl.story-scroll' | 'gl.mosaic' | 'gl.before-after';

export const GALLERY_VARIANTS: readonly GalleryVariant[] = [
  'gl.grid-uniform', 'gl.masonry', 'gl.slider', 'gl.lightbox-grid', 'gl.fullbleed-strip',
  'gl.justified-rows', 'gl.thumbnail-rail', 'gl.two-col-large', 'gl.hover-reveal',
  'gl.story-scroll', 'gl.mosaic', 'gl.before-after',
];

export interface GalleryContent {
  eyebrow?: string;
  heading?: string;
  images: GalleryImageRecord[];
}

/** §5.4 — Binding: editor. No detail page and no price means editor-managed. */
export function Gallery({ variant, content }: { variant: GalleryVariant; content: GalleryContent }) {
  const [active, setActive] = useState(0);
  const [lightbox, setLightbox] = useState<GalleryImageRecord | null>(null);
  const [compare, setCompare] = useState(50);
  const images = content.images;

  const figure = (img: GalleryImageRecord, i: number, treat?: string) => (
    <figure key={img.id} className="gl__item" data-im={treat} data-caption={img.caption ? 'true' : undefined}>
      <img src={img.src} alt={img.alt} loading="lazy" />
      {img.caption && <figcaption>{img.caption}</figcaption>}
      {variant === 'gl.lightbox-grid' && (
        <button className="gl__zoom" onClick={() => setLightbox(img)} aria-label={`Open ${img.alt}`}>⤢</button>
      )}
      {variant === 'gl.story-scroll' && <span className="gl__story-index">{i + 1} / {images.length}</span>}
    </figure>
  );

  return (
    <section className="sec gl" data-gl={variant}>
      <div className="sec__inner">
        {content.heading && (
          <header className="gl__head">
            {content.eyebrow && <p className="gl__eyebrow">{content.eyebrow}</p>}
            <h2>{content.heading}</h2>
          </header>
        )}

        {variant === 'gl.before-after' ? (
          <div className="gl__compare">
            <img src={images[1]?.src ?? images[0]?.src} alt={images[1]?.alt ?? 'After'} />
            <div className="gl__before" style={{ width: `${compare}%` }}>
              <img src={images[0]?.src} alt={images[0]?.alt ?? 'Before'} />
            </div>
            <input
              type="range" min={0} max={100} value={compare}
              onChange={(e) => setCompare(Number(e.target.value))}
              aria-label="Compare before and after"
            />
          </div>
        ) : variant === 'gl.slider' || variant === 'gl.thumbnail-rail' ? (
          <div className="gl__slider">
            <div className="gl__slider-track" style={{ transform: `translateX(-${active * 100}%)` }}>
              {images.map((img, i) => figure(img, i))}
            </div>
            <div className="gl__slider-nav">
              <button onClick={() => setActive((a) => Math.max(0, a - 1))} aria-label="Previous">‹</button>
              <span>{active + 1} / {images.length}</span>
              <button onClick={() => setActive((a) => Math.min(images.length - 1, a + 1))} aria-label="Next">›</button>
            </div>
            {variant === 'gl.thumbnail-rail' && (
              <div className="gl__rail">
                {images.map((img, i) => (
                  <button key={img.id} data-active={i === active} onClick={() => setActive(i)} aria-label={img.alt}>
                    <img src={img.src} alt="" />
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="gl__grid">
            {images.map((img, i) => figure(img, i, variant === 'gl.hover-reveal' ? 'im.grayscale-hover' : undefined))}
          </div>
        )}
      </div>

      {lightbox && (
        <div className="gl__lightbox" role="dialog" aria-modal="true" onClick={() => setLightbox(null)}>
          <img src={lightbox.src} alt={lightbox.alt} />
          <button onClick={() => setLightbox(null)} aria-label="Close">✕</button>
        </div>
      )}
    </section>
  );
}