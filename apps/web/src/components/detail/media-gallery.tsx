'use client';

import * as React from 'react';
import { CoverImage } from '@/components/library/cover-image';
import { cn } from '@/lib/utils';

export function MediaGallery({ images, title }: { images: string[]; title: string }) {
  const [selected, setSelected] = React.useState(0);
  const current = images[selected] ?? images[0];
  return (
    <div className="flex flex-col gap-2">
      <CoverImage key={current} src={current} alt={title} className="rounded-[var(--radius-xl)]" />
      {images.length > 1 ? (
        <ul className="flex flex-wrap gap-2">
          {images.map((image, index) => (
            <li key={image}>
              <button
                type="button"
                aria-label={`Ảnh ${index + 1}`}
                aria-pressed={index === selected}
                onClick={() => setSelected(index)}
                className={cn('block h-12 w-[72px] overflow-hidden rounded-[var(--radius-sm)] border-2', index === selected ? 'border-brand' : 'border-transparent')}
              >
                <CoverImage src={image} alt="" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
