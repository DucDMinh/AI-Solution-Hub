export const VIETNAM_TIMEZONE = 'Asia/Ho_Chi_Minh';
export const VIETNAM_OFFSET_HOURS = 7;

/**
 * Parse chuỗi timestamp thành Date (UTC).
 *
 * Quy tắc hiểu múi giờ (SPEC §13):
 * - Có offset ISO (vd "+07:00", "Z") → parse nguyên bản.
 * - Không offset (vd "2026-12-07 14:30:00") → hiểu là giờ Việt Nam (UTC+7),
 *   rồi đổi sang UTC.
 */
export function parseVietnamTimestamp(value: string): Date {
  const iso = new Date(value);
  if (!isNaN(iso.getTime()) && /[+-]\d{2}:\d{2}|Z$/i.test(value)) {
    return iso;
  }

  const m = value.match(
    // Giờ/phút/giây 1–2 chữ số; range chặt do caller (parse.ts) chặn trước.
    /^(\d{4})-(\d{2})-(\d{2})[ T](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?$/,
  );
  if (m) {
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    const h = Number(m[4]);
    const mi = Number(m[5]);
    const s = m[6] === undefined ? 0 : Number(m[6]);
    // Date.UTC coi tham số là UTC; trừ 7h để mô phỏng giờ Việt Nam → UTC.
    return new Date(Date.UTC(y, mo - 1, d, h - VIETNAM_OFFSET_HOURS, mi, s));
  }

  const fallback = new Date(value);
  if (!isNaN(fallback.getTime())) return fallback;
  throw new Error(`Invalid timestamp: ${value}`);
}

/**
 * Kiểm tra chuỗi có phải định dạng hiển thị không offset (YYYY-MM-DD HH:mm:ss) hay không.
 */
export function isVietnamLocalDisplay(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}$/.test(value);
}
