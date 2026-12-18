import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  canonicalTabQuery, clearedQuery, detailApiQueryString, detailContextQueryString, homeTab, libraryQueryString, normalizeDateRange,
  parseLibraryQuery, PILL_FILTER_KEYS, readStoredPageSize, solutionsApiQueryString, tabFromUrl, todayInVietnam,
} from './library-query';
import { mockSolutions } from './solutions-fixture';
import { autoCoverImage, coverImage, galleryImages, imageUrls, isAutoCover, parseSources, safeHttpUrl, videoEmbed } from './solution-view';

// Giờ hệ thống chỉ mock trong vài test CR-033; trả lại đồng hồ thật cho các test khác.
afterEach(() => vi.useRealTimers());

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

  // CR-069 — chọn ảnh bìa: Sheet luôn thắng, thiếu mới dùng ảnh tự lấy.
  const base = mockSolutions[0];
  const sheet = 'https://sheet.example/anh.jpg';
  const auto = 'https://source.example/og.jpg';

  it('autoCoverUrl chỉ nhận http/https', () => {
    expect(autoCoverImage({ autoCoverUrl: auto })).toBe(auto);
    expect(autoCoverImage({ autoCoverUrl: 'javascript:alert(1)' })).toBeUndefined();
    expect(autoCoverImage({ autoCoverUrl: 'data:image/png;base64,AAAA' })).toBeUndefined();
    expect(autoCoverImage({})).toBeUndefined();
  });

  it('coverImage: Sheet thắng ảnh tự lấy; Sheet thiếu/rác mới dùng ảnh tự lấy; cả hai thiếu thì undefined', () => {
    expect(coverImage({ ...base, imageUrl: sheet, autoCoverUrl: auto })).toBe(sheet);
    expect(coverImage({ ...base, imageUrl: undefined, autoCoverUrl: auto })).toBe(auto);
    expect(coverImage({ ...base, imageUrl: 'javascript:alert(1)', autoCoverUrl: auto })).toBe(auto);
    expect(coverImage({ ...base, imageUrl: sheet, autoCoverUrl: 'javascript:alert(1)' })).toBe(sheet);
    expect(coverImage({ ...base, imageUrl: undefined, autoCoverUrl: undefined })).toBeUndefined();
    expect(coverImage({ ...base, imageUrl: undefined, autoCoverUrl: 'javascript:alert(1)' })).toBeUndefined();
  });

  it('isAutoCover đúng khi Sheet không có ảnh hợp lệ và có ảnh tự lấy dùng được', () => {
    expect(isAutoCover({ ...base, imageUrl: undefined, autoCoverUrl: auto })).toBe(true);
    expect(isAutoCover({ ...base, imageUrl: sheet, autoCoverUrl: auto })).toBe(false);
    expect(isAutoCover({ ...base, imageUrl: undefined, autoCoverUrl: undefined })).toBe(false);
    expect(isAutoCover({ ...base, imageUrl: undefined, autoCoverUrl: 'ftp://x/y' })).toBe(false);
  });

  it('galleryImages giữ nguyên danh sách Sheet, không trộn ảnh tự lấy; Sheet thiếu thì ảnh tự lấy làm ảnh duy nhất', () => {
    expect(galleryImages({ ...base, imageUrl: `${sheet}|https://sheet.example/anh2.jpg`, autoCoverUrl: auto })).toEqual([
      sheet,
      'https://sheet.example/anh2.jpg',
    ]);
    expect(galleryImages({ ...base, imageUrl: undefined, autoCoverUrl: auto })).toEqual([auto]);
    expect(galleryImages({ ...base, imageUrl: undefined, autoCoverUrl: undefined })).toEqual([]);
    expect(imageUrls({ ...base, imageUrl: undefined, autoCoverUrl: auto })).toEqual([]);
  });
});

describe('library-query', () => {
  it.each([
    ['', 'false'],
    ['read=1', 'true'],
    ['liked=1', null],
    ['shortlisted=1', null],
    ['liked=1&read=1', 'true'],
  ])('danh sách và Chi tiết dùng cùng phạm vi Đã đọc với %s', (url, expected) => {
    const query = parseLibraryQuery(Object.fromEntries(new URLSearchParams(url)));
    expect(new URLSearchParams(solutionsApiQueryString(query)).get('read')).toBe(expected);
    expect(new URLSearchParams(detailApiQueryString(libraryQueryString(query))).get('read')).toBe(expected);
  });
  it('mặc định ra chuỗi rỗng, giá trị lạ về newest', () => {
    expect(libraryQueryString(parseLibraryQuery({ sort: 'bogus' }))).toBe('');
  });

  it('giữ search + sort', () => {
    expect(libraryQueryString({ search: ' bàn ', sort: 'oldest', page: 1, pageSize: 10 })).toBe('?search=b%C3%A0n&sort=oldest');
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
    expect(solutionsApiQueryString(query)).toBe('techType=software%2Chybrid&feasibility=pending%2Cfeasible&page=1&pageSize=10&read=false&status=archive&home=1');
  });

  it('link cũ một giá trị giữ nguyên; shortlisted không nhận danh sách', () => {
    expect(libraryQueryString(parseLibraryQuery({ feasibility: 'feasible' }))).toBe('?feasibility=feasible');
    expect(parseLibraryQuery({ shortlisted: '1,true' }).shortlisted).toBeUndefined();
    expect(parseLibraryQuery({ shortlisted: 'true' }).shortlisted).toBe('1');
  });

  it('page không hợp lệ về 1; page > 1 lên URL và lên API kèm pageSize mặc định 10', () => {
    expect(parseLibraryQuery({}).page).toBe(1);
    expect(parseLibraryQuery({ page: '0' }).page).toBe(1);
    expect(parseLibraryQuery({ page: '-3' }).page).toBe(1);
    expect(parseLibraryQuery({ page: 'abc' }).page).toBe(1);
    expect(parseLibraryQuery({ page: '1.5' }).page).toBe(1);
    expect(parseLibraryQuery({ page: '999' }).page).toBe(999);
    expect(libraryQueryString(parseLibraryQuery({ page: '3' }))).toBe('?page=3');
    expect(solutionsApiQueryString(parseLibraryQuery({ page: '3' }))).toBe('page=3&pageSize=10&read=false&status=new&home=1');
    expect(solutionsApiQueryString(parseLibraryQuery({}))).toBe('page=1&pageSize=10&read=false&status=new&home=1');
  });

  it('pageSize URL hợp lệ 5/10/15/20/25/30; sai/rỗng/ngoài danh sách (7) về mặc định; parse không đọc localStorage (SSR-safe)', () => {
    window.localStorage.clear();
    for (const size of [5, 10, 15, 20, 25, 30]) {
      expect(parseLibraryQuery({ pageSize: String(size) }).pageSize).toBe(size);
    }
    expect(parseLibraryQuery({}).pageSize).toBe(10);
    expect(parseLibraryQuery({ pageSize: '4' }).pageSize).toBe(10);
    expect(parseLibraryQuery({ pageSize: '7' }).pageSize).toBe(10); // giá trị cũ của CR-029, nay ngoài danh sách
    expect(parseLibraryQuery({ pageSize: '9' }).pageSize).toBe(10);
    expect(parseLibraryQuery({ pageSize: '24' }).pageSize).toBe(10);
    expect(parseLibraryQuery({ pageSize: 'abc' }).pageSize).toBe(10);
    // Giá trị đã nhớ chỉ dùng ở client (readStoredPageSize), không ảnh hưởng parse thuần.
    window.localStorage.setItem('aih.libraryPageSize', '15');
    expect(parseLibraryQuery({}).pageSize).toBe(10);
    expect(readStoredPageSize()).toBe(15);
    expect(parseLibraryQuery({ pageSize: '20' }).pageSize).toBe(20);
    window.localStorage.setItem('aih.libraryPageSize', '7');
    expect(readStoredPageSize()).toBe(10);
    window.localStorage.setItem('aih.libraryPageSize', '24');
    expect(readStoredPageSize()).toBe(10);
    window.localStorage.clear();
  });

  it('libraryQueryString chỉ đưa pageSize khác mặc định; includePage:false bỏ cả page lẫn pageSize', () => {
    const base = { search: '', sort: 'newest' as const, page: 1, pageSize: 10 };
    expect(libraryQueryString(base)).toBe('');
    expect(libraryQueryString({ ...base, pageSize: 5 })).toBe('?pageSize=5');
    expect(libraryQueryString({ ...base, page: 3, pageSize: 15 })).toBe('?page=3&pageSize=15');
    expect(libraryQueryString({ ...base, page: 3, pageSize: 15 }, { includePage: false })).toBe('');
    expect(solutionsApiQueryString({ ...base, page: 2, pageSize: 5 })).toBe('page=2&pageSize=5&read=false&status=new&home=1');
  });

  it('link Chi tiết bỏ page và pageSize nhưng giữ filter và khoảng ngày', () => {
    const query = parseLibraryQuery({ search: 'Huế', page: '4', updatedFrom: '2026-01-01', updatedTo: '2026-01-31' });
    expect(libraryQueryString(query, { includePage: false })).toBe('?search=Hu%E1%BA%BF&updatedFrom=2026-01-01&updatedTo=2026-01-31');
    expect(libraryQueryString(query)).toBe('?search=Hu%E1%BA%BF&updatedFrom=2026-01-01&updatedTo=2026-01-31&page=4');
    expect(solutionsApiQueryString(query)).toBe('search=Hu%E1%BA%BF&updatedFrom=2026-01-01&updatedTo=2026-01-31&page=4&pageSize=10&read=false&status=new&home=1');
  });

  it('ngày rác bị bỏ, ngày thật giữ nguyên', () => {
    expect(parseLibraryQuery({ updatedFrom: '2026-02-29' }).updatedFrom).toBeUndefined();
    expect(parseLibraryQuery({ updatedTo: '2026-13-01' }).updatedTo).toBeUndefined();
    expect(parseLibraryQuery({ updatedFrom: '01/01/2026' }).updatedFrom).toBeUndefined();
    expect(parseLibraryQuery({ updatedFrom: '' }).updatedFrom).toBeUndefined();
    expect(parseLibraryQuery({ updatedTo: '2024-02-29' }).updatedTo).toBe('2024-02-29');
    // Một đầu vẫn lọc được; ngày rác tự dựng tay cũng không lọt vào API.
    expect(libraryQueryString(parseLibraryQuery({ updatedFrom: '2026-01-01' }))).toBe('?updatedFrom=2026-01-01');
    expect(libraryQueryString({ search: '', sort: 'newest', page: 1, pageSize: 10, updatedFrom: 'nope' })).toBe('');
  });

  it('ngày tương lai và khoảng ngược bị chuẩn hoá trước khi dùng (CR-033)', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-10T04:00:00Z')); // 11:00 giờ VN → hôm nay 2026-12-10
    expect(parseLibraryQuery({ updatedFrom: '2026-12-11' }).updatedFrom).toBeUndefined();
    expect(parseLibraryQuery({ updatedTo: '2026-12-10' }).updatedTo).toBe('2026-12-10');
    const reversed = parseLibraryQuery({ updatedFrom: '2026-12-05', updatedTo: '2026-12-01' });
    expect(reversed.updatedFrom).toBe('2026-12-05');
    expect(reversed.updatedTo).toBeUndefined();
  });

  it('Xoá hết giữ sort và số bài/trang, bỏ ngày và đưa về trang 1', () => {
    const query = parseLibraryQuery({ search: 'Huế', sort: 'oldest', page: '7', status: 'new', updatedTo: '2026-01-31', pageSize: '15' });
    expect(clearedQuery(query)).toEqual({ search: '', sort: 'oldest', page: 1, pageSize: 15 });
  });

  it('Xoá hết giữ tab Lưu trữ đang mở (CR-050)', () => {
    const query = parseLibraryQuery({ search: 'Huế', sort: 'oldest', status: 'archive', updatedTo: '2026-01-31' });
    expect(clearedQuery(query)).toEqual({ search: '', sort: 'oldest', page: 1, pageSize: 10, status: 'archive' });
  });
});

describe('tab Mới / Lưu trữ (CR-050)', () => {
  it.each([
    [{}, undefined],
    [{ status: 'new' }, undefined],
    [{ status: 'archive' }, 'archive'],
    [{ status: 'new,archive' }, undefined],
    [{ status: 'bogus,archive' }, undefined],
    [{ status: 'archive,archive' }, 'archive'],
    [{ status: 'draft' }, undefined],
    [{ status: 'archive', read: '1' }, undefined],
    [{ status: 'archive', liked: '1' }, undefined],
    [{ status: 'archive', shortlisted: '1' }, undefined],
  ])('parse %j → tab trạng thái %s', (params, expected) => {
    expect(parseLibraryQuery(params).status).toBe(expected);
  });

  it('URL trang chủ không ghi status cho tab Mới, ghi status=archive cho Lưu trữ', () => {
    expect(libraryQueryString(parseLibraryQuery({ status: 'new' }))).toBe('');
    expect(libraryQueryString(parseLibraryQuery({ status: 'archive', sort: 'oldest' }))).toBe('?sort=oldest&status=archive');
  });

  it('ba màn còn lại không ghi status ở URL và không gửi status lên API', () => {
    const merged = parseLibraryQuery({ read: '1', status: 'archive' });
    expect(libraryQueryString(merged)).toBe('?read=1');
    expect(solutionsApiQueryString(merged)).toBe('read=true&page=1&pageSize=10');
  });

  it('API trang chủ luôn gửi status theo tab', () => {
    expect(solutionsApiQueryString(parseLibraryQuery({}))).toBe('page=1&pageSize=10&read=false&status=new&home=1');
    expect(solutionsApiQueryString(parseLibraryQuery({ status: 'archive' }))).toBe('page=1&pageSize=10&read=false&status=archive&home=1');
  });

  it('đếm tab không mở: pageSize=1 giữ tìm kiếm và bộ lọc, đổi tab', () => {
    const query = parseLibraryQuery({ search: 'Huế', techType: 'software', status: 'archive', page: '4' });
    expect(solutionsApiQueryString({ ...query, status: 'new', page: 1, pageSize: 1 }))
      .toBe('search=Hu%E1%BA%BF&techType=software&page=1&pageSize=1&read=false&status=new&home=1');
  });

  it('đổi tab hoặc bộ lọc giữ tab; bật rồi tắt Đã chọn từ Lưu trữ về tab Mới', () => {
    const onArchive = parseLibraryQuery({ status: 'archive' });
    expect(homeTab(canonicalTabQuery({ ...onArchive, techType: 'hybrid' }))).toBe('archive');
    const onShortlist = canonicalTabQuery({ ...onArchive, shortlisted: '1' });
    expect(onShortlist.status).toBeUndefined();
    const backHome = canonicalTabQuery({ ...onShortlist, shortlisted: undefined });
    expect(homeTab(backHome)).toBe('new');
  });

  it('Chi tiết từ trang chủ ghi status=<tab> kể cả new; Chi tiết trực tiếp và màn gộp không ghi', () => {
    const home = parseLibraryQuery({ search: 'Huế', page: '3' });
    expect(detailContextQueryString(home, homeTab(home))).toBe('?search=Hu%E1%BA%BF&status=new');
    expect(detailContextQueryString(parseLibraryQuery({ status: 'archive' }), 'archive')).toBe('?status=archive');
    expect(detailContextQueryString(home, undefined)).toBe('?search=Hu%E1%BA%BF');
    expect(detailContextQueryString(parseLibraryQuery({ liked: '1' }), 'new')).toBe('?liked=1');
  });

  it('Chi tiết nhận status=new từ URL và gửi nguyên lên API để Bài trước/Bài tiếp trong tab', () => {
    const detailQuery = detailContextQueryString(parseLibraryQuery({ sort: 'oldest' }), tabFromUrl('new'));
    expect(detailQuery).toBe('?sort=oldest&status=new');
    expect(new URLSearchParams(detailApiQueryString(detailQuery)).get('status')).toBe('new');
    expect(new URLSearchParams(detailApiQueryString('?sort=oldest')).get('status')).toBeNull();
  });

  it('tabFromUrl chỉ nhận new/archive đơn', () => {
    expect(tabFromUrl('new')).toBe('new');
    expect(tabFromUrl('archive')).toBe('archive');
    expect(tabFromUrl('new,archive')).toBeUndefined();
    expect(tabFromUrl(undefined)).toBeUndefined();
  });

  it('PILL_FILTER_KEYS không chứa status: không có pill hay chip Trạng thái', () => {
    expect(PILL_FILTER_KEYS).not.toContain('status');
    expect(PILL_FILTER_KEYS).toContain('techType');
  });
});

describe('todayInVietnam (CR-033)', () => {
  it('18:00Z đã là hôm sau theo lịch giờ VN', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-10T18:00:00Z')); // UTC còn 10/12, VN đã 11/12
    expect(todayInVietnam()).toBe('2026-12-11');
  });

  it('biên 17:00Z đúng 00:00 giờ VN sang hôm sau (kể cả truyền now tường minh)', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-10T17:00:00Z'));
    expect(todayInVietnam()).toBe('2026-12-11');
    expect(todayInVietnam(new Date('2026-12-10T17:00:00Z'))).toBe('2026-12-11');
  });

  it('giữa ngày giữ nguyên ngày lịch giờ VN', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-10T04:00:00Z')); // 11:00 giờ VN, cùng ngày với UTC
    expect(todayInVietnam()).toBe('2026-12-10');
  });
});

describe('normalizeDateRange (CR-033)', () => {
  const today = '2026-12-10';

  it('bỏ đầu ở tương lai, giữ đầu còn lại', () => {
    expect(normalizeDateRange('2027-01-01', '2026-12-01', today)).toEqual({ updatedTo: '2026-12-01' });
    expect(normalizeDateRange('2026-12-01', '2027-01-01', today)).toEqual({ updatedFrom: '2026-12-01' });
  });

  it('khoảng ngược: bỏ "đến", giữ "từ"', () => {
    expect(normalizeDateRange('2026-12-05', '2026-12-01', today)).toEqual({ updatedFrom: '2026-12-05' });
  });

  it('cả hai đầu ở tương lai → bỏ cả hai', () => {
    expect(normalizeDateRange('2027-01-01', '2027-02-01', today)).toEqual({});
  });

  it('"từ" ở tương lai + "đến" đã qua → giữ "đến"', () => {
    expect(normalizeDateRange('2027-01-01', '2026-11-01', today)).toEqual({ updatedTo: '2026-11-01' });
  });

  it('hai đầu cùng hôm nay là khoảng hợp lệ', () => {
    expect(normalizeDateRange('2026-12-10', '2026-12-10', today)).toEqual({
      updatedFrom: '2026-12-10',
      updatedTo: '2026-12-10',
    });
  });

  it('một đầu rỗng giữ đầu còn lại; cả hai rỗng trả về object rỗng', () => {
    expect(normalizeDateRange('2026-12-01', '', today)).toEqual({ updatedFrom: '2026-12-01' });
    expect(normalizeDateRange('', '2026-12-01', today)).toEqual({ updatedTo: '2026-12-01' });
    expect(normalizeDateRange(undefined, undefined, today)).toEqual({});
  });

  it('mặc định "hôm nay" lấy theo giờ VN', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-10T18:00:00Z')); // 01:00 ngày 11/12 giờ VN
    expect(normalizeDateRange('2026-12-12', '2026-12-13')).toEqual({});
    expect(normalizeDateRange('2026-12-12', '2026-12-10')).toEqual({ updatedTo: '2026-12-10' });
  });
});
