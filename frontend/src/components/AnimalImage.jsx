import { PawPrint } from 'lucide-react';
import { useEffect, useState } from 'react';
import { resolveMediaUrl } from '../utils/mediaUrl.js';

const ASPECT_CLASSES = {
  '4/3': 'aspect-[4/3]',
  '16/10': 'aspect-[16/10]',
  '16/9': 'aspect-video',
  '1/1': 'aspect-square',
};

export function AnimalImage({
  src,
  alt = 'Animal photograph',
  aspect = '4/3',
  rounded = 'rounded-2xl',
  lazy = true,
  className = '',
  imgClassName = '',
  placeholderLabel = 'No photo uploaded yet',
  compact = false,
  iconClassName = '',
  children,
}) {
  const resolvedSrc = resolveMediaUrl(src);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [resolvedSrc]);

  const aspectClass = ASPECT_CLASSES[aspect] || ASPECT_CLASSES['4/3'];
  const showImage = Boolean(resolvedSrc) && !hasError;
  const iconSize = iconClassName || (compact ? 'h-5 w-5' : 'h-12 w-12');

  return (
    <div
      className={`relative w-full overflow-hidden bg-warm-cream ${aspectClass} ${rounded} ${className}`}
    >
      {showImage ? (
        <img
          src={resolvedSrc}
          alt={alt}
          loading={lazy ? 'lazy' : 'eager'}
          decoding="async"
          onError={() => setHasError(true)}
          className={`h-full w-full object-cover ${imgClassName}`}
        />
      ) : (
        <div
          role="img"
          aria-label={alt || placeholderLabel}
          className="flex h-full w-full flex-col items-center justify-center bg-warm-cream px-2 text-center text-forest-green/60"
        >
          <PawPrint className={iconSize} aria-hidden="true" />
          {!compact && placeholderLabel && (
            <span className="mt-2 text-xs font-medium text-stone-500">{placeholderLabel}</span>
          )}
        </div>
      )}
      {children}
    </div>
  );
}
