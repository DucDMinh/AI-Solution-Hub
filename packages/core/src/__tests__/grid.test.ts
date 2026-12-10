// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { cellLink, gridToTable, type SheetCell, type SheetRowData } from '../sheet/grid';
import { parseNewsRows } from '../sheet/news';
import { NEWS_CHAT_HEADER, NEWS_CHAT_ROWS, NEWS_IMAGE_HEADER, NEWS_IMAGE_ROWS } from './news-fixture';

/** Đổi mảng kiểu `values.get` thành rowData của `spreadsheets.get`: ô trống không có effectiveValue. */
function cellOf(value: unknown): SheetCell {
  if (typeof value === 'number') return { effectiveValue: { numberValue: value } };
  if (typeof value === 'boolean') return { effectiveValue: { boolValue: value } };
  if (typeof value === 'string' && value !== '') return { effectiveValue: { stringValue: value } };
  return {};
}

function rowDataOf(rows: unknown[][]): SheetRowData[] {
  return rows.map((row) => ({ values: row.map(cellOf) }));
}

/** Ô công thức HYPERLINK; `hyperlink` bỏ qua khi cần mô phỏng PLAIN_TEXT (Sheets không trả trường này). */
function formulaCell(formulaValue: string, label: string, hyperlink?: string): SheetCell {
  return { formattedValue: label, effectiveValue: { stringValue: label }, userEnteredValue: { formulaValue }, hyperlink };
}

describe('gridToTable', () => {
  it('lấy giá trị theo kiểu, ô lỗi lấy formattedValue, ô và dòng thiếu thành rỗng', () => {
    const table = gridToTable([
      {
        values: [
          { effectiveValue: { numberValue: 0.5 }, formattedValue: '50.0%' },
          { effectiveValue: { stringValue: 'A' }, formattedValue: 'A' },
          { effectiveValue: { boolValue: true }, formattedValue: 'TRUE' },
          { effectiveValue: { errorValue: { type: 'REF' } }, formattedValue: '#REF!' },
          {},
        ],
      },
      {},
    ]);
    expect(table.values).toEqual([[0.5, 'A', true, '#REF!', ''], []]);
    expect(table.text).toEqual([['50.0%', 'A', 'TRUE', '#REF!', ''], []]);
    expect(table.links).toEqual([[null, null, null, null, null], []]);
  });

  it('giữ dòng trống ở giữa để chỉ số i ứng với dòng i+1', () => {
    const table = gridToTable([{ values: [{ effectiveValue: { stringValue: 'H' } }] }, {}, { values: [{ effectiveValue: { stringValue: 'X' } }] }]);
    expect(table.values).toEqual([['H'], [], ['X']]);
    expect(table.links[2]).toEqual([null]);
  });

  it.each([
    ['ảnh', NEWS_IMAGE_HEADER, NEWS_IMAGE_ROWS, 'image' as const],
    ['chat', NEWS_CHAT_HEADER, NEWS_CHAT_ROWS, 'chat' as const],
  ])('cho cùng kết quả parseNewsRows như values.get của tab %s (có dòng trống giữa và ô cuối bị lược)', (_label, header, rows, group) => {
    // Dòng đầu bị cắt còn 7 ô: mất offer/note/source, phải thành chuỗi rỗng cả hai phía.
    const truncated = (rows[0] ?? []).slice(0, 7);
    const valuesGet: unknown[][] = [header, truncated, ...rows.slice(1, 2), [], ...rows.slice(2)];
    const table = gridToTable(rowDataOf(valuesGet));
    expect(table.values).toEqual(valuesGet);
    const parsed = parseNewsRows(group, table.values.slice(1));
    expect(parsed).toEqual(parseNewsRows(group, valuesGet.slice(1)));
    expect(parsed.rows[0]).toMatchObject({ note: '', source: '' });
  });
});

describe('cellLink', () => {
  it('đọc URL của =HYPERLINK PLAIN_TEXT (không có trường hyperlink)', () => {
    expect(cellLink(formulaCell('=HYPERLINK("https://runware.ai/flux", "Runware")', 'Runware'))).toBe('https://runware.ai/flux');
  });

  it('dùng hyperlink của ô khi không có URL literal trong công thức', () => {
    expect(cellLink({ hyperlink: 'https://kie.ai/deal', formattedValue: 'Kie' })).toBe('https://kie.ai/deal');
  });

  it('ưu tiên URL literal của công thức hơn hyperlink', () => {
    expect(cellLink(formulaCell('=HYPERLINK("https://a.example/1", "x")', 'x', 'https://b.example/2'))).toBe('https://a.example/1');
  });

  it('nhận dấu ngăn ; và dấu nháy kép bên trong URL', () => {
    expect(cellLink(formulaCell('=HYPERLINK("https://a.example/?q=""x""";"nhãn")', 'nhãn'))).toBe('https://a.example/?q="x"');
  });

  it('HYPERLINK tham chiếu ô (không literal) rơi về hyperlink', () => {
    expect(cellLink(formulaCell('=HYPERLINK(A1, "nhãn")', 'nhãn', 'https://c.example/3'))).toBe('https://c.example/3');
  });

  it('đọc URL của rich-text link, chip và URL viết thẳng trong chữ', () => {
    expect(cellLink({ formattedValue: 'Nguon', textFormatRuns: [{}, { format: { link: { uri: 'https://d.example' } } }] })).toBe('https://d.example');
    expect(cellLink({ formattedValue: 'Nguon', chipRuns: [{ chip: { richLinkProperties: { uri: 'https://e.example' } } }] })).toBe('https://e.example');
    expect(cellLink({ formattedValue: 'Xem https://f.example/p ngay' })).toBe('https://f.example/p');
  });

  it.each([
    ['javascript:', '=HYPERLINK("javascript:alert(1)", "x")'],
    ['data:', '=HYPERLINK("data:text/html,<b>x</b>", "x")'],
    ['mailto:', '=HYPERLINK("mailto:a@example.com", "x")'],
    ['URL tương đối', '=HYPERLINK("/noi-bo/trang", "x")'],
  ])('scheme không cho phép (%s) trả null và không rơi sang nguồn khác', (_label, formulaValue) => {
    expect(cellLink(formulaCell(formulaValue, 'x', 'https://ok.example/x'))).toBeNull();
  });

  it('URL có khoảng trắng hoặc ký tự điều khiển trả null', () => {
    expect(cellLink({ hyperlink: 'https://a.example/x y' })).toBeNull();
    expect(cellLink({ hyperlink: 'https://a.example/\u0000x' })).toBeNull();
  });

  it('ô trống hoặc không có URL trả null', () => {
    expect(cellLink(undefined)).toBeNull();
    expect(cellLink({ formattedValue: 'chỉ chữ' })).toBeNull();
  });

  it.each([
    ['thiếu //', 'https:noi-bo'],
    ['một gạch chéo', 'https:/noi-bo/trang'],
    ['gạch ngược', 'https:\\\\x'],
    ['// rồi gạch chéo', 'https:///x'],
  ])('chỉ chấp nhận dạng http(s)://<host> — %s trả null', (_label, url) => {
    expect(cellLink({ hyperlink: url })).toBeNull();
  });

  it('chấp nhận scheme viết hoa khi có // và host', () => {
    expect(cellLink({ hyperlink: 'HTTPS://a.example/x' })).toBe('HTTPS://a.example/x');
  });

  it.each([
    ['dấu chấm cuối', 'Xem HTTPS://f.example/p.', 'HTTPS://f.example/p'],
    ['dấu phẩy và chấm phẩy', 'Nguồn https://f.example/p,', 'https://f.example/p'],
    ['dấu hai chấm, chấm than, chấm hỏi', 'Link https://f.example/p?!:', 'https://f.example/p'],
    ['ngoặc đơn không có cặp mở', '(xem https://f.example/p)', 'https://f.example/p'],
    ['ngoặc vuông không có cặp mở', '[https://f.example/p]', 'https://f.example/p'],
    ['ngoặc đơn có cặp trong URL giữ nguyên', 'Xem https://en.example/Foo_(bar).', 'https://en.example/Foo_(bar)'],
  ])('URL viết thẳng trong chữ: bỏ dấu câu dính cuối (%s)', (_label, value, expected) => {
    expect(cellLink({ formattedValue: value })).toBe(expected);
  });

  it('URL viết thẳng nhận cả HTTPS:// viết hoa', () => {
    expect(cellLink({ formattedValue: 'Xem HTTPS://g.example/x' })).toBe('HTTPS://g.example/x');
  });

  it('=HYPERLINK có literal rỗng trả null, không rơi sang hyperlink', () => {
    expect(cellLink(formulaCell('=HYPERLINK("", "x")', 'x', 'https://ok.example/x'))).toBeNull();
  });

  it('=HYPERLINK nối chuỗi hoặc tham chiếu ô (không phải literal) vẫn rơi về hyperlink', () => {
    expect(cellLink(formulaCell('=HYPERLINK("https://a.example/"&A1, "x")', 'x', 'https://c.example/3'))).toBe('https://c.example/3');
    expect(cellLink(formulaCell('=HYPERLINK(A1&"", "x")', 'x', 'https://c.example/4'))).toBe('https://c.example/4');
  });
});
