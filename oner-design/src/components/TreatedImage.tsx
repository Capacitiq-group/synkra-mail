import type { ImageStyleId } from '../tokens/types';
import { useSiteSystem } from '../theme/ThemeProvider';

export interface TreatedImageProps {
  src: string;
  alt: string;
  styleId?: ImageStyleId;
  ratio?: string;
  className?: string;
}

export function TreatedImage({ src, alt, styleId, ratio = '4 / 3', className = '' }: TreatedImageProps) {
  const { system } = useSiteSystem();
  const id = styleId ?? system.image;
  return (
    <figure className={`im ${className}`} data-im={id} style={{ aspectRatio: ratio }}>
      <img src={src} alt={alt} loading="lazy" />
      {id === 'im.duotone' && <span className="im__duotone" aria-hidden />}
    </figure>
  );
}