// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  hasValidNewsHeader,
  NEWS_COLUMN_COUNT,
  NEWS_DEFAULT_TABS,
  NEWS_GROUP_LABELS,
  NEWS_GROUPS,
  NEWS_RANGES,
  parseNewsRows,
} from '../sheet/news';
import * as core from '../index';
import { NEWS_CHAT_HEADER, NEWS_CHAT_ROWS, NEWS_IMAGE_HEADER, NEWS_IMAGE_ROWS } from './news-fixture';

const IMAGE_ROW = [46365, 'Runware API', 'FLUX.2', 'API Pricing', 0.0011, 0.11, 'Re', 'Nhanh', 'Nguon A'];
const CHAT_ROW = [46365, 'Kie.ai', 'Claude', 'API Token', 1.6, 8, 9.6, 'Giam 60%', 'Luu y', 'Kie.ai'];

describe('hằng số nhóm Tin tức', () => {
  it('được export qua entry @aih/core', () => {
    expect(core.parseNewsRows).toBe(parseNewsRows);
    expect(core.hasValidNewsHeader).toBe(hasValidNewsHeader);
  });

  it('khai báo hai nhóm, nhãn, tên tab, số cột và range', () => {
    expect([...NEWS_GROUPS]).toEqual(['image', 'chat']);
    expect(NEWS_GROUP_LABELS).toEqual({ image: 'Model Ảnh', chat: 'Chat & Sub' });
    expect(NEWS_DEFAULT_TABS).toEqual({ image: 'Model Anh (API)', chat: 'Model Chat & Sub' });
    expect(NEWS_COLUMN_COUNT).toEqual({ image: 9, chat: 10 });
    expect(NEWS_RANGES).toEqual({ image: 'A:I', chat: 'A:J' });
  });
});

describe('parseNewsRows với dữ liệu file Excel mẫu', () => {
  it('nhóm ảnh: 13 dòng hợp lệ, bỏ dòng Tổng cộng, 0 lỗi', () => {
    const parsed = parseNewsRows('image', NEWS_IMAGE_ROWS);
    expect(parsed.rowErrors).toEqual([]);
    expect(parsed.rows).toHaveLength(13);
    expect(parsed.totalRows).toBe(13);
    expect(parsed.rows[0]).toEqual({
      position: 2,
      updatedOn: '2026-12-09',
      provider: 'Runware (Startup / Secret Deal)',
      model: 'Tat ca model API',
      kind: 'Deal Credit',
      priceMain: '0',
      priceSecondary: null,
      costEstimate: 'N/A',
      offer: 'Tang toi $1,000 free API credits (Credit for Startups) hoac $500/thang',
      note: 'Can email cong ty / MVP thuc te',
      source: 'Credit for Startups',
    });
  });

  it('nhóm chat: 12 dòng hợp lệ, bỏ dòng Tổng cộng, 0 lỗi, ánh xạ cột E/F/G/H/I/J', () => {
    const parsed = parseNewsRows('chat', NEWS_CHAT_ROWS);
    expect(parsed.rowErrors).toEqual([]);
    expect(parsed.rows).toHaveLength(12);
    expect(parsed.totalRows).toBe(12);
    expect(parsed.rows[5]).toMatchObject({
      provider: 'Kie.ai', model: 'GPT-6.2 Sol', priceMain: '0.6', priceSecondary: '3', costEstimate: '3.6',
      offer: 'Giam 70% so voi gia goc ($2.00/$10.00)', note: '3rd party API, can nhac du lieu nhay cam', source: 'Kie.ai',
    });
  });

  it('giữ nguyên giá nhỏ 0.0011 (không dạng mũ, không làm tròn) và N/A', () => {
    const parsed = parseNewsRows('image', NEWS_IMAGE_ROWS);
    expect(parsed.rows[1]?.priceMain).toBe('0.0011');
    expect(parsed.rows[0]?.costEstimate).toBe('N/A');
    expect(parseNewsRows('image', [[...IMAGE_ROW.slice(0, 4), 0.0000001, 0.1, '', '', '']]).rows[0]?.priceMain).toBe('0.0000001');
  });

  it('position là số dòng thật trên Sheet (dòng 1 là header)', () => {
    const parsed = parseNewsRows('chat', NEWS_CHAT_ROWS);
    expect(parsed.rows.map((row) => row.position)).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
  });
});

describe('parseNewsRows — dòng bỏ qua', () => {
  it('bỏ dòng trống và dòng Tổng cộng ở bất kỳ vị trí nào, không tính vào totalRows', () => {
    const parsed = parseNewsRows('image', [
      IMAGE_ROW,
      [],
      ['', null, undefined, '   '],
      ['  TỔNG CỘNG ', 1],
      ['Tong cong'],
      IMAGE_ROW,
    ]);
    expect(parsed.rows.map((row) => row.position)).toEqual([2, 7]);
    expect(parsed.totalRows).toBe(2);
    expect(parsed.rowErrors).toEqual([]);
  });
});

describe('parseNewsRows — ngày', () => {
  const dateOf = (value: unknown) => parseNewsRows('image', [[value, ...IMAGE_ROW.slice(1)]]);

  it('nhận số serial, YYYY-MM-DD và D/M/YYYY (thứ tự ngày/tháng)', () => {
    expect(dateOf(46365).rows[0]?.updatedOn).toBe('2026-12-09');
    expect(dateOf(46365.75).rows[0]?.updatedOn).toBe('2026-12-09');
    expect(dateOf('2026-12-09').rows[0]?.updatedOn).toBe('2026-12-09');
    expect(dateOf('9/12/2026').rows[0]?.updatedOn).toBe('2026-12-09');
    expect(dateOf(' 09/01/2026 ').rows[0]?.updatedOn).toBe('2026-01-09');
  });

  it('ngày lịch không hợp lệ hoặc chữ lạ → rowError nêu cột, không chặn dòng khác', () => {
    const parsed = parseNewsRows('image', [
      ['31/02/2026', ...IMAGE_ROW.slice(1)],
      ['hôm qua', ...IMAGE_ROW.slice(1)],
      ['2026-13-01', ...IMAGE_ROW.slice(1)],
      [0, ...IMAGE_ROW.slice(1)],
      [-5, ...IMAGE_ROW.slice(1)],
      [3_000_000, ...IMAGE_ROW.slice(1)],
      IMAGE_ROW,
    ]);
    expect(parsed.rows).toHaveLength(1);
    expect(parsed.totalRows).toBe(7);
    expect(parsed.rowErrors.map((error) => error.row)).toEqual([2, 3, 4, 5, 6, 7]);
    for (const error of parsed.rowErrors) expect(error.reason).toBe('ngày cập nhật không hợp lệ (cột A)');
  });

  it('thiếu ngày → lỗi thiếu', () => {
    expect(dateOf('').rowErrors).toEqual([{ row: 2, reason: 'thiếu ngày cập nhật (cột A)' }]);
  });
});

describe('parseNewsRows — bắt buộc và giá', () => {
  it('thiếu nhà cung cấp / model / loại / giá chính → rowError nêu cột; dòng khác vẫn đi tiếp', () => {
    const parsed = parseNewsRows('image', [
      [46365, '', 'M', 'K', 1],
      [46365, 'P', '   ', 'K', 1],
      [46365, 'P', 'M', '', 1],
      [46365, 'P', 'M', 'K', ''],
      [46365, 'P', 'M', 'K', 1],
    ]);
    expect(parsed.rows.map((row) => row.position)).toEqual([6]);
    expect(parsed.rowErrors).toEqual([
      { row: 2, reason: 'thiếu nhà cung cấp (cột B)' },
      { row: 3, reason: 'thiếu model (cột C)' },
      { row: 4, reason: 'thiếu loại (cột D)' },
      { row: 5, reason: 'thiếu giá chính (cột E)' },
    ]);
  });

  it('giá: chuỗi số → canonical, N/A không phân biệt hoa thường, rỗng → null ở cột phụ', () => {
    const parsed = parseNewsRows('chat', [[46365, 'P', 'M', 'K', '0.0011', 'n/a', '', 'o', 'n', 's'], [46365, 'P', 'M', 'K', ' 007.50 ', '', 12, 'o', 'n', 's']]);
    expect(parsed.rowErrors).toEqual([]);
    expect(parsed.rows[0]).toMatchObject({ priceMain: '0.0011', priceSecondary: 'N/A', costEstimate: null });
    expect(parsed.rows[1]).toMatchObject({ priceMain: '7.5', priceSecondary: null, costEstimate: '12' });
  });

  it('giá chính N/A được nhận; chữ khác, NaN, Infinity, 1e3, 1,5 → lỗi giá không hợp lệ nêu cột', () => {
    expect(parseNewsRows('image', [[46365, 'P', 'M', 'K', 'N/A']]).rows[0]?.priceMain).toBe('N/A');
    const bad = ['abc', '1e3', '1,5', '$1', '.5', Number.NaN, Number.POSITIVE_INFINITY, true];
    const parsed = parseNewsRows('image', bad.map((value) => [46365, 'P', 'M', 'K', value]));
    expect(parsed.rows).toEqual([]);
    expect(parsed.rowErrors).toHaveLength(bad.length);
    for (const error of parsed.rowErrors) expect(error.reason).toBe('giá không hợp lệ (cột E)');
  });

  it('giá phụ lỗi nêu đúng cột F (chat) hoặc cột F của tab ảnh', () => {
    expect(parseNewsRows('chat', [[46365, 'P', 'M', 'K', 1, 'x']]).rowErrors).toEqual([{ row: 2, reason: 'giá không hợp lệ (cột F)' }]);
    expect(parseNewsRows('chat', [[46365, 'P', 'M', 'K', 1, 2, 'x']]).rowErrors).toEqual([{ row: 2, reason: 'giá không hợp lệ (cột G)' }]);
    expect(parseNewsRows('image', [[46365, 'P', 'M', 'K', 1, 'x']]).rowErrors).toEqual([{ row: 2, reason: 'giá không hợp lệ (cột F)' }]);
  });

  it('ô chữ lưu nguyên văn (giữ khoảng trắng), bỏ ký tự NUL, ô thiếu ở cuối dòng là chuỗi rỗng', () => {
    const parsed = parseNewsRows('image', [[46365, 'P', 'M', 'K', 1, 2, '  Ưu đãi \u0000 ', undefined]]);
    expect(parsed.rows[0]).toMatchObject({ offer: '  Ưu đãi  ', note: '', source: '' });
  });

  it('dòng chat không bị ảnh hưởng bởi số cột của nhóm ảnh', () => {
    const parsed = parseNewsRows('chat', [CHAT_ROW]);
    expect(parsed.rows[0]).toMatchObject({ priceMain: '1.6', priceSecondary: '8', costEstimate: '9.6', source: 'Kie.ai' });
    expect(parseNewsRows('image', [IMAGE_ROW]).rows[0]?.priceSecondary).toBeNull();
  });
});

describe('hasValidNewsHeader', () => {
  it('header Excel không dấu pass cho cả hai nhóm', () => {
    expect(hasValidNewsHeader('image', NEWS_IMAGE_HEADER)).toBe(true);
    expect(hasValidNewsHeader('chat', NEWS_CHAT_HEADER)).toBe(true);
  });

  it('header có dấu và hoa thường khác nhau vẫn pass', () => {
    expect(hasValidNewsHeader('image', [
      'Ngày cập nhật', 'Nhà cung cấp / Nền tảng', 'Model', 'Loại (Deal / API Pricing)', 'Đơn giá (USD/ảnh)',
      'Chi phí dự tính 100 ảnh (USD)', 'Ưu đãi / Giảm giá', 'Điều kiện & Lưu ý', 'Nguồn',
    ])).toBe(true);
    expect(hasValidNewsHeader('chat', [
      'NGÀY CẬP NHẬT', 'Nhà cung cấp / Gói', 'Model / Phạm vi', 'Loại (API Token / Subscription)',
      'Giá Input (/1M) hoặc Tháng (USD)', 'Giá Output (/1M) (USD)', 'Chi phí dự tính (1M In + 1M Out hoặc /Tháng)',
      'Ưu đãi / Giảm giá', 'Lưu ý & Rủi ro', ' Nguồn ',
    ])).toBe(true);
  });

  it('chữ Đ/đ được xử lý riêng vì NFD không tách', () => {
    const header = [...NEWS_IMAGE_HEADER];
    header[4] = 'ĐƠN GIÁ (USD/ảnh)';
    header[7] = 'ĐIỀU KIỆN & LƯU Ý';
    expect(hasValidNewsHeader('image', header)).toBe(true);
  });

  it('header thiếu cột, đảo cột, rỗng hoặc undefined → fail', () => {
    expect(hasValidNewsHeader('image', NEWS_IMAGE_HEADER.slice(0, 8))).toBe(false);
    expect(hasValidNewsHeader('chat', NEWS_CHAT_HEADER.slice(0, 9))).toBe(false);
    const swapped = [...NEWS_IMAGE_HEADER];
    [swapped[4], swapped[5]] = [swapped[5], swapped[4]];
    expect(hasValidNewsHeader('image', swapped)).toBe(false);
    expect(hasValidNewsHeader('image', [])).toBe(false);
    expect(hasValidNewsHeader('image', undefined)).toBe(false);
  });

  it('header của nhóm này không dùng được cho nhóm kia', () => {
    expect(hasValidNewsHeader('chat', NEWS_IMAGE_HEADER)).toBe(false);
    expect(hasValidNewsHeader('image', NEWS_CHAT_HEADER)).toBe(false);
  });
});
