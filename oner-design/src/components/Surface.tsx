import React from 'react';
import type { SurfaceStyleId } from '../tokens/types';
import { useSiteSystem } from '../theme/ThemeProvider';

export interface SurfaceProps extends React.HTMLAttributes<HTMLDivElement> {
  styleId?: SurfaceStyleId;
  image?: { src: string; alt: string };
  children?: React.ReactNode;
}

export function Surface({ styleId, image, children, className = '', ...rest }: SurfaceProps) {
  const { system } = useSiteSystem();
  const id = styleId ?? system.card;
  return (
    <div className={`sf ${className}`} data-sf={id} {...rest}>
      {image && (id === 'sf.image-top' || id === 'sf.overlay') && (
        <div className="sf__media">
          <img src={image.src} alt={image.alt} loading="lazy" />
          {id === 'sf.overlay' && <span className="sf__scrim" aria-hidden />}
        </div>
      )}
      <div className="sf__body">{children}</div>
    </div>
  );
}