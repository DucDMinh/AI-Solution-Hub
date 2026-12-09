import { describe, expect, it } from 'vitest';
import { clearedQuery, libraryQueryString, parseLibraryQuery, solutionsApiQueryString } from './library-query';
import { parseSources, safeHttpUrl, videoEmbed } from './solution-view';

describe('solution-view', () => {
  it.each([
    ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'youtube'],
    ['https://youtu.be/dQw4w9WgXcQ', 'youtube'],
    ['https://example.com/a.mp4', 'file'],
    ['https://evil.example/watch?v=dQw4w9WgXcQ', 'link'],
  ])('nhúng video %s → %s', (url, kind) => expect(videoEmbed(url).kind).toBe(kind));

  it('chặn URL không phải http(s)', () => {
    expect(safeHttpUrl('javascript:alert(1)')).toBeNull();
    expect(safeHttpUrl('data:text/html,x')).toBeNull();
    expect(safeHttpUrl('https://example.com/a')).toBe('https://example.com/a');
  });

  it('tách nguồn dạng tên::url', () => {
    expect(parseSources('A::https://example.com/a || B::javascript:alert(1)')).toEqual([
      { name: 'A', url: 'https://example.com/a' },
      { name: 'B', url: null },
    ]);
  });
});

describe('library-query', () => {
  it('mặc định ra chuỗi rỗng, giá trị lạ về newest', () => {
    expect(libraryQueryString(parseLibraryQuery({ sort: 'bogus' }))).toBe('');
  });

  it('giữ search + sort', () => {
    expect(libraryQueryString({ search: ' bàn ', sort: 'oldest', page: 1 })).toBe('?search=b%C3%A0n&sort=oldest');
  });

  it('nhóm enum nhận danh sách: bỏ từng giá trị lạ và trùng, giữ thứ tự phần hợp lệ', () => {
    const query = parseLibraryQuery({
      techType: 'software,web,hybrid',
      status: 'archive,archive',
      feasibility: ',pending,,feasible',
      scaleTier: 'xl,huge',
    });
    expect(query).toMatchObject({ techType: 'software,hybrid', status: 'archive', feasibility: 'pending,feasible' });
    expect(query.scaleTier).toBeUndefined();
    expect(solutionsApiQueryString(query)).toBe('techType=software%2Chybrid&status=archive&feasibility=pending%2Cfeasible&page=1&pageSize=24');
  });

  it('link cũ một giá trị giữ nguyên; shortlisted không nhận danh sách', () => {
    expect(libraryQueryString(parseLibraryQuery({ feasibility: 'feasible' }))).toBe('?feasibility=feasible');
    expect(parseLibraryQuery({ shortlisted: '1,true' }).shortlisted).toBeUndefined();
    expect(parseLibraryQuery({ shortlisted: 'true' }).shortlisted).toBe('1');
  });

  it('page không hợp lệ về 1; page > 1 lên URL và lên API kèm pageSize 24', () => {
    expect(parseLibraryQuery({}).page).toBe(1);
    expect(parseLibraryQuery({ page: '0' }).page).toBe(1);
    expect(parseLibraryQuery({ page: '-3' }).page).toBe(1);
    expect(parseLibraryQuery({ page: 'abc' }).page).toBe(1);
    expect(parseLibraryQuery({ page: '1.5' }).page).toBe(1);
    expect(parseLibraryQuery({ page: '999' }).page).toBe(999);
    expect(libraryQueryString(parseLibraryQuery({ page: '3' }))).toBe('?page=3');
    expect(solutionsApiQueryString(parseLibraryQuery({ page: '3' }))).toBe('page=3&pageSize=24');
    expect(solutionsApiQueryString(parseLibraryQuery({}))).toBe('page=1&pageSize=24');
  });

  it('link Chi tiết bỏ page nhưng giữ filter và khoảng ngày', () => {
    const query = parseLibraryQuery({ search: 'Huế', page: '4', updatedFrom: '2026-01-01', updatedTo: '2026-01-31' });
    expect(libraryQueryString(query, { includePage: false })).toBe('?search=Hu%E1%BA%BF&updatedFrom=2026-01-01&updatedTo=2026-01-31');
    expect(libraryQueryString(query)).toBe('?search=Hu%E1%BA%BF&updatedFrom=2026-01-01&updatedTo=2026-01-31&page=4');
    expect(solutionsApiQueryString(query)).toBe('search=Hu%E1%BA%BF&updatedFrom=2026-01-01&updatedTo=2026-01-31&page=4&pageSize=24');
  });

  it('ngày rác bị bỏ, ngày thật giữ nguyên', () => {
    expect(parseLibraryQuery({ updatedFrom: '2026-02-29' }).updatedFrom).toBeUndefined();
    expect(parseLibraryQuery({ updatedTo: '2026-13-01' }).updatedTo).toBeUndefined();
    expect(parseLibraryQuery({ updatedFrom: '01/01/2026' }).updatedFrom).toBeUndefined();
    expect(parseLibraryQuery({ updatedFrom: '' }).updatedFrom).toBeUndefined();
    expect(parseLibraryQuery({ updatedTo: '2028-02-29' }).updatedTo).toBe('2028-02-29');
    // Một đầu vẫn lọc được; ngày rác tự dựng tay cũng không lọt vào API.
    expect(libraryQueryString(parseLibraryQuery({ updatedFrom: '2026-01-01' }))).toBe('?updatedFrom=2026-01-01');
    expect(libraryQueryString({ search: '', sort: 'newest', page: 1, updatedFrom: 'nope' })).toBe('');
  });

  it('Xoá hết giữ sort, bỏ ngày và đưa về trang 1', () => {
    const query = parseLibraryQuery({ search: 'Huế', sort: 'oldest', page: '7', status: 'new', updatedTo: '2026-01-31' });
    expect(clearedQuery(query)).toEqual({ search: '', sort: 'oldest', page: 1 });
  });
});
