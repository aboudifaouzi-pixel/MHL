import { useEffect, useState } from 'react';
import { Armchair } from 'lucide-react';
import { extractStudioWhiteCutout } from '../utils/imageBackground';

interface StudioImageStageProps {
  src: string;
  alt: string;
  className?: string;
  imageClassName?: string;
}

export function StudioImageStage({
  src,
  alt,
  className = '',
  imageClassName = '',
}: StudioImageStageProps) {
  const [displaySrc, setDisplaySrc] = useState<string>(src);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
    if (!src) {
      setDisplaySrc('');
      return;
    }

    // Keep user-uploaded furniture images exactly as added
    if (!src.startsWith('/src/assets/images/')) {
      setDisplaySrc(src);
      return;
    }

    let cancelled = false;
    setDisplaySrc(src);

    extractStudioWhiteCutout(src)
      .then((processed) => {
        if (!cancelled) {
          setDisplaySrc(processed);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setDisplaySrc(src);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [src]);

  return (
    <div
      className={`relative overflow-hidden bg-transparent flex items-center justify-center ${className}`}
    >
      {!imgError && displaySrc ? (
        <img
          src={displaySrc}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className={`relative z-10 w-full h-full object-contain p-2 sm:p-3 select-none ${imageClassName}`}
        />
      ) : (
        <div className="relative z-10 flex flex-col items-center justify-center text-[#5b655e] px-4 text-center">
          <Armchair className="w-9 h-9 mb-2 stroke-[1.4]" aria-hidden="true" />
          <span className="text-xs font-medium text-[#141916] line-clamp-1">{alt}</span>
        </div>
      )}
    </div>
  );
}
