/**
 * Sinh màu riêng cho thẻ (CR-058). Hàm thuần và xác định: cùng tập màu đã dùng luôn cho cùng một màu,
 * nên chạy lại backfill không làm đổi màu đã gán.
 */

/** Bảng màu cơ bản, dùng theo thứ tự trước khi xoay hue. Luôn là chữ thường `#rrggbb`. */
export const BASE_TAG_COLORS: readonly string[] = [
  '#1565c0', '#2e7d32', '#c62828', '#6a1b9a', '#ef6c00', '#00838f', '#ad1457', '#4e342e',
  '#37474f', '#558b2f', '#283593', '#d84315', '#00695c', '#f9a825', '#7b1fa2', '#388e3c',
];

/** Góc vàng (độ): các hue liên tiếp rải đều, không lặp theo chu kỳ ngắn. */
const GOLDEN_ANGLE_DEG = 137.50776405003785;
const LIGHTNESS_START = 32;
const LIGHTNESS_STEP = 12;
const LIGHTNESS_LEVELS = 4;
const SATURATION_START = 60;
const SATURATION_STEP = 10;
const SATURATION_LEVELS = 3;
/** Trần vòng lặp: lớn hơn số màu thẻ thực tế cần, để không treo khi tập đã dùng quá lớn. */
const MAX_HUE_CANDIDATES = 1 << 20;

/** Chuẩn hóa để so trùng không phân biệt hoa thường và khoảng trắng. */
export function normalizeTagColor(value: string): string {
  return value.trim().toLowerCase();
}

/**
 * Trả màu `#rrggbb` chữ thường chưa nằm trong `usedColors`. Bảng cơ bản trước, rồi xoay hue.
 * Ném lỗi (không lặp vô hạn) nếu đã dùng hết mọi ứng viên.
 */
export function nextUnusedTagColor(usedColors: Iterable<string>): string {
  const used = new Set<string>();
  for (const color of usedColors) used.add(normalizeTagColor(color));
  const base = BASE_TAG_COLORS.find((color) => !used.has(color));
  if (base) return base;
  for (let index = 0; index < MAX_HUE_CANDIDATES; index += 1) {
    const candidate = hueCandidateAt(index);
    if (!used.has(candidate)) return candidate;
  }
  throw new Error('Đã hết màu trống để gán cho thẻ.');
}

/** Ứng viên đã tính: mỗi lần gọi quét lại từ đầu, nên nhớ lại để không tính hsl lặp. */
const hueCandidates: string[] = [];

function hueCandidateAt(index: number): string {
  while (hueCandidates.length <= index) hueCandidates.push(buildHueCandidate(hueCandidates.length));
  return hueCandidates[index];
}

function buildHueCandidate(index: number): string {
  const hue = (index * GOLDEN_ANGLE_DEG) % 360;
  const lightness = LIGHTNESS_START + (index % LIGHTNESS_LEVELS) * LIGHTNESS_STEP;
  const saturation = SATURATION_START + (Math.floor(index / LIGHTNESS_LEVELS) % SATURATION_LEVELS) * SATURATION_STEP;
  return hslToHex(hue, saturation, lightness);
}

function hslToHex(hue: number, saturationPercent: number, lightnessPercent: number): string {
  const saturation = saturationPercent / 100;
  const lightness = lightnessPercent / 100;
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const secondary = chroma * (1 - Math.abs(((hue / 60) % 2) - 1));
  const offset = lightness - chroma / 2;
  const [red, green, blue] = sectorChannels(Math.floor(hue / 60), chroma, secondary);
  return `#${[red, green, blue].map((channel) => toHexByte(channel + offset)).join('')}`;
}

function sectorChannels(sector: number, chroma: number, secondary: number): [number, number, number] {
  switch (sector) {
    case 0: return [chroma, secondary, 0];
    case 1: return [secondary, chroma, 0];
    case 2: return [0, chroma, secondary];
    case 3: return [0, secondary, chroma];
    case 4: return [secondary, 0, chroma];
    default: return [chroma, 0, secondary];
  }
}

function toHexByte(unit: number): string {
  return Math.round(unit * 255).toString(16).padStart(2, '0');
}
