/**
 * Chuẩn hóa slug: lowercase, trim, thay các nhóm ký tự không alphanumeric bằng
 * một dấu '-', cắt dấu '-' ở đầu/cuối.
 *
 * Ví dụ: 'AI Solutions Hub' → 'ai-solutions-hub'.
 * Không chuyển đổi tiếng Việt (caller tự chuẩn hóa dấu trước nếu cần).
 */
export function normalizeSlug(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Kiểm tra giá trị có phải slug chuẩn (chữ cái/số, cách bằng dấu '-', không đầu/cuối '-').
 */
export function isValidSlug(value: string): boolean {
  return /^[a-z0-9]+(-[a-z0-9]+)*$/.test(value);
}
