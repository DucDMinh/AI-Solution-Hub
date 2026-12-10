// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { gridToTable, type SheetCell, type SheetRowData } from '../sheet/grid';
import {
  clusterKeyOf,
  hasValidClusterHeader,
  hasValidDealHeader,
  joinDigest,
  NEWS_DIGEST_DEFAULT_TABS,
  NEWS_DIGEST_RANGES,
  parseNewsClusters,
  parseNewsDeals,
} from '../sheet/news-digest';
import * as core from '../index';
import { CLUSTER_GRID, CLUSTER_HEADER, DEAL_GRID, DEAL_HEADER, DIGEST_DAY } from './news-digest-fixture';

const text = (value: string): SheetCell => ({ formattedValue: value, effectiveValue: { stringValue: value } });
const dateCell = (): SheetCell => ({ formattedValue: '09/12/2026', effectiveValue: { numberValue: DIGEST_DAY } });
const row = (...cells: SheetCell[]): SheetRowData => ({ values: cells });

/** Một dòng cụm hợp lệ, các ô sửa được qua tham số để test từng lỗi. */
function clusterRow(overrides: Partial<Record<'code' | 'date' | 'title', SheetCell>> = {}): SheetRowData {
  return row(
    overrides.code ?? text('Cum tin #1'),
    overrides.date ?? dateCell(),
    overrides.title ?? text('Tieu de'),
  );
}

/** Một dòng deal hợp lệ; các cột F–K mặc định là chữ rỗng để test sửa từng cột. */
function dealRow(overrides: Partial<Record<'code' | 'date' | 'group' | 'provider' | 'name', SheetCell>> = {}, tail: SheetCell[] = []): SheetRowData {
  return row(
    overrides.code ?? text('Cum tin #1'),
    overrides.date ?? dateCell(),
    overrides.group ?? text('Anh (API)'),
    overrides.provider ?? text('Nha A'),
    overrides.name ?? text('Deal A'),
    ...tail,
  );
}

describe('hằng số và header', () => {
  it('export đúng tên tab mặc định và range', () => {
    expect(NEWS_DIGEST_DEFAULT_TABS).toEqual({ cluster: 'Cum Tin Tong Hop', deal: 'Deal Giam Gia Chi Tiet' });
    expect(NEWS_DIGEST_RANGES).toEqual({ cluster: 'A:G', deal: 'A:K' });
  });

  it('nhận header đúng, kể cả có dấu và viết hoa', () => {
    expect(hasValidClusterHeader(CLUSTER_HEADER)).toBe(true);
    expect(hasValidClusterHeader(['Mã Cụm Tin', 'Ngày cập nhật', 'Tiêu đề Cụm Tin', 'Số deal trong cụm', 'Tổng quan Anh API', 'Tổng quan Chat & Sub', 'Bài Tổng Hợp Chi Tiết'])).toBe(true);
    expect(hasValidDealHeader(DEAL_HEADER)).toBe(true);
  });

  it('từ chối header thiếu cột, sai thứ tự hoặc không có', () => {
    expect(hasValidClusterHeader(CLUSTER_HEADER.slice(0, 6))).toBe(false);
    expect(hasValidClusterHeader([CLUSTER_HEADER[1], CLUSTER_HEADER[0], ...CLUSTER_HEADER.slice(2)])).toBe(false);
    expect(hasValidClusterHeader(undefined)).toBe(false);
    expect(hasValidDealHeader(DEAL_HEADER.slice(0, 10))).toBe(false);
    expect(hasValidDealHeader(undefined)).toBe(false);
  });

  it('khoá so khớp là mã đã bỏ dấu, chữ thường, gộp khoảng trắng', () => {
    expect(clusterKeyOf('Cụm tin #1')).toBe('cum tin #1');
    expect(clusterKeyOf('  CỤM   TÍN #1 ')).toBe('cum tin #1');
  });

  it('export qua entry @aih/core', () => {
    expect(core.parseNewsClusters).toBe(parseNewsClusters);
    expect(core.joinDigest).toBe(joinDigest);
    expect(core.cellLink).toBeTypeOf('function');
  });
});

describe('parseNewsClusters', () => {
  it('lấy đúng cụm theo số dòng thật, bỏ header và dòng trống, cột E–G tuỳ chọn', () => {
    const parsed = parseNewsClusters(gridToTable(CLUSTER_GRID));
    expect(parsed.rowErrors).toEqual([]);
    expect(parsed.totalRows).toBe(2);
    expect(parsed.rows).toEqual([
      {
        position: 2, clusterKey: 'cum tin #1', code: 'Cum tin #1', updatedOn: '2026-12-09', title: 'Tieu de 1',
        imageSummary: 'Tong quan anh 1', chatSummary: 'Tong quan chat 1', digest: 'Bai tong hop 1 https://ex.example/a',
      },
      {
        position: 4, clusterKey: 'cum tin #2', code: 'Cum tin #2', updatedOn: '2026-12-09', title: 'Tieu de 2',
        imageSummary: 'Tong quan anh 2', chatSummary: '', digest: '',
      },
    ]);
  });

  it('báo lỗi dòng khi thiếu mã, ngày, tiêu đề hoặc ngày sai', () => {
    const table = gridToTable([
      { values: CLUSTER_HEADER.map(text) },
      clusterRow({ code: text('') }),
      clusterRow({ date: text('') }),
      clusterRow({ title: text('') }),
      clusterRow({ date: text('không phải ngày') }),
    ]);
    const parsed = parseNewsClusters(table);
    expect(parsed.rows).toEqual([]);
    expect(parsed.rowErrors).toEqual([
      { row: 2, reason: 'thiếu mã cụm (cột A)' },
      { row: 3, reason: 'thiếu ngày cập nhật (cột B)' },
      { row: 4, reason: 'thiếu tiêu đề (cột C)' },
      { row: 5, reason: 'ngày cập nhật không hợp lệ (cột B)' },
    ]);
    expect(parsed.totalRows).toBe(4);
  });

  it('dòng chỉ có cột D (công thức đếm kéo sẵn) là dòng trống: không lỗi, không tính totalRows', () => {
    const countOnly = row(text(''), text(''), text(''), text('2'), text(''), text(''), text(''));
    const parsed = parseNewsClusters(gridToTable([
      { values: CLUSTER_HEADER.map(text) },
      clusterRow(),
      countOnly,
    ]));
    expect(parsed.rows.map((cluster) => cluster.position)).toEqual([2]);
    expect(parsed.rowErrors).toEqual([]);
    expect(parsed.totalRows).toBe(1);
  });

  it('dòng có A trống nhưng B hoặc C có chữ vẫn là lỗi (không nhầm là dòng trống)', () => {
    const parsed = parseNewsClusters(gridToTable([
      { values: CLUSTER_HEADER.map(text) },
      row(text(''), dateCell(), text('Tieu de'), text('2')),
    ]));
    expect(parsed.rowErrors).toEqual([{ row: 2, reason: 'thiếu mã cụm (cột A)' }]);
    expect(parsed.totalRows).toBe(1);
  });

  it('trùng mã cụm (sau khi bỏ dấu) là lỗi dòng, giữ dòng đầu', () => {
    const parsed = parseNewsClusters(gridToTable([
      { values: CLUSTER_HEADER.map(text) },
      clusterRow(),
      clusterRow({ code: text('CỤM TÍN #1') }),
    ]));
    expect(parsed.rows.map((cluster) => cluster.position)).toEqual([2]);
    expect(parsed.rowErrors).toEqual([{ row: 3, reason: 'trùng mã cụm CỤM TÍN #1 (đã có ở dòng 2)' }]);
    expect(parsed.totalRows).toBe(2);
  });

  it('loại ký tự NUL khỏi chữ, giữ nguyên nội dung còn lại', () => {
    const parsed = parseNewsClusters(gridToTable([
      { values: CLUSTER_HEADER.map(text) },
      row(text('Cum tin #1'), dateCell(), text('Tieu\u0000 de'), text(''), text('Anh\u0000')),
    ]));
    expect(parsed.rows[0]).toMatchObject({ title: 'Tieu de', imageSummary: 'Anh' });
  });
});

describe('parseNewsDeals', () => {
  it('đọc đủ trường, giá và % giữ nguyên chữ, link lấy từ cột K', () => {
    const parsed = parseNewsDeals(gridToTable(DEAL_GRID));
    expect(parsed.rowErrors).toEqual([]);
    expect(parsed.totalRows).toBe(4);
    expect(parsed.rows[0]).toEqual({
      position: 2, clusterKey: 'cum tin #1', clusterCode: 'Cum tin #1', updatedOn: '2026-12-09', group: 'image',
      provider: 'Runware API', name: 'FLUX.2', originalPrice: '$0.0011', dealPrice: '0.11', saving: '50.0%',
      howTo: 'Cach nhan', conditions: 'Dieu kien', linkLabel: 'Runware', linkUrl: 'https://runware.ai/flux',
    });
  });

  it('lấy link từ hyperlink của ô, rich-text và URL viết thẳng; scheme lạ giữ deal với linkUrl null', () => {
    const parsed = parseNewsDeals(gridToTable(DEAL_GRID));
    expect(parsed.rows[1]).toMatchObject({ group: 'chat', linkUrl: 'https://kie.ai/deal' });
    expect(parsed.rows[2]).toMatchObject({ linkLabel: 'Bad', linkUrl: null });
    expect(parsed.rows[3]).toMatchObject({ linkUrl: 'https://groq.example/x' });
  });

  it('nhóm Chat & Sub map sang chat; nhóm lạ là lỗi dòng', () => {
    const parsed = parseNewsDeals(gridToTable([
      { values: DEAL_HEADER.map(text) },
      dealRow({ group: text('Chat & Sub') }),
      dealRow({ group: text('Khác') }),
      dealRow({ group: text('toString') }),
      dealRow({ group: text('') }),
    ]));
    expect(parsed.rows.map((deal) => deal.group)).toEqual(['chat']);
    expect(parsed.rowErrors).toEqual([
      { row: 3, reason: 'nhóm không hợp lệ (cột C)' },
      { row: 4, reason: 'nhóm không hợp lệ (cột C)' },
      { row: 5, reason: 'thiếu nhóm (cột C)' },
    ]);
  });

  it('báo lỗi dòng khi thiếu mã, ngày, nhà cung cấp hoặc tên deal', () => {
    const parsed = parseNewsDeals(gridToTable([
      { values: DEAL_HEADER.map(text) },
      dealRow({ code: text('') }),
      dealRow({ date: text('') }),
      dealRow({ provider: text('') }),
      dealRow({ name: text('') }),
    ]));
    expect(parsed.rowErrors.map((error) => error.reason)).toEqual([
      'thiếu mã cụm (cột A)', 'thiếu ngày cập nhật (cột B)', 'thiếu nhà cung cấp (cột D)', 'thiếu tên deal (cột E)',
    ]);
    expect(parsed.totalRows).toBe(4);
  });

  it('giữ nguyên chữ của giá và ưu đãi, không trim', () => {
    const parsed = parseNewsDeals(gridToTable([
      { values: DEAL_HEADER.map(text) },
      dealRow({}, [text('1,000.50 USD'), text('≈ 50%'), text(' 50% '), text(''), text(''), text('')]),
    ]));
    expect(parsed.rows[0]).toMatchObject({ originalPrice: '1,000.50 USD', dealPrice: '≈ 50%', saving: ' 50% ' });
  });
});

describe('joinDigest', () => {
  it('tách deal mồ côi thành lỗi dòng, giữ thứ tự dòng của deal hợp lệ', () => {
    const clusters = parseNewsClusters(gridToTable(CLUSTER_GRID)).rows;
    const deals = parseNewsDeals(gridToTable(DEAL_GRID)).rows;
    const joined = joinDigest(clusters, deals);
    expect(joined.deals.map((deal) => deal.position)).toEqual([2, 3, 4]);
    expect(joined.orphanErrors).toEqual([{ row: 5, reason: 'không tìm thấy cụm Cum tin #9' }]);
  });
});
