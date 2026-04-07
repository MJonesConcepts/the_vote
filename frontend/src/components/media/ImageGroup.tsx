'use client';

import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import clsx from 'clsx';

type ImageItem = {
  src: string;
  alt?: string;
};

type ImageGroupProps = {
  images: ImageItem[];
  className?: string;
  max?: number;
};

export default function ImageGroup({ images, className, max = 4 }: ImageGroupProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const visibleImages = useMemo(() => images.slice(0, max), [images, max]);
  const extraCount = Math.max(0, images.length - max);

  useEffect(() => {
    if (activeIndex === null) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveIndex(null);
      if (e.key === 'ArrowRight') setActiveIndex((i) => (i === null ? 0 : (i + 1) % images.length));
      if (e.key === 'ArrowLeft') setActiveIndex((i) => (i === null ? 0 : (i - 1 + images.length) % images.length));
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [activeIndex, images.length]);

  const openAt = (index: number) => setActiveIndex(index);
  const close = () => setActiveIndex(null);
  const next = () => setActiveIndex((i) => (i === null ? 0 : (i + 1) % images.length));
  const prev = () => setActiveIndex((i) => (i === null ? 0 : (i - 1 + images.length) % images.length));

  if (images.length === 0) return null;

  const count = visibleImages.length;
  const gridBase = count === 1 ? 'grid grid-cols-1' : 'grid grid-cols-2';
  const gridRows = count === 3 ? 'auto-rows-[120px] sm:auto-rows-[150px]' : 'auto-rows-[140px] sm:auto-rows-[170px]';

  return (
    <>
      <div className={clsx(gridBase, gridRows, 'gap-2', className)}>
        {visibleImages.map((img, idx) => {
          const isLarge = count === 3 && idx === 0;
          const showOverlay = extraCount > 0 && idx === visibleImages.length - 1;
          return (
            <button
              key={`${img.src}-${idx}`}
              type="button"
              onClick={() => openAt(idx)}
              className={clsx(
                'relative overflow-hidden rounded-lg bg-[#040b08] flex items-center justify-center',
                isLarge && 'row-span-2'
              )}
            >
              <img src={img.src} alt={img.alt || 'Shared image'} className="w-full h-full object-contain" />
              {showOverlay ? (
                <div className="absolute inset-0 bg-black/50 text-white flex items-center justify-center text-2xl font-semibold">
                  +{extraCount}
                </div>
              ) : null}
            </button>
          );
        })}
      </div>

      {activeIndex !== null ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <button
            type="button"
            onClick={close}
            className="absolute top-4 right-4 text-white/90 hover:text-white"
            aria-label="Close"
          >
            <X className="w-6 h-6" />
          </button>

          {images.length > 1 ? (
            <button
              type="button"
              onClick={prev}
              className="absolute left-4 md:left-8 text-white/90 hover:text-white"
              aria-label="Previous"
            >
              <ChevronLeft className="w-8 h-8" />
            </button>
          ) : null}

          <div className="w-[90vw] h-[85vh] max-w-[90vw] max-h-[85vh] bg-[#040b08] rounded-lg flex items-center justify-center">
            <img
              src={images[activeIndex].src}
              alt={images[activeIndex].alt || 'Shared image'}
              className="w-full h-full object-contain"
            />
          </div>

          {images.length > 1 ? (
            <button
              type="button"
              onClick={next}
              className="absolute right-4 md:right-8 text-white/90 hover:text-white"
              aria-label="Next"
            >
              <ChevronRight className="w-8 h-8" />
            </button>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
