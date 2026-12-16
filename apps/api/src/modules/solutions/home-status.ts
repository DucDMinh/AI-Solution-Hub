export function homeStatus(row: { status: string; scrolled_at?: string | Date | null }): string {
  return row.scrolled_at ? 'archive' : row.status;
}
