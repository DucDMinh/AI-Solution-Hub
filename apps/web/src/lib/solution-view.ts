import type { SolutionDTO } from '@aih/contracts';

export const TECH_LABEL: Record<SolutionDTO['techType'], string> = { hybrid: 'Hybrid', software: 'Software' };

export const FEASIBILITY = {
  feasible: { label: 'Khả thi', variant: 'success' },
  pending: { label: 'Cần xem xét', variant: 'warn' },
  not_feasible: { label: 'Không khả thi', variant: 'danger' },
} as const;

export const STATUS = {
  new: { label: 'Mới', variant: 'info' },
  archive: { label: 'Lưu trữ', variant: 'outline' },
} as const;

export function splitPipe(value: string | undefined): string[] {
  return value ? value.split('|').map((item) => item.trim()).filter(Boolean) : [];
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
