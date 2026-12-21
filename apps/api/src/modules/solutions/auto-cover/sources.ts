// Chuẩn hoá `sources_json` thành danh sách nguồn theo THỨ TỰ trên Sheet, tương thích cả dữ liệu
// cũ: chuỗi "Tên::URL" (đầu vào Sheet), object {name,url}/{title,href}/{label,link}, URL trần
// và chuỗi nhiều nguồn phân cách "||" (đúng dạng serializer `sources`).
export interface CoverSource {
  name: string;
  url: string;
}

const URL_PATTERN = /^https?:\/\/\S+$/i;

/** Chỉ nhận http/https không credentials; trả URL gốc đã trim (hotlink, không chuẩn hóa lệch ký tự). */
function httpUrl(value: string): string | null {
  const trimmed = value.trim();
  if (!URL_PATTERN.test(trimmed)) return null;
  try {
    const url = new URL(trimmed);
    if (url.username || url.password) return null;
  } catch {
    return null;
  }
  return trimmed;
}

function firstString(record: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim()) return value;
  }
  return null;
}

function toSource(entry: unknown): CoverSource | null {
  if (typeof entry === 'string') {
    const direct = httpUrl(entry);
    if (direct) return { name: '', url: direct };
    const separator = entry.indexOf('::');
    if (separator <= 0) return null;
    const url = httpUrl(entry.slice(separator + 2));
    return url ? { name: entry.slice(0, separator).trim(), url } : null;
  }
  if (entry && typeof entry === 'object') {
    const record = entry as Record<string, unknown>;
    const url = firstString(record, ['url', 'href', 'link']);
    if (!url) return null;
    const parsed = httpUrl(url);
    if (!parsed) return null;
    return { name: firstString(record, ['name', 'title', 'label']) ?? '', url: parsed };
  }
  return null;
}

function entriesOf(raw: unknown): unknown[] {
  if (Array.isArray(raw)) return raw;
  // Giá trị cũ có thể là một chuỗi: tách "||" rồi mới tách "::" từng phần.
  if (typeof raw === 'string') return raw.split('||');
  return [];
}

/** Giữ thứ tự nguồn, bỏ phần tử rác/URL không fetch được và URL trùng (lượt thử không lặp lại). */
export function normalizeSources(raw: unknown): CoverSource[] {
  const seen = new Set<string>();
  const sources: CoverSource[] = [];
  for (const entry of entriesOf(raw)) {
    const source = toSource(entry);
    if (!source || seen.has(source.url)) continue;
    seen.add(source.url);
    sources.push(source);
  }
  return sources;
}
