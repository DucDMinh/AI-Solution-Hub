import { VIETNAM_OFFSET_HOURS } from '../time/tz.ts';

/**
 * Lịch đồng bộ pg_cron (CR-028): đổi giờ Việt Nam ↔ biểu thức UTC `M H1[,H2,H3] * * *`.
 *
 * - VN = UTC+7, **không DST** → giờ UTC = (giờ VN − 7 + 24) % 24; phút dùng chung.
 * - `parseCronExpression` chỉ nhận đúng cấu trúc do `buildCronExpression` sinh ra;
 *   dạng khác trả `supported:false` thay vì đoán, để UI không hiển thị lịch sai.
 */

/** Lỗi nghiệp vụ do giá trị `times` không hợp lệ — tầng API bắt lại và trả 400 VALIDATION_ERROR. */
export class ScheduleValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ScheduleValidationError';
  }
}

/** `HH:mm` chặt: 2 chữ số, 00:00–23:59 (input từ `<input type="time">` cũng đúng dạng này). */
const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** Đúng dạng biểu thức mình sinh: phút (0–59), 1–3 giờ cách nhau dấu phẩy, sau đó là `* * *`. */
const OUR_CRON = /^(\d{1,2}) (\d{1,2}(?:,\d{1,2}){0,2}) \* \* \*$/;

/**
 * Dựng biểu thức cron UTC từ 1–3 mốc giờ VN.
 * Bắt buộc: đúng `HH:mm`, cùng một phút, không trùng, sắp tăng theo giờ.
 * VD: `['08:15','14:15','20:15']` → `'15 1,7,13 * * *'`.
 */
export function buildCronExpression(times: string[]): string {
  if (!Array.isArray(times) || times.length < 1 || times.length > 3) {
    throw new ScheduleValidationError('Phải có từ 1 đến 3 mốc giờ.');
  }

  const parsed: Array<{ hour: number; minute: number }> = [];
  const seen = new Set<string>();
  for (const value of times) {
    const match = HHMM.exec(value);
    if (!match) {
      throw new ScheduleValidationError(`Giờ không hợp lệ: "${value}" (cần dạng HH:mm từ 00:00 đến 23:59).`);
    }
    if (seen.has(value)) {
      throw new ScheduleValidationError(`Trùng mốc giờ: ${value}.`);
    }
    seen.add(value);
    parsed.push({ hour: Number(match[1]), minute: Number(match[2]) });
  }

  const minute = parsed[0].minute;
  if (parsed.some((time) => time.minute !== minute)) {
    throw new ScheduleValidationError('Các mốc phải dùng chung một phút.');
  }
  for (let i = 1; i < parsed.length; i++) {
    const previous = parsed[i - 1].hour * 60 + parsed[i - 1].minute;
    const current = parsed[i].hour * 60 + parsed[i].minute;
    if (current <= previous) {
      throw new ScheduleValidationError('Các mốc phải sắp tăng theo giờ.');
    }
  }

  const utcHours = parsed.map((time) => (time.hour - VIETNAM_OFFSET_HOURS + 24) % 24);
  return `${minute} ${utcHours.join(',')} * * *`;
}

export interface ParsedCronExpression {
  supported: boolean;
  /** Giờ VN tăng dần; rỗng khi `supported:false`. */
  times: string[];
}

/**
 * Parse biểu thức cron nhận được từ DB sang giờ VN.
 * Chỉ chấp nhận đúng dạng `M H1[,H2,H3] * * *` (1–3 giờ, phút 0–59, giờ 0–23);
 * dạng khác → `{ supported:false, times: [] }` — không đoán, không sửa.
 */
export function parseCronExpression(expression: string): ParsedCronExpression {
  const match = OUR_CRON.exec(expression);
  if (!match) return { supported: false, times: [] };

  const minute = Number(match[1]);
  if (minute > 59) return { supported: false, times: [] };

  const utcHours = match[2].split(',').map(Number);
  if (utcHours.some((hour) => hour > 23)) return { supported: false, times: [] };

  const times = utcHours
    .map((hour) => ({ hour: (hour + VIETNAM_OFFSET_HOURS) % 24, minute }))
    .sort((a, b) => a.hour - b.hour)
    .map((time) => `${String(time.hour).padStart(2, '0')}:${String(time.minute).padStart(2, '0')}`);

  // Chỉ coi là đọc được khi round-trip ra đúng biểu thức gốc: chặn dạng không canonical
  // (giờ UTC trùng như `1,1`, phút có số 0 đứng đầu…) để UI không hiện lịch mà lưu lại bị 400.
  try {
    if (buildCronExpression(times) !== expression) return { supported: false, times: [] };
  } catch {
    return { supported: false, times: [] };
  }
  return { supported: true, times };
}
