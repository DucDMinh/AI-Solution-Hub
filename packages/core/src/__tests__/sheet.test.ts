// @vitest-environment node
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { hasValidHeader, isSheetErrorLiteral, parseSheetRows, SHEET_COLUMNS, SHEET_ERROR_LITERALS, slugifyVietnamese } from '../sheet/parse';

const DEFINITIONS = [
  { group_key: 'domain', slug: 'tourism', display_label: 'Tourism & Hospitality', aliases: ['du-lich'] },
  { group_key: 'device_tag', slug: 'camera', display_label: 'Camera AI', aliases: ['cctv'] },
];

function sheetRow(overrides: Partial<Record<(typeof SHEET_COLUMNS)[number], string>> = {}): string[] {
  const base: Record<string, string> = {
    id: 'a', title: 'T', domain: 'tourism', techType: 'software', status: 'new', addedDate: '2026-12-01',
    location: 'Huế', summary: 'S', software: 'AI', reason: 'R', impact: 'I', operationDetails: 'O',
    updatedAt: '2026-12-01 09:30', ...overrides,
  };
  return SHEET_COLUMNS.map((column) => base[column] ?? '');
}

describe('parseSheetRows', () => {
  it('ánh xạ domain/tag theo slug, label, alias và hiểu giờ không offset là giờ Việt Nam', () => {
    const parsed = parseSheetRows(
      [sheetRow({ domain: 'Tourism & Hospitality', tags: 'CCTV|Camera AI|Cảm biến' }), sheetRow({ id: 'b', domain: 'du-lich' })],
      DEFINITIONS,
    );
    expect(parsed.rowErrors).toEqual([]);
    expect(parsed.solutions.map((item) => item.domain)).toEqual(['tourism', 'tourism']);
    expect(parsed.solutions[0]?.tags).toEqual(['camera', 'cam-bien']);
    expect(parsed.solutions[0]?.sheetUpdatedAt.toISOString()).toBe('2026-12-01T02:30:00.000Z');
  });

  it('updatedAt giờ một chữ số parse PASS, giờ hai chữ số giữ nguyên — CR-014', () => {
    const parsed = parseSheetRows(
      [
        sheetRow({ id: 'h8', updatedAt: '2026-12-08 8:28' }),
        sheetRow({ id: 'h9', updatedAt: '2026-12-09 8:15' }),
        sheetRow({ id: 'pad', updatedAt: '2026-12-08 08:28' }),
      ],
      DEFINITIONS,
    );
    expect(parsed.rowErrors).toEqual([]);
    // 8:28 / 8:15 giờ Việt Nam = 01:28 / 01:15 UTC.
    expect(parsed.solutions.map((item) => item.sheetUpdatedAt.toISOString())).toEqual([
      '2026-12-08T01:28:00.000Z',
      '2026-12-09T01:15:00.000Z',
      '2026-12-08T01:28:00.000Z',
    ]);
  });

  it('giờ/phút ngoài range và ngày không tồn tại vẫn là row error — CR-014', () => {
    const parsed = parseSheetRows(
      [
        sheetRow({ updatedAt: '2026-12-08 24:00' }),
        sheetRow({ id: 'b', updatedAt: '2026-12-08 12:60' }),
        sheetRow({ id: 'c', updatedAt: '2026-02-30 8:28' }),
      ],
      DEFINITIONS,
    );
    expect(parsed.solutions).toEqual([]);
    expect(parsed.rowErrors.map((error) => error.row)).toEqual([2, 3, 4]);
    expect(parsed.rowErrors.every((error) => error.reason === 'updatedAt sai định dạng thời gian')).toBe(true);
  });

  it('domain lạ được slug hoá không dấu, tạo một definition với label gốc', () => {
    const parsed = parseSheetRows([sheetRow({ domain: 'Giáo dục Đào tạo' }), sheetRow({ id: 'b', domain: 'Giáo dục Đào tạo' })], DEFINITIONS);
    expect(parsed.newDomains).toEqual([{ slug: 'giao-duc-dao-tao', displayLabel: 'Giáo dục Đào tạo' }]);
    expect(slugifyVietnamese('a'.repeat(70), 64)).toHaveLength(64);
  });

  it('dòng lỗi trả số dòng + lý do, dòng khác vẫn đi tiếp, dòng trắng bỏ qua', () => {
    const parsed = parseSheetRows(
      [
        sheetRow({ techType: 'hybrid' }),
        [' ', '\t', ''],
        sheetRow({ id: 'ok' }),
        sheetRow({ id: 'ok' }),
        sheetRow({ id: 'c', domain: '***' }),
        sheetRow({ id: 'd', addedDate: '2026-02-30' }),
        sheetRow({ id: 'e', updatedAt: 'hôm qua' }),
        sheetRow({ id: 'f', sources: 'X::javascript:alert(1)' }),
      ],
      DEFINITIONS,
    );
    expect(parsed.solutions.map((item) => item.id)).toEqual(['ok']);
    expect(parsed.totalRows).toBe(7);
    expect(parsed.rowErrors.map((error) => error.row)).toEqual([2, 5, 6, 7, 8, 9]);
    expect(parsed.rowErrors[0]?.reason).toBe('thiếu hardware');
  });

  it.each(['2025', '2023-2025', '  2024 - nay  ', 'Q3/2024', '', '  '])(
    'giữ nguyên giá trị hiển thị của deployYear %j và các ô mô tả',
    (deployYear) => {
      const description = {
        title: `  ${'t'.repeat(260)}  `,
        location: `  ${'l'.repeat(260)}  `,
        summary: '  S  ',
        hardware: '  H  ',
        software: '  AI ',
        reason: ' R ',
        impact: ' I ',
        operationDetails: ' O ',
      };
      const metricsRaw = '  5 ms  |  |\t10 ms ';
      const parsed = parseSheetRows(
        [sheetRow({ ...description, deployYear, metrics: metricsRaw, id: ' a ', techType: ' hybrid ' })],
        DEFINITIONS,
      );
      expect(parsed.rowErrors).toEqual([]);
      expect(parsed.solutions[0]).toMatchObject({
        ...description, id: 'a', techType: 'hybrid', deployYear: deployYear || null,
        metricsRaw, metrics: ['5 ms', '10 ms'],
      });
    },
  );

  it('vẫn ghi nhận lỗi với mô tả bắt buộc chỉ có khoảng trắng', () => {
    const parsed = parseSheetRows([sheetRow({ title: ' \t ' })], DEFINITIONS);
    expect(parsed.rowErrors).toEqual([{ row: 2, reason: 'thiếu title' }]);
  });

  it('file mẫu khớp 21 cột và hai dòng ví dụ hợp lệ', () => {
    const lines = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../../../../docs/sheet-template.csv'), 'utf8').trim().split(/\r?\n/);
    const csv = lines.map((line) =>
      [...line.matchAll(/(?:^|,)("(?:[^"]|"")*"|[^,]*)/g)].map((match) => (match[1] ?? '').replace(/^"|"$/g, '')),
    );
    expect(csv[0]).toEqual([...SHEET_COLUMNS]);
    expect(hasValidHeader(csv[0])).toBe(true);
    expect(csv.every((cells) => cells.length === 21)).toBe(true);
    const parsed = parseSheetRows(csv.slice(1), DEFINITIONS);
    expect(parsed.rowErrors).toEqual([]);
    expect(parsed.solutions).toHaveLength(2);
  });
});

describe('literal lỗi công thức Google Sheets bị loại khỏi cột danh sách', () => {
  it('metrics tách sạch literal lỗi, metricsRaw giữ nguyên văn bản gốc', () => {
    const raw = '5 ms | #ERROR! | 10 ms';
    const parsed = parseSheetRows([sheetRow({ metrics: raw })], DEFINITIONS);
    expect(parsed.rowErrors).toEqual([]);
    expect(parsed.solutions[0]?.metrics).toEqual(['5 ms', '10 ms']);
    expect(parsed.solutions[0]?.metricsRaw).toBe(raw);
  });

  it('imageUrl/videoUrl trộn literal lỗi → giữ URL hợp lệ; toàn literal lỗi → mảng rỗng, không throw', () => {
    const mixed = parseSheetRows(
      [sheetRow({ imageUrl: 'https://x.example/a.png|#ERROR!', videoUrl: '#REF!|#VALUE!' })],
      DEFINITIONS,
    );
    expect(mixed.rowErrors).toEqual([]);
    expect(mixed.solutions[0]?.images).toEqual(['https://x.example/a.png']);
    expect(mixed.solutions[0]?.videos).toEqual([]);

    // Trước fix: `#ERROR!` fail httpUrl → cả dòng bị loại (row error), không phải mảng rỗng.
    const allErrors = parseSheetRows([sheetRow({ id: 'b', imageUrl: '#ERROR!', videoUrl: '#N/A' })], DEFINITIONS);
    expect(allErrors.rowErrors).toEqual([]);
    expect(allErrors.solutions).toHaveLength(1);
    expect(allErrors.solutions[0]?.images).toEqual([]);
    expect(allErrors.solutions[0]?.videos).toEqual([]);
  });

  it('tags qua tagSlugs cũng loại literal lỗi', () => {
    const parsed = parseSheetRows([sheetRow({ tags: 'camera|#ERROR!|#N/A' })], DEFINITIONS);
    expect(parsed.rowErrors).toEqual([]);
    expect(parsed.solutions[0]?.tags).toEqual(['camera']);
  });

  it('không cắt chuỗi hợp lệ chỉ chứa literal như một phần', () => {
    const parsed = parseSheetRows([sheetRow({ metrics: '#ERROR! rate 5% | 10 ms' })], DEFINITIONS);
    expect(parsed.rowErrors).toEqual([]);
    expect(parsed.solutions[0]?.metrics).toEqual(['#ERROR! rate 5%', '10 ms']);
  });
});

describe('isSheetErrorLiteral', () => {
  it('đúng 10 literal Sheets và khớp cả 10', () => {
    expect([...SHEET_ERROR_LITERALS]).toEqual([
      '#ERROR!', '#DIV/0!', '#N/A', '#NAME?', '#NULL!', '#NUM!', '#REF!', '#VALUE!', '#SPILL!', '#CALC!',
    ]);
    for (const literal of SHEET_ERROR_LITERALS) expect(isSheetErrorLiteral(literal), literal).toBe(true);
  });

  it('không phân biệt hoa/thường ở phần chữ', () => {
    expect(isSheetErrorLiteral('#error!')).toBe(true);
    expect(isSheetErrorLiteral('#Error!')).toBe(true);
    expect(isSheetErrorLiteral('  #n/a  ')).toBe(true);
    expect(isSheetErrorLiteral('#div/0!')).toBe(true);
  });

  it('chuỗi hợp lệ không phải literal bị loại', () => {
    expect(isSheetErrorLiteral('#ERROR! rate 5%')).toBe(false);
    expect(isSheetErrorLiteral('#N/A rate 5%')).toBe(false);
    expect(isSheetErrorLiteral('5 ms')).toBe(false);
    expect(isSheetErrorLiteral('')).toBe(false);
  });
});

describe('header 21 cột A–U (CR-013)', () => {
  it('đúng 21 cột A–U → hasValidHeader true và parse thành công', () => {
    expect(SHEET_COLUMNS).toHaveLength(21);
    expect(hasValidHeader([...SHEET_COLUMNS])).toBe(true);
    const parsed = parseSheetRows([sheetRow()], DEFINITIONS);
    expect(parsed.rowErrors).toEqual([]);
    expect(parsed.solutions).toHaveLength(1);
  });

  it('header sai một ô bất kỳ giữa A–U → fail-closed', () => {
    for (let index = 0; index < 21; index += 1) {
      const header: string[] = [...SHEET_COLUMNS];
      header[index] = `${header[index]}_sai`;
      expect(hasValidHeader(header), `ô ${index} (${SHEET_COLUMNS[index]})`).toBe(false);
    }
    // Thiếu cột cuối (U) cũng bị từ chối.
    expect(hasValidHeader([...SHEET_COLUMNS].slice(0, 20))).toBe(false);
  });

  it('dòng legacy 23 ô vẫn parse PASS, ô V/W bị bỏ qua', () => {
    const legacy = [...sheetRow(), '2026-12-01 10:00:00', 'sheet'];
    expect(legacy).toHaveLength(23);
    const parsed = parseSheetRows([legacy], DEFINITIONS);
    expect(parsed.rowErrors).toEqual([]);
    expect(parsed.solutions).toHaveLength(1);
    expect(parsed.solutions[0]).not.toHaveProperty('statusUpdatedAt');
    expect(parsed.solutions[0]).not.toHaveProperty('statusUpdatedBy');
  });
});
