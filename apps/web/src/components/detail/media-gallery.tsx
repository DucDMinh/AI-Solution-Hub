'use client';

import * as React from 'react';
import { CoverImage } from '@/components/library/cover-image';
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

/** Bấm ảnh chính để phóng to. */
function Lightbox({ src, title }: { src: string; title: string }) {
  const [open, setOpen] = React.useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger aria-label="Phóng to ảnh" className="block w-full cursor-zoom-in">
        <CoverImage key={src} src={src} alt={title} className="rounded-[var(--radius-xl)]" />
      </DialogTrigger>
      <DialogContent className="bg-black/70 [&>div]:max-w-5xl [&>div]:p-3">
        <DialogTitle className="sr-only">Ảnh phóng to: {title}</DialogTitle>
        {open ? <CoverImage key={src} src={src} alt={`Phóng to: ${title}`} className="aspect-auto max-h-[75dvh] object-contain" /> : null}
        <div className="mt-2 flex justify-end">
          <DialogClose className="rounded-[var(--radius-md)] border border-line px-4 text-sm font-semibold">Đóng</DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function MediaGallery({ images, title }: { images: string[]; title: string }) {
  const [selected, setSelected] = React.useState(0);
  const current = images[selected] ?? images[0];
  return (
    <div className="flex flex-col gap-2">
      {current ? <Lightbox src={current} title={title} /> : <CoverImage src={current} alt={title} className="rounded-[var(--radius-xl)]" />}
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
