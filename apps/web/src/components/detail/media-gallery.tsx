'use client';

import * as React from 'react';
import type { SolutionDTO } from '@aih/contracts';
import { CoverImage, CoverPlaceholder } from '@/components/library/cover-image';
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

type GallerySolution = Pick<SolutionDTO, 'id' | 'title' | 'techType'>;

/** Chỉ ảnh chính còn dùng được mới mở lightbox. */
function Lightbox({ src, solution }: { src: string; solution: GallerySolution }) {
  const [open, setOpen] = React.useState(false);
  const [preview, setPreview] = React.useState<'loading' | 'ready' | 'failed'>('loading');
  const markReady = React.useCallback(() => setPreview('ready'), []);
  const rounded = 'rounded-[var(--radius-xl)]';
  if (preview === 'failed') return <CoverPlaceholder solution={solution} className={rounded} />;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger aria-label="Phóng to ảnh" disabled={preview !== 'ready'} className="block w-full cursor-zoom-in disabled:cursor-wait">
        <CoverImage solution={solution} src={src} className={rounded} onLoad={markReady} onError={() => setPreview('failed')} />
      </DialogTrigger>
      <DialogContent className="bg-black/70 [&>div]:max-w-5xl [&>div]:p-3">
        <DialogTitle className="sr-only">Ảnh phóng to: {solution.title}</DialogTitle>
        {open ? (
          <CoverImage
            solution={solution}
            src={src}
            alt={`Phóng to: ${solution.title}`}
            className="aspect-auto max-h-[75dvh] object-contain"
            onError={() => setOpen(false)}
          />
        ) : null}
        <div className="mt-2 flex justify-end">
          <DialogClose className="rounded-[var(--radius-md)] border border-line px-4 text-sm font-semibold">Đóng</DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function MediaGallery({ images, solution }: { images: string[]; solution: GallerySolution }) {
  const [selected, setSelected] = React.useState(0);
  const current = images[selected] ?? images[0];
  return (
    <div className="flex flex-col gap-2">
      {current ? <Lightbox key={JSON.stringify([solution.id, current])} src={current} solution={solution} /> : <CoverPlaceholder solution={solution} className="rounded-[var(--radius-xl)]" />}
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
                <CoverImage solution={solution} src={image} alt="" placeholderSize="thumbnail" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
