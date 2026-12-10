/**
 * Lưới của Sheets API (`spreadsheets.get` với includeGridData, CR-035): đổi sang mảng 2 chiều
 * cùng hình dạng `values.get` để parser cũ dùng lại. Thuần, không HTTP.
 * Link lấy từ công thức, vì `PLAIN_TEXT` không có trường `hyperlink` trong API.
 */

export interface SheetCell {
  formattedValue?: string;
  hyperlink?: string;
  userEnteredValue?: { formulaValue?: string };
  effectiveValue?: {
    numberValue?: number;
    stringValue?: string;
    boolValue?: boolean;
    errorValue?: unknown;
  };
  textFormatRuns?: { format?: { link?: { uri?: string } } }[];
  chipRuns?: { chip?: { richLinkProperties?: { uri?: string } } }[];
}

export interface SheetRowData {
  values?: SheetCell[];
}

/** Chỉ số i ứng với dòng i+1 trên Sheet, gồm cả header. */
export interface GridTable {
  values: unknown[][];
  text: string[][];
  links: (string | null)[][];
}

export function gridToTable(rowData: SheetRowData[]): GridTable {
  const rows = rowData.map((row) => row.values ?? []);
  return {
    values: rows.map((cells) => cells.map(valueOf)),
    text: rows.map((cells) => cells.map(textOf)),
    links: rows.map((cells) => cells.map(cellLink)),
  };
}

/** Giá trị theo kiểu; lỗi công thức và ô trống lấy chữ hiển thị. */
function valueOf(cell: SheetCell | undefined): unknown {
  const effective = cell?.effectiveValue;
  if (effective?.numberValue !== undefined) return effective.numberValue;
  if (effective?.stringValue !== undefined) return effective.stringValue;
  if (effective?.boolValue !== undefined) return effective.boolValue;
  return textOf(cell);
}

function textOf(cell: SheetCell | undefined): string {
  return cell?.formattedValue ?? '';
}

/**
 * URL của ô theo thứ tự ưu tiên: literal trong `=HYPERLINK`, `hyperlink`, rich-text, chip, URL viết thẳng.
 * Nguồn đầu tiên có giá trị quyết định; nếu nó không hợp lệ thì trả null, không rơi sang nguồn khác,
 * vì nguồn khác có thể là chữ hiển thị đã bị đổi so với URL thật của công thức.
 */
export function cellLink(cell: SheetCell | undefined): string | null {
  // Literal của công thức (kể cả rỗng) quyết định luôn: rỗng là null, không rơi sang nguồn khác.
  const literal = formulaLiteralUrl(cell);
  if (literal !== undefined) return safeHttpUrl(literal);
  const found = firstUri([
    cell?.hyperlink,
    firstUri(cell?.textFormatRuns?.map((run) => run.format?.link?.uri)),
    firstUri(cell?.chipRuns?.map((chip) => chip.chip?.richLinkProperties?.uri)),
    plainTextUrl(textOf(cell)),
  ]);
  return found === undefined ? null : safeHttpUrl(found);
}

function firstUri(candidates: (string | undefined)[] | undefined): string | undefined {
  return candidates?.find((uri) => uri !== undefined && uri.trim() !== '');
}

const HYPERLINK_CALL = /^=\s*HYPERLINK\s*\(\s*/i;
/** Chuỗi trong dấu nháy kép (sticky: phải khớp ngay vị trí lastIndex); `""` bên trong là một dấu nháy. */
const QUOTED_LITERAL = /"((?:[^"]|"")*)"/y;
/** Sau chuỗi phải là dấu ngăn đối số (`,` hoặc `;`) hoặc `)`; nếu không thì đối số không phải literal. */
const AFTER_LITERAL = /^\s*[,;)]/;

/** Chỉ đọc đối số đầu tiên khi nó là chuỗi literal; tham chiếu ô thì trả undefined. */
function formulaLiteralUrl(cell: SheetCell | undefined): string | undefined {
  const formula = cell?.userEnteredValue?.formulaValue;
  const call = formula ? HYPERLINK_CALL.exec(formula) : null;
  if (!formula || !call) return undefined;
  QUOTED_LITERAL.lastIndex = call[0].length;
  const literal = QUOTED_LITERAL.exec(formula);
  if (!literal || !AFTER_LITERAL.test(formula.slice(QUOTED_LITERAL.lastIndex))) return undefined;
  return (literal[1] ?? '').replaceAll('""', '"');
}

const PLAIN_TEXT_URL = /https?:\/\/\S+/i;

/** URL viết thẳng trong chữ: bỏ dấu câu dính cuối và ngoặc đóng không có cặp mở trong chính URL. */
function plainTextUrl(value: string): string | undefined {
  const match = PLAIN_TEXT_URL.exec(value)?.[0];
  return match === undefined ? undefined : trimTrailingPunctuation(match);
}

const TRAILING_PUNCTUATION = /[.,;:!?]+$/;

function trimTrailingPunctuation(url: string): string {
  let trimmed = url.replace(TRAILING_PUNCTUATION, '');
  while (hasUnmatchedCloser(trimmed)) {
    trimmed = trimmed.slice(0, -1).replace(TRAILING_PUNCTUATION, '');
  }
  return trimmed;
}

const CLOSER_TO_OPENER: Record<string, string> = { ')': '(', ']': '[' };

function hasUnmatchedCloser(url: string): boolean {
  const last = url.slice(-1);
  const opener = CLOSER_TO_OPENER[last];
  if (opener === undefined) return false;
  return url.split(last).length > url.split(opener).length;
}

/**
 * Chỉ nhận `http://` hoặc `https://` kèm host (không `https:x`, `https:/x`, `https:\\x`), không khoảng trắng
 * hay ký tự điều khiển, và `new URL()` phải parse được. Trả chuỗi gốc đã trim.
 */
const HTTP_PREFIX_WITH_HOST = /^https?:\/\/[^/\\]/i;

function safeHttpUrl(raw: string): string | null {
  const url = raw.trim();
  if (!HTTP_PREFIX_WITH_HOST.test(url) || /[\s\p{Cc}]/u.test(url)) return null;
  return isParsableUrl(url) ? url : null;
}

function isParsableUrl(url: string): boolean {
  try {
    return Boolean(new URL(url));
  } catch {
    return false;
  }
}
