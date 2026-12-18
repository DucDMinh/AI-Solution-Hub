import type { SolutionDTO } from '@aih/contracts';

export const TECH_LABEL: Record<SolutionDTO['techType'], string> = { hybrid: 'Kết hợp', software: 'Phần mềm' };

export const FEASIBILITY = {
  feasible: { label: 'Khả thi', variant: 'success' },
  pending: { label: 'Cần xem xét', variant: 'warn' },
  not_feasible: { label: 'Không khả thi', variant: 'danger' },
} as const;

export const SCALE_LABEL: Record<NonNullable<SolutionDTO['scaleTier']>, string> = { small: 'Nhỏ', medium: 'Vừa', large: 'Lớn' };

export const STATUS = {
  new: { label: 'Mới', variant: 'info-strong' },
  archive: { label: 'Lưu trữ', variant: 'outline' },
} as const;

export function splitPipe(value: string | undefined): string[] {
  return value ? value.split('|').map((item) => item.trim()).filter(Boolean) : [];
}

export function solutionTagSlugs(solution: Pick<SolutionDTO, 'tags' | 'customTags'>): string[] {
  return [...new Set([...splitPipe(solution.tags), ...splitPipe(solution.customTags)])];
}

/** Dữ liệu nguồn đến từ Sheet: chỉ cho phép http/https (chặn `javascript:`, `data:`). */
export function safeHttpUrl(value: string): string | null {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

export function imageUrls(solution: SolutionDTO): string[] {
  return splitPipe(solution.imageUrl).map(safeHttpUrl).filter((url): url is string => url !== null);
}

/** Ảnh tự lấy từ trang nguồn (CR-069): chỉ http/https, thiếu/không hợp lệ thì undefined. */
export function autoCoverImage(solution: Pick<SolutionDTO, 'autoCoverUrl'>): string | undefined {
  return solution.autoCoverUrl ? safeHttpUrl(solution.autoCoverUrl) ?? undefined : undefined;
}

/** Ảnh bìa dùng cho thẻ/danh sách/Xem nhanh/Chi tiết: Sheet luôn thắng, Sheet thiếu mới dùng ảnh tự lấy. */
export function coverImage(solution: SolutionDTO): string | undefined {
  return imageUrls(solution)[0] ?? autoCoverImage(solution);
}

/** Đang định dùng ảnh tự lấy làm bìa (Sheet không có ảnh hợp lệ); dùng để gắn nhãn "Ảnh từ nguồn". */
export function isAutoCover(solution: SolutionDTO): boolean {
  return imageUrls(solution).length === 0 && autoCoverImage(solution) !== undefined;
}

/** Ảnh thư viện Chi tiết: giữ nguyên danh sách ảnh Sheet (không trộn ảnh tự lấy); Sheet thiếu thì ảnh tự lấy làm ảnh duy nhất. */
export function galleryImages(solution: SolutionDTO): string[] {
  const sheet = imageUrls(solution);
  if (sheet.length > 0) return sheet;
  const auto = autoCoverImage(solution);
  return auto ? [auto] : [];
}

export type VideoEmbed = { kind: 'youtube' | 'file'; src: string } | { kind: 'link'; src: string };

function youtubeId(url: URL): string | null {
  const host = url.hostname.replace(/^(www|m)\./, '');
  let id: string | null | undefined = null;
  if (host === 'youtu.be') id = url.pathname.slice(1);
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    id = url.searchParams.get('v') ?? /^\/(?:embed|shorts|live)\/([^/]+)/.exec(url.pathname)?.[1];
  }
  return id && /^[\w-]{11}$/.test(id) ? id : null;
}

/** `href` đã qua safeHttpUrl. Không nhúng được thì giữ dạng link. */
export function videoEmbed(href: string): VideoEmbed {
  const url = new URL(href);
  const id = youtubeId(url);
  if (id) return { kind: 'youtube', src: `https://www.youtube-nocookie.com/embed/${id}` };
  return { kind: url.pathname.toLowerCase().endsWith('.mp4') ? 'file' : 'link', src: href };
}

export interface SourceLink {
  name: string;
  url: string | null;
}

/** Format API: `tên::url || tên::url`. */
export function parseSources(value: string | undefined): SourceLink[] {
  if (!value) return [];
  return value.split(' || ').filter(Boolean).map((entry) => {
    const separator = entry.indexOf('::');
    const name = separator >= 0 ? entry.slice(0, separator) : entry;
    const url = safeHttpUrl(separator >= 0 ? entry.slice(separator + 2) : entry);
    return { name, url };
  });
}
