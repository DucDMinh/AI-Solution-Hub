export interface SolutionRow {
  sheet_updated_at: string;
  added_date: string;
  id: string;
}

export type SortDirection = 'asc' | 'desc';

function compareBySheetUpdatedAt(a: SolutionRow, b: SolutionRow): number {
  return b.sheet_updated_at.localeCompare(a.sheet_updated_at); // desc: mới nhất trước
}

function compareByAddedDate(a: SolutionRow, b: SolutionRow): number {
  return b.added_date.localeCompare(a.added_date); // desc
}

function compareById(a: SolutionRow, b: SolutionRow): number {
  return a.id.localeCompare(b.id); // asc: ổn định cho pagination previous/next
}

/**
 * Comparator mặc định: sheet_updated_at (desc) → added_date (desc) → id (asc).
 * Theo SPEC §13 sort mặc định và API_SPEC §5 tie-break để previous/next ổn định.
 */
export function compareSolutions(a: SolutionRow, b: SolutionRow): number {
  let c = compareBySheetUpdatedAt(a, b);
  if (c !== 0) return c;
  c = compareByAddedDate(a, b);
  if (c !== 0) return c;
  return compareById(a, b);
}

/**
 * Tạo comparator theo hướng sort. id luôn được tie-break asc để ổn định
 * bất kì hướng sort nào.
 */
export function makeSolutionComparator(
  direction: SortDirection = 'desc',
): (a: SolutionRow, b: SolutionRow) => number {
  const sign = direction === 'desc' ? -1 : 1;
  return (a: SolutionRow, b: SolutionRow): number => {
    let c = sign * a.sheet_updated_at.localeCompare(b.sheet_updated_at);
    if (c !== 0) return c;
    c = sign * a.added_date.localeCompare(b.added_date);
    if (c !== 0) return c;
    return a.id.localeCompare(b.id);
  };
}

/**
 * Sắp xếp mảng solution theo comparator (không biến đổi mảng gốc).
 */
export function sortSolutions(
  rows: SolutionRow[],
  direction: SortDirection = 'desc',
): SolutionRow[] {
  return [...rows].sort(makeSolutionComparator(direction));
}
