'use client';

import * as React from 'react';
import type { SolutionDTO } from '@aih/contracts';
import { coverImage, isAutoCover } from '@/lib/solution-view';
import { cn } from '@/lib/utils';

type CoverSubject = Pick<SolutionDTO, 'id' | 'title' | 'techType'>;
type PlaceholderSize = 'regular' | 'thumbnail' | 'row';

interface CoverPlaceholderProps {
  solution: CoverSubject;
  size?: PlaceholderSize;
  className?: string;
}

export function CoverPlaceholder({ solution, size = 'regular', className }: CoverPlaceholderProps) {
  const initials = solution.title.trim().split(/\s+/, 3).map((word) => Array.from(word)[0]).join('').toLocaleUpperCase('vi');
  return (
    <div
      role="img"
      aria-label={`Chưa có ảnh: ${solution.title}`}
      className={cn(
        'flex aspect-video w-full min-w-0 flex-col items-center justify-center overflow-hidden text-center',
        solution.techType === 'hybrid' ? 'bg-nav-active text-nav-ink' : 'bg-lav-2 text-brand-ink',
        size === 'row' && 'justify-end pb-0.5',
        className,
      )}
    >
      <div aria-hidden="true" className={cn('w-full min-w-0', size === 'regular' ? 'px-14' : 'px-1')}>
        <span className={cn('block font-bold', size === 'regular' ? 'text-xl leading-tight' : 'text-xs leading-tight')}>{initials}</span>
        <span className={cn('block whitespace-nowrap', size === 'regular' ? 'mt-0.5 text-xs' : 'text-[0.5625rem] leading-tight')}>
          Chưa có ảnh
        </span>
      </div>
    </div>
  );
}

interface CoverImageProps {
  solution: CoverSubject;
  src: string | undefined;
  alt?: string;
  className?: string;
  placeholderSize?: PlaceholderSize;
  onLoad?: () => void;
  onError?: () => void;
}

export function CoverImage(props: CoverImageProps) {
  return <CoverImageContent key={JSON.stringify([props.solution.id, props.src])} {...props} />;
}

function CoverImageContent({ solution, src, alt = solution.title, className, placeholderSize, onLoad, onError }: CoverImageProps) {
  const [failed, setFailed] = React.useState(false);
  const checkLoadedImage = React.useCallback((image: HTMLImageElement | null) => {
    // Ảnh cache có thể đã tải xong trước khi React gắn handler.
    if (image?.complete && image.naturalWidth > 0) onLoad?.();
  }, [onLoad]);
  if (!src || failed) {
    return <CoverPlaceholder solution={solution} size={placeholderSize} />;
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- URL ảnh tuỳ ý từ Sheet, không khai remotePatterns được.
    <img
      ref={onLoad ? checkLoadedImage : undefined}
      src={src}
      alt={alt}
      width={640}
      height={360}
      loading="lazy"
      onLoad={onLoad}
      onError={() => {
        setFailed(true);
        onError?.();
      }}
      className={cn('aspect-video w-full object-cover', className)}
    />
  );
}

/** Nhãn "Ảnh từ nguồn" (CR-069): chồng trên khung ảnh, không chiếm chỗ nên không đẩy vỡ bố cục. */
function AutoCoverLabel() {
  return (
    <span className="pointer-events-none absolute top-2 left-2 max-w-[calc(100%-1rem)] truncate rounded-[var(--radius-pill)] bg-black/70 px-2.5 py-1 text-xs font-semibold text-white shadow-xs">
      Ảnh từ nguồn
    </span>
  );
}

interface AutoCoverProps {
  solution: SolutionDTO;
  className?: string;
  alt?: string;
  placeholderSize?: PlaceholderSize;
}

/**
 * Bìa Xem nhanh và đầu Chi tiết (CR-069): chọn ảnh Sheet trước, thiếu Sheet mới dùng ảnh tự lấy;
 * nhãn chỉ hiện sau khi ảnh tự lấy tải thành công và biến mất khi ảnh lỗi.
 * Container cha phải có `relative` để nhãn nằm gọn trong khung ảnh.
 */
export function AutoCover({ solution, className, alt, placeholderSize }: AutoCoverProps) {
  const src = coverImage(solution);
  // Ảnh đổi (Sheet vừa có dữ liệu, đổi bài) thì remount để nhãn bắt đầu lại từ chưa tải;
  // không dùng effect reset vì ảnh cache tải sẵn có thể bắn onLoad ngay khi gắn ref.
  return (
    <AutoCoverContent
      key={JSON.stringify([solution.id, src])}
      solution={solution}
      src={src}
      className={className}
      alt={alt}
      placeholderSize={placeholderSize}
    />
  );
}

function AutoCoverContent({ solution, src, className, alt, placeholderSize }: AutoCoverProps & { src: string | undefined }) {
  const auto = isAutoCover(solution);
  const [loaded, setLoaded] = React.useState(false);
  const markLoaded = React.useCallback(() => setLoaded(true), []);
  const markUnloaded = React.useCallback(() => setLoaded(false), []);
  return (
    <>
      <CoverImage
        solution={solution}
        src={src}
        alt={alt}
        className={className}
        placeholderSize={placeholderSize}
        onLoad={auto ? markLoaded : undefined}
        onError={markUnloaded}
      />
      {auto && loaded ? <AutoCoverLabel /> : null}
    </>
  );
}
