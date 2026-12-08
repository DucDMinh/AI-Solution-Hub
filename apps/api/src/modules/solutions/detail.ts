import type { RawSolutionRow } from './list-query.ts';

export function navigation(rows: RawSolutionRow[], id: string): { previousId: string | null; nextId: string | null } {
  const index = rows.findIndex((row) => row.id === id);
  if (index < 0) return { previousId: null, nextId: null };
  return {
    previousId: index > 0 ? rows[index - 1]?.id ?? null : null,
    nextId: index < rows.length - 1 ? rows[index + 1]?.id ?? null : null,
  };
}
