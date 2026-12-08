'use client';

import * as React from 'react';
import { Image as ImageIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Ảnh 16:9; thiếu hoặc lỗi thì khối sage giữ đúng tỉ lệ. Dùng key={src} để reset khi đổi ảnh. */
export function CoverImage({ src, alt, className }: { src: string | undefined; alt: string; className?: string }) {
  const [failed, setFailed] = React.useState(false);
  if (!src || failed) {
    return (
      <div role="img" aria-label={`Chưa có ảnh: ${alt}`} className={cn('flex aspect-video w-full items-center justify-center bg-surface-sage text-brand', className)}>
        <ImageIcon aria-hidden="true" className="size-8" />
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- URL ảnh tuỳ ý từ Sheet, không khai remotePatterns được.
    <img
      src={src}
      alt={alt}
      width={640}
      height={360}
      loading="lazy"
      onError={() => setFailed(true)}
      className={cn('aspect-video w-full object-cover', className)}
    />
  );
}
