// @vitest-environment node
// Chuẩn hoá sources_json (dữ liệu Sheet "Tên::URL" và bản ghi cũ dạng object) thành danh sách nguồn.
import { describe, expect, it } from 'vitest';
import { normalizeSources } from '../modules/solutions/auto-cover/sources.ts';

describe('normalizeSources', () => {
  it('dạng Sheet "Tên::URL" tách đúng tên và URL, giữ thứ tự', () => {
    expect(normalizeSources([
      'Trang chủ::https://a.test/page',
      'Bài viết::https://b.test/post',
    ])).toEqual([
      { name: 'Trang chủ', url: 'https://a.test/page' },
      { name: 'Bài viết', url: 'https://b.test/post' },
    ]);
  });

  it('dữ liệu cũ dạng object {name,url} và {title,href}', () => {
    expect(normalizeSources([
      { name: 'Trang chủ', url: 'https://a.test/' },
      { title: 'Bài báo', href: 'https://b.test/x' },
      { label: 'Gốc', link: 'https://c.test/y' },
    ])).toEqual([
      { name: 'Trang chủ', url: 'https://a.test/' },
      { name: 'Bài báo', url: 'https://b.test/x' },
      { name: 'Gốc', url: 'https://c.test/y' },
    ]);
  });

  it('chuỗi một nguồn (không có ||) và chuỗi rỗng', () => {
    expect(normalizeSources('Tên::https://a.test/x')).toEqual([{ name: 'Tên', url: 'https://a.test/x' }]);
    expect(normalizeSources('https://a.test/x')).toEqual([{ name: '', url: 'https://a.test/x' }]);
    expect(normalizeSources('')).toEqual([]);
    expect(normalizeSources(null)).toEqual([]);
    expect(normalizeSources(undefined)).toEqual([]);
    expect(normalizeSources([])).toEqual([]);
  });

  it('bỏ URL không phải http/https, phần tử rác và URL trùng', () => {
    expect(normalizeSources([
      'javascript:alert(1)',
      'ftp://a.test/x',
      { name: 'Thiếu url', title: 'Không url' },
      'Tốt::https://a.test/ok',
      'Trùng::https://a.test/ok',
      { url: '   ' },
      42,
    ])).toEqual([{ name: 'Tốt', url: 'https://a.test/ok' }]);
  });

  it('chuỗi nhiều nguồn phân cách || như serializer sources', () => {
    expect(normalizeSources('A::https://a.test/1 || B::https://b.test/2')).toEqual([
      { name: 'A', url: 'https://a.test/1' },
      { name: 'B', url: 'https://b.test/2' },
    ]);
  });

  it('tên "::" nằm trong URL không bị cắt sai (chỉ cắt lần đầu)', () => {
    expect(normalizeSources('Trang::https://a.test/x?next=https://b.test/y'))
      .toEqual([{ name: 'Trang', url: 'https://a.test/x?next=https://b.test/y' }]);
  });
});
