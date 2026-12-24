import React, { useState } from 'react';
import { MEDIA_MANIFEST } from '../../shared/mediaManifest.ts';

export interface ResponsiveImageProps {
  /** Root-relative path to the original image (e.g. `/assets/editorial/hero_leaves_clean.jpg`). */
  src: string;
  alt: string;
  /** Responsive sizes attribute matching the rendered slot width. */
  sizes?: string;
  className?: string;
  pictureClassName?: string;
  loading?: 'eager' | 'lazy';
  decoding?: 'async' | 'sync' | 'auto';
  fetchPriority?: 'high' | 'low' | 'auto';
  /** Prefer full-resolution source (e.g. lightboxes or zoomable brochure plates). */
  preferFullRes?: boolean;
  referrerPolicy?: React.HTMLAttributeReferrerPolicy;
  'aria-hidden'?: boolean;
  fallback?: React.ReactNode;
}

/**
 * Serves pre-generated AVIF and WebP responsive variants via `<picture>`
 * while always preserving and falling back to the original JPG asset.
 */
export const ResponsiveImage: React.FC<ResponsiveImageProps> = ({
  src,
  alt,
  sizes = '100vw',
  className = '',
  pictureClassName = 'contents',
  loading = 'lazy',
  decoding = 'async',
  fetchPriority,
  preferFullRes = false,
  referrerPolicy = 'no-referrer',
  'aria-hidden': ariaHidden,
  fallback = null,
}) => {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return <>{fallback}</>;
  }

  const entry = MEDIA_MANIFEST[src];

  const avifSrcSet = entry
    ? preferFullRes
      ? entry.avifSrcSet.split(',').pop()?.trim().split(' ')[0]
      : entry.avifSrcSet
    : undefined;

  const webpSrcSet = entry
    ? preferFullRes
      ? entry.webpSrcSet.split(',').pop()?.trim().split(' ')[0]
      : entry.webpSrcSet
    : undefined;

  return (
    <picture className={pictureClassName}>
      {avifSrcSet && (
        <source
          type="image/avif"
          srcSet={avifSrcSet}
          sizes={preferFullRes ? undefined : sizes}
        />
      )}
      {webpSrcSet && (
        <source
          type="image/webp"
          srcSet={webpSrcSet}
          sizes={preferFullRes ? undefined : sizes}
        />
      )}
      <img
        src={src}
        alt={alt}
        width={entry?.width}
        height={entry?.height}
        loading={loading}
        decoding={decoding}
        fetchPriority={fetchPriority}
        referrerPolicy={referrerPolicy}
        aria-hidden={ariaHidden}
        onError={() => setFailed(true)}
        className={className}
      />
    </picture>
  );
};
