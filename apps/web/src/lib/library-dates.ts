/** Helper ngày lịch giờ Việt Nam cho bộ lọc khoảng ngày (CR-033): tách khỏi library-query để giữ file dưới 300 dòng. */

/** `YYYY-MM-DD` đúng ngày lịch thật (30/02 → bỏ) — API trả 400 nên web loại trước khi gửi. */
export function calendarDate(raw: string | string[] | undefined): string | undefined {
  if (typeof raw !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return undefined;
  const [year, month, day] = raw.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  const isReal =
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return isReal ? raw : undefined;
}

/** Định dạng ngày lịch `Asia/Ho_Chi_Minh`; tạo một lần vì `new Intl.DateTimeFormat` tốn kém. */
const VIETNAM_DATE_FORMAT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/**
 * Hôm nay theo ngày lịch giờ Việt Nam → `YYYY-MM-DD` (CR-033).
 * Dùng `formatToParts` thay vì cắt `toISOString()` vì mốc UTC có thể lệch ngày so với VN.
 */
export function todayInVietnam(now: Date = new Date()): string {
  const parts = VIETNAM_DATE_FORMAT.formatToParts(now);
  const value = (type: 'year' | 'month' | 'day') => parts.find((part) => part.type === type)?.value ?? '';
  return `${value('year')}-${value('month')}-${value('day')}`;
}

/**
 * Chuẩn hoá khoảng ngày (CR-033): bỏ đầu ở tương lai so với `today`;
 * khi còn cả hai mà `from` sau `to` thì bỏ `to`, giữ `from`. Trả object chỉ có key còn giá trị.
 */
export function normalizeDateRange(
  from?: string,
  to?: string,
  today: string = todayInVietnam(),
): { updatedFrom?: string; updatedTo?: string } {
  const keptFrom = from && from <= today ? from : undefined;
  const keptTo = to && to <= today ? to : undefined;
  if (keptFrom && keptTo && keptFrom > keptTo) return { updatedFrom: keptFrom };
  const range: { updatedFrom?: string; updatedTo?: string } = {};
  if (keptFrom) range.updatedFrom = keptFrom;
  if (keptTo) range.updatedTo = keptTo;
  return range;
}
