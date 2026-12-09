import type { KNOWN_DOMAINS, ScaleTier, SolutionDTO } from '@aih/contracts';

/** Sáu preset của Portfolio (R-32), theo thứ tự hiển thị. */
export const PORTFOLIO_PRESETS = [
  { value: 'all', label: 'Tất cả lĩnh vực' },
  { value: 'tourism', label: 'Tourism & Hospitality' },
  { value: 'fnb', label: 'F&B' },
  { value: 'heritage', label: 'Museums / Heritage / Temples' },
  { value: 'scale', label: 'Theo quy mô' },
  { value: 'custom', label: 'Tùy chỉnh' },
] as const;

export type PresetKey = (typeof PORTFOLIO_PRESETS)[number]['value'];

/** Điều kiện lọc thật sự: preset "scale" phải kèm một quy mô, "custom" không lọc gì. */
export type PresetFilter = 'all' | (typeof KNOWN_DOMAINS)[number] | ScaleTier;

function matches(solution: SolutionDTO, filter: PresetFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'small' || filter === 'medium' || filter === 'large') return solution.scaleTier === filter;
  return solution.domain === filter;
}

export function idsForPreset(eligible: readonly SolutionDTO[], filter: PresetFilter): string[] {
  return eligible.flatMap((solution) => (matches(solution, filter) ? [solution.id] : []));
}

/** Giữ thứ tự in của người dùng; bỏ id không còn đủ điều kiện hoặc bị lặp. */
export function visibleSelection(selectedIds: readonly string[], eligible: readonly SolutionDTO[]): string[] {
  const eligibleIds = new Set(eligible.map((solution) => solution.id));
  return [...new Set(selectedIds)].filter((id) => eligibleIds.has(id));
}

/** Cùng tập bài (ids đã khử trùng). Không xét thứ tự: sắp lại không làm preset hết đúng. */
export function sameSelection(ids: readonly string[], expected: readonly string[]): boolean {
  const selected = new Set(ids);
  return selected.size === expected.length && expected.every((id) => selected.has(id));
}

export function toggleSelected(ids: readonly string[], id: string): string[] {
  return ids.includes(id) ? ids.filter((current) => current !== id) : [...ids, id];
}

/** Đổi chỗ với phần tử liền kề; ở biên hoặc id lạ thì trả bản sao không đổi. */
export function moveSelected(ids: readonly string[], id: string, offset: -1 | 1): string[] {
  const next = [...ids];
  const from = next.indexOf(id);
  const to = from + offset;
  if (from < 0 || to < 0 || to >= next.length) return next;
  next.splice(from, 1);
  next.splice(to, 0, id);
  return next;
}
