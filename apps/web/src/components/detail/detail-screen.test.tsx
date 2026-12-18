import * as React from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { PicksProvider } from '@/components/layout/picks-provider';
import { mockSolutions } from '@/lib/solutions-fixture';
import { refreshResources } from '@/lib/use-resource';
import { DetailScreen } from './detail-screen';

// jsdom không triển khai HTMLDialogElement.showModal() / close(); lightbox ảnh dùng <dialog>.
beforeAll(() => {
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
    value: function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    },
    writable: true,
    configurable: true,
  });
  Object.defineProperty(HTMLDialogElement.prototype, 'close', {
    value: function (this: HTMLDialogElement) {
      this.removeAttribute('open');
    },
    writable: true,
    configurable: true,
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

interface TagGroupFixture {
  groupKey: string;
  tags: Array<{ slug: string; displayLabel: string; colorHex?: string }>;
}

/** Màu của chấm đi kèm một nhãn (`rgb(...)` như jsdom trả về), null nếu không có chấm. */
function dotColor(label: HTMLElement): string | null {
  const dot = label.querySelector<HTMLElement>('[aria-hidden="true"]');
  return dot?.style.backgroundColor || null;
}

function renderDetail(detail: () => Response, query = '', tagGroups: TagGroupFixture[] = []) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string) => {
      if (path.includes('shortlisted=true')) return json({ data: [] });
      if (path.includes('/api/tags')) return json({ data: tagGroups });
      return detail();
    }),
  );
  render(
    <PicksProvider>
      <DetailScreen id="s1" query={query} />
    </PicksProvider>,
  );
}

/** Tab Tính năng ẩn cho tới khi chọn (R-55): mở tab rồi mới lấy khối Giải pháp. */
async function featuresSection(): Promise<HTMLElement> {
  fireEvent.click(await screen.findByRole('tab', { name: 'Tính năng' }));
  return (await screen.findByRole('heading', { name: /^Giải pháp$/ })).closest('section')!;
}

/** Giá trị `<dd>` đi kèm `<dt>` có nhãn cho trước trong khối meta của header. */
function metaValue(label: string): string | null {
  return screen.getByText(label).nextElementSibling?.textContent ?? null;
}

describe('DetailScreen', () => {
  it.each([
    {
      text: 'Quy trình:\r\n  Bước 1: Chuẩn bị\r\n  - bật camera\r\n\r\n3)Ghi nhận\n5. Đối chiếu',
      markers: ['Bước 1:', '3)', '5.'],
      body: 'Chuẩn bị\r\n  - bật camera\r\n\r\n',
    },
    {
      text: '1. Cài bản 2.5.1 và dùng ngưỡng 1.5; 2. Kiểm tra; 4. Lưu kết quả',
      markers: ['1.', '2.', '4.'],
      body: 'Cài bản 2.5.1 và dùng ngưỡng 1.5; ',
    },
    {
      text: 'Quy trình gồm Bước 1:Nhập dữ liệu BƯỚC 3 : Ghi nhận kết quả',
      markers: ['Bước 1:', 'BƯỚC 3 :'],
      body: 'Nhập dữ liệu ',
    },
    {
      text: 'Quy trình gồm Bước 1: Chuẩn bị; 3) Thực hiện',
      markers: ['Bước 1:', '3)'],
      body: 'Chuẩn bị; ',
    },
    {
      text: 'Quy trình gồm Bước 1: Chuẩn bị Bước 3: Thực hiện; 5) Kiểm tra',
      markers: ['Bước 1:', 'Bước 3:', '5)'],
      body: 'Chuẩn bị ',
    },
    {
      text: 'Dùng bản 2. Quy trình gồm Bước 1: Chuẩn bị; 3) Thực hiện',
      markers: ['Bước 1:', '3)'],
      body: 'Chuẩn bị; ',
    },
    {
      text: '1) Chuẩn bị 3)Lưu kết quả',
      markers: ['1)', '3)'],
      body: 'Chuẩn bị ',
    },
    {
      text: '1) Chuẩn bị; 2. Thực hiện; 3) Kiểm tra',
      markers: ['1)', '2.', '3)'],
      body: 'Chuẩn bị; ',
    },
    {
      text: 'Quy trình: 1) Chuẩn bị; 2. Thực hiện',
      markers: ['1)', '2.'],
      body: 'Chuẩn bị; ',
    },
    {
      text: 'Quy trình: Bước 1: Chuẩn bị; 2) Thực hiện; 3) Kiểm tra',
      markers: ['Bước 1:', '2)', '3)'],
      body: 'Chuẩn bị; ',
    },
    {
      text: '1) Chuẩn bị;2) Thực hiện',
      markers: ['1)', '2)'],
      body: 'Chuẩn bị;',
    },
    {
      text: '5. Chuẩn bị; 3. Thực hiện',
      markers: ['5.', '3.'],
      body: 'Chuẩn bị; ',
    },
    {
      text: '1) Đo giá trị;2.5 lít (chú thích 2.) không thành bước;3) Lưu',
      markers: ['1)', '3)'],
      body: 'Đo giá trị;2.5 lít (chú thích 2.) không thành bước;',
    },
    {
      text: 'Steps: 1. Prepare. 2. 配置を確認。',
      markers: ['1.', '2.'],
      body: 'Prepare. ',
    },
    {
      text: '1. Dùng API phiên bản 2. Xác nhận kết quả.',
      markers: ['1.'],
      body: 'Dùng API phiên bản 2. Xác nhận kết quả.',
    },
  ])('hiển thị từng bước theo nhãn gốc: $text', async ({ text, markers, body }) => {
    const solution = { ...mockSolutions[0], operationDetails: text };
    renderDetail(() => json({ data: solution, previousId: null, nextId: null }));
    const section = await featuresSection();
    const rows = within(section).getAllByRole('listitem');

    expect(rows.map((row) => row.firstElementChild?.textContent?.trim())).toEqual(markers);
    expect(rows[0].lastElementChild?.textContent).toBe(body);
    expect(section.lastElementChild?.textContent).toBe(text);
  });

  it.each([
    '2.5 lít cho bản v1.3.2\n\nDùng phiên bản 2. Thêm thông số 3. Giữ cấu hình.',
    'Tài liệu nhắc tới Bước 1: Chuẩn bị dữ liệu.',
  ])('giữ đoạn văn khi các số không tạo thành bước: %s', async (operationDetails) => {
    const solution = { ...mockSolutions[0], operationDetails };
    renderDetail(() => json({ data: solution, previousId: null, nextId: null }));
    const section = await featuresSection();

    expect(within(section).queryByRole('list')).toBeNull();
    expect(section.querySelector('p')?.textContent).toBe(operationDetails);
  });

  it('prev/next giữ ngữ cảnh query, hết danh sách thì disable', async () => {
    renderDetail(() => json({ data: mockSolutions[0], previousId: null, nextId: 's2' }), '?sort=oldest');
    expect((await screen.findByRole('link', { name: 'Giải pháp sau' })).getAttribute('href')).toBe('/solutions/s2?sort=oldest');
    expect(screen.queryByRole('link', { name: 'Giải pháp trước' })).toBeNull();
  });

  it.each(['shortlisted', 'liked', 'read'])('?%s=1: gọi API bằng true, link vẫn giữ dạng 1', async (key) => {
    const query = `?sort=oldest&${key}=1`;
    const fetcher = vi.fn(async (path: string) => {
      if (path.startsWith('/api/solutions/s1')) {
        return path.includes(`${key}=1`)
          ? json({ error: { code: 'VALIDATION_ERROR', message: 'x' } }, 400)
          : json({ data: mockSolutions[0], previousId: 's0', nextId: 's2' });
      }
      return json({ data: [] });
    });
    vi.stubGlobal('fetch', fetcher);
    render(
      <PicksProvider>
        <DetailScreen id="s1" query={query} />
      </PicksProvider>,
    );

    expect((await screen.findByRole('link', { name: 'Giải pháp sau' })).getAttribute('href')).toBe(`/solutions/s2${query}`);
    expect(screen.getByRole('link', { name: 'Giải pháp trước' }).getAttribute('href')).toBe(`/solutions/s0${query}`);
    expect(fetcher.mock.calls.map(([path]) => path)).toContain(`/api/solutions/s1?sort=oldest&${key}=true`);
  });

  it('deep link từ trang chủ vẫn xem bài đã đọc, không có điều hướng hoặc PATCH tự động', async () => {
    const solution = { ...mockSolutions[0], isRead: true };
    const fetcher = vi.fn(async (path: string, init?: RequestInit) => {
      if (path === '/api/solutions/s1?read=false') return json({ data: solution, previousId: null, nextId: null });
      if (init?.method === 'PATCH') throw new Error('Unexpected PATCH');
      return json({ data: [] });
    });
    vi.stubGlobal('fetch', fetcher);
    render(<PicksProvider><DetailScreen id="s1" query="" /></PicksProvider>);
    expect(await screen.findByRole('heading', { name: solution.title })).toBeTruthy();
    expect(screen.getByText('Giải pháp trước').getAttribute('aria-disabled')).toBe('true');
    expect(screen.getByText('Giải pháp sau').getAttribute('aria-disabled')).toBe('true');
    expect(screen.getByRole('button', { name: `Đã đọc: ${solution.title}`, pressed: true })).toBeTruthy();
    expect(fetcher.mock.calls.some(([, init]) => init?.method === 'PATCH')).toBe(false);
  });

  it('ảnh lỗi → fallback', async () => {
    const solution = { ...mockSolutions[0], imageUrl: 'https://example.com/hong.jpg' };
    renderDetail(() => json({ data: solution, previousId: null, nextId: null }));
    // Banner đầu bài và thư viện ảnh của tab Tổng quan cùng hiển thị ảnh đầu (R-55): lỗi cả hai.
    const images = await screen.findAllByRole('img', { name: solution.title });
    for (const image of images) fireEvent.error(image);
    expect(screen.getAllByRole('img', { name: `Chưa có ảnh: ${solution.title}` })).toHaveLength(images.length);
    expect(screen.queryByRole('button', { name: 'Phóng to ảnh' })).toBeNull();
  });

  it('thiếu ảnh → placeholder ở cả đầu trang lẫn gallery', async () => {
    const solution = { ...mockSolutions[0], imageUrl: undefined };
    renderDetail(() => json({ data: solution, previousId: null, nextId: null }));
    expect(await screen.findAllByRole('img', { name: `Chưa có ảnh: ${solution.title}` })).toHaveLength(2);
    expect(screen.queryByRole('button', { name: 'Phóng to ảnh' })).toBeNull();
  });

  // CR-069 — ảnh tự lấy: Sheet thiếu mới dùng, nhãn chỉ hiện sau khi ảnh tải xong.
  it('ảnh tự lấy làm bìa đầu trang và gallery khi Sheet thiếu; gắn nhãn sau khi tải, mất khi lỗi', async () => {
    const auto = 'https://source.example/og.jpg';
    const solution = { ...mockSolutions[0], imageUrl: undefined, autoCoverUrl: auto };
    renderDetail(() => json({ data: solution, previousId: null, nextId: null }));
    const images = await screen.findAllByRole('img', { name: solution.title });
    expect(images).toHaveLength(2); // banner đầu Chi tiết + ảnh chính gallery
    images.forEach((image) => expect(image.getAttribute('src')).toBe(auto));
    expect(screen.queryByText('Ảnh từ nguồn')).toBeNull();

    images.forEach((image) => fireEvent.load(image));
    // Nhãn ở đầu Chi tiết; gallery không lặp nhãn trên cùng trang.
    expect(screen.getAllByText('Ảnh từ nguồn')).toHaveLength(1);
    // Ảnh tự lấy của gallery tải xong thì lightbox vẫn mở được như ảnh Sheet.
    const trigger = screen.getByRole('button', { name: 'Phóng to ảnh' });
    expect(trigger.hasAttribute('disabled')).toBe(false);

    // Ảnh tự lấy lỗi → placeholder ở cả hai chỗ, nhãn biến mất, không mở lightbox.
    fireEvent.error((await screen.findAllByRole('img', { name: solution.title }))[0]);
    fireEvent.error((await screen.findAllByRole('img', { name: solution.title }))[0]);
    expect(screen.getAllByRole('img', { name: `Chưa có ảnh: ${solution.title}` })).toHaveLength(2);
    expect(screen.queryByText('Ảnh từ nguồn')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Phóng to ảnh' })).toBeNull();
  });

  it('Sheet có ảnh thì đầu trang và gallery chỉ dùng ảnh Sheet, không trộn ảnh tự lấy', async () => {
    const auto = 'https://source.example/og.jpg';
    const first = 'https://sheet.example/a.jpg';
    const second = 'https://sheet.example/b.jpg';
    const solution = { ...mockSolutions[0], imageUrl: `${first}|${second}`, autoCoverUrl: auto };
    renderDetail(() => json({ data: solution, previousId: null, nextId: null }));
    const images = await screen.findAllByRole('img', { name: solution.title });
    // banner + ảnh chính gallery (thumbnail có alt rỗng nên không khớp theo tên).
    expect(images).toHaveLength(2);
    images.forEach((image) => expect([first, second]).toContain(image.getAttribute('src')));
    // Cả thumbnail lẫn ảnh chính: chỉ ảnh Sheet, không bức nào là ảnh tự lấy.
    const allSources = Array.from(document.querySelectorAll('img'), (image) => image.getAttribute('src'));
    expect(allSources).toHaveLength(4);
    allSources.forEach((src) => expect([first, second]).toContain(src));
    images.forEach((image) => fireEvent.load(image));
    expect(screen.queryByText('Ảnh từ nguồn')).toBeNull();
  });

  it('gallery vẫn chọn được ảnh khác khi ảnh chính lỗi', async () => {
    const goodUrl = 'https://example.com/anh-tot.jpg';
    const solution = { ...mockSolutions[0], imageUrl: `https://example.com/hong.jpg|${goodUrl}` };
    renderDetail(() => json({ data: solution, previousId: null, nextId: null }));
    const trigger = await screen.findByRole('button', { name: 'Phóng to ảnh' });
    fireEvent.error(within(trigger).getByRole('img', { name: solution.title }));
    expect(screen.queryByRole('button', { name: 'Phóng to ảnh' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Ảnh 2' }));
    const second = screen.getByRole('button', { name: 'Phóng to ảnh' });
    const secondImage = within(second).getByRole('img', { name: solution.title });
    expect(secondImage.getAttribute('src')).toBe(goodUrl);
    expect(second.hasAttribute('disabled')).toBe(true);
    fireEvent.load(secondImage);
    expect(second.hasAttribute('disabled')).toBe(false);
  });

  it('404 → trạng thái không tìm thấy', async () => {
    renderDetail(() => json({ error: { code: 'SOLUTION_NOT_FOUND', message: 'x' } }, 404));
    expect(await screen.findByRole('heading', { name: 'Không tìm thấy giải pháp' })).toBeTruthy();
    // "Về Thư viện" là nút đóng bảng theo chế độ (R-25): kiểm trong full-view-panel.test.tsx.
  });

  it('header có năm triển khai, ngày cập nhật và tag theo display label', async () => {
    const solution = {
      ...mockSolutions[0],
      domain: 'tourism',
      deployYear: '  2024 - nay  ',
      updatedAt: '2026-03-15T00:00:00Z',
      tags: 'camera|pos',
      customTags: 'pilot',
    };
    const tagGroups: TagGroupFixture[] = [
      { groupKey: 'domain', tags: [{ slug: 'tourism', displayLabel: 'Du lịch' }] },
      { groupKey: 'device_tag', tags: [{ slug: 'camera', displayLabel: 'Camera AI' }] },
      { groupKey: 'custom_tag', tags: [{ slug: 'pilot', displayLabel: 'Thí điểm' }] },
    ];
    renderDetail(() => json({ data: solution, previousId: null, nextId: null }), '', tagGroups);

    expect(await screen.findByRole('heading', { name: solution.title })).toBeTruthy();
    // Tag định nghĩa nạp sau detail: chờ tới khi header hiển thị display label thay cho slug.
    // "Du lịch" xuất hiện ở header (Lĩnh vực) và khối phụ Thông tin khác (Danh mục).
    expect((await screen.findAllByText('Du lịch')).length).toBeGreaterThan(0);
    expect(metaValue('Lĩnh vực')).toBe('Du lịch');
    expect(metaValue('Năm triển khai')).toBe(solution.deployYear);
    expect(metaValue('Cập nhật')).toBe(new Date(solution.updatedAt).toLocaleDateString('vi-VN'));

    const tagList = screen.getByRole('list', { name: 'Thẻ' });
    expect(within(tagList).getByText('Camera AI')).toBeTruthy();
    expect(within(tagList).getByText('Thí điểm')).toBeTruthy();
    // Tag không có definition thì rơi về slug, không ẩn.
    expect(within(tagList).getByText('pos')).toBeTruthy();
  });

  it('đầu bảng có Thích và Đã đọc cạnh tiêu đề, Danh sách rút gọn ở cụm nút (CR-061, Q5)', async () => {
    const solution = mockSolutions[0];
    renderDetail(() => json({ data: solution, previousId: null, nextId: null }));

    const header = (await screen.findByRole('heading', { name: solution.title })).closest('header')!;
    expect(within(header).getByRole('button', { name: `Thích: ${solution.title}` })).toBeTruthy();
    expect(within(header).getByRole('button', { name: `Đã đọc: ${solution.title}` })).toBeTruthy();
    expect(within(header).getByRole('button', { name: `Danh sách rút gọn: ${solution.title}` })).toBeTruthy();
    // Thanh gọn còn ẩn nên Shortlist vẫn duy nhất trên bảng; không có So sánh (CR-061).
    expect(screen.getAllByRole('button', { name: /^Danh sách rút gọn:/ })).toHaveLength(1);
    expect(screen.queryByRole('button', { name: `So sánh: ${solution.title}` })).toBeNull();
  });

  it('thanh gọn ẩn cho tới khi tiêu đề cuộn khỏi bảng, rồi có đủ Thích, Danh sách rút gọn, Đã đọc (Q5)', async () => {
    const observers: Array<(entries: Array<{ isIntersecting: boolean }>) => void> = [];
    vi.stubGlobal('IntersectionObserver', class {
      constructor(callback: (entries: Array<{ isIntersecting: boolean }>) => void) { observers.push(callback); }
      observe() {}
      disconnect() {}
    });
    const solution = mockSolutions[0];
    renderDetail(() => json({ data: solution, previousId: null, nextId: null }));
    await screen.findByRole('heading', { name: solution.title });
    expect(screen.queryByRole('group', { name: 'Hành động nhanh' })).toBeNull();

    act(() => observers.forEach((callback) => callback([{ isIntersecting: false }])));
    const bar = screen.getByRole('group', { name: 'Hành động nhanh' });
    expect(within(bar).getAllByRole('button')).toHaveLength(3);
    expect(within(bar).getByRole('button', { name: `Danh sách rút gọn: ${solution.title}` })).toBeTruthy();
  });

  it('hiển thị độc lập hai thẻ trùng slug thuộc nhóm Sheet và tùy chỉnh', async () => {
    const solution = { ...mockSolutions[0], tags: 'camera|camera', customTags: 'camera|camera' };
    renderDetail(() => json({ data: solution, previousId: null, nextId: null }), '', [
      { groupKey: 'device_tag', tags: [{ slug: 'camera', displayLabel: 'Camera từ Sheet' }] },
      { groupKey: 'custom_tag', tags: [{ slug: 'camera', displayLabel: 'Camera nội bộ' }] },
    ]);
    const tags = within(await screen.findByRole('list', { name: 'Thẻ' }));
    expect(await tags.findByText('Camera từ Sheet')).toBeTruthy();
    expect(await tags.findByText('Camera nội bộ')).toBeTruthy();
    expect(tags.getAllByRole('listitem')).toHaveLength(2);
  });

  it('chấm màu cho thẻ và Lĩnh vực; thẻ chỉ có định nghĩa ở nhóm khác vẫn lấy đúng màu', async () => {
    const solution = { ...mockSolutions[0], domain: 'tourism', tags: 'camera', customTags: 'pilot|pos' };
    renderDetail(() => json({ data: solution, previousId: null, nextId: null }), '', [
      { groupKey: 'domain', tags: [{ slug: 'tourism', displayLabel: 'Du lịch', colorHex: '#3b82f6' }] },
      { groupKey: 'device_tag', tags: [{ slug: 'camera', displayLabel: 'Camera AI', colorHex: '#22c55e' }] },
      // `pilot` chỉ có định nghĩa ở device_tag; bài lại mang nó trong customTags.
      { groupKey: 'device_tag', tags: [{ slug: 'pilot', displayLabel: 'Thí điểm', colorHex: '#f59e0b' }] },
    ]);

    const tagList = within(await screen.findByRole('list', { name: 'Thẻ' }));
    expect(await tagList.findByText('Thí điểm')).toBeTruthy();
    expect(dotColor(tagList.getByText('Camera AI'))).toBe('rgb(34, 197, 94)');
    expect(dotColor(tagList.getByText('Thí điểm'))).toBe('rgb(245, 158, 11)');
    // Thẻ không có định nghĩa hoặc chưa có màu thì không có chấm.
    expect(dotColor(tagList.getByText('pos'))).toBeNull();
    expect(dotColor(screen.getByText('Lĩnh vực').nextElementSibling as HTMLElement)).toBe('rgb(59, 130, 246)');
  });

  it('cùng slug ở hai nhóm: API trả custom trước device thì vẫn cùng màu device ở mọi dòng', async () => {
    const solution = { ...mockSolutions[0], tags: 'camera', customTags: 'camera' };
    // Thứ tự nhóm giống API (ORDER BY group_key): custom_tag đứng trước device_tag.
    renderDetail(() => json({ data: solution, previousId: null, nextId: null }), '', [
      { groupKey: 'custom_tag', tags: [{ slug: 'camera', displayLabel: 'Camera nội bộ', colorHex: '#3b82f6' }] },
      { groupKey: 'device_tag', tags: [{ slug: 'camera', displayLabel: 'Camera từ Sheet', colorHex: '#22c55e' }] },
    ]);
    const tags = within(await screen.findByRole('list', { name: 'Thẻ' }));
    expect(await tags.findByText('Camera từ Sheet')).toBeTruthy();
    expect(dotColor(tags.getByText('Camera từ Sheet'))).toBe('rgb(34, 197, 94)');
    expect(dotColor(tags.getByText('Camera nội bộ'))).toBe('rgb(34, 197, 94)');
  });

  it('video YouTube được nhúng bằng iframe', async () => {
    const solution = { ...mockSolutions[0], videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' };
    renderDetail(() => json({ data: solution, previousId: null, nextId: null }));

    const frame = await screen.findByTitle('Video 1');
    expect(frame.tagName).toBe('IFRAME');
    expect(frame.getAttribute('src')).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
  });

  it('ảnh có lightbox: chỉ bấm mở dialog phóng to sau khi ảnh tải xong', async () => {
    const solution = { ...mockSolutions[0], imageUrl: 'https://example.com/anh.jpg' };
    renderDetail(() => json({ data: solution, previousId: null, nextId: null }));

    const trigger = await screen.findByRole('button', { name: 'Phóng to ảnh' });
    fireEvent.click(trigger);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('img', { name: `Phóng to: ${solution.title}` })).toBeNull();

    fireEvent.load(within(trigger).getByRole('img', { name: solution.title }));
    fireEvent.click(trigger);

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: `Ảnh phóng to: ${solution.title}` })).toBeTruthy();
    expect(within(dialog).getByRole('img', { name: `Phóng to: ${solution.title}` })).toBeTruthy();
  });

  it('ảnh riêng trong lightbox lỗi thì đóng dialog và trả focus về ảnh chính', async () => {
    const solution = { ...mockSolutions[0], imageUrl: 'https://example.com/anh.jpg' };
    renderDetail(() => json({ data: solution, previousId: null, nextId: null }));

    const trigger = await screen.findByRole('button', { name: 'Phóng to ảnh' });
    fireEvent.load(within(trigger).getByRole('img', { name: solution.title }));
    fireEvent.click(trigger);
    const dialog = await screen.findByRole('dialog');
    fireEvent.error(within(dialog).getByRole('img', { name: `Phóng to: ${solution.title}` }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.activeElement).toBe(trigger);
    expect(within(trigger).getByRole('img', { name: solution.title })).toBeTruthy();
  });
});

describe('DetailScreen: làm mới nền sau đồng bộ', () => {
  const base = { ...mockSolutions[0], feasibility: 'pending' as const, internalNote: 'ghi chú cũ' };
  type Patch = {
    feasibility?: typeof base.feasibility | 'feasible' | 'not_feasible';
    internal_note?: string;
    is_shortlisted?: boolean;
    is_read?: boolean;
  };

  /**
   * `server.data` là bản đang nằm ở DB. `holdNextGet` giữ GET kế tiếp; `holdNextPatch` giữ PATCH kế tiếp
   * tới khi `releasePatch()`, để dựng race giữa Shortlist và form. `gets` đếm GET chi tiết.
   */
  async function renderLive(
    initial: typeof mockSolutions[number] = base,
    neighbours = { previousId: null as string | null, nextId: null as string | null },
  ) {
    const server = {
      data: initial,
      patches: [] as Patch[],
      gets: 0,
      holdNextGet: false,
      release: () => {},
      rejectPatch: false,
      holdNextPatch: false,
      releasePatch: () => {},
    };
    const applyPatch = (patch: Patch): Response => {
      if (server.rejectPatch) return json({ error: { code: 'INTERNAL', message: 'Lỗi lưu' } }, 500);
      server.data = {
        ...server.data,
        feasibility: patch.feasibility ?? server.data.feasibility,
        internalNote: patch.internal_note ?? server.data.internalNote,
        isShortlisted: patch.is_shortlisted ?? server.data.isShortlisted,
        isRead: patch.is_read ?? server.data.isRead,
      };
      return json({ data: server.data });
    };
    vi.stubGlobal('fetch', vi.fn(async (path: string, init?: RequestInit) => {
      if (init?.method === 'PATCH') {
        const patch = JSON.parse(String(init.body)) as Patch;
        server.patches.push(patch);
        if (!server.holdNextPatch) return applyPatch(patch);
        server.holdNextPatch = false;
        return new Promise<Response>((resolve) => { server.releasePatch = () => resolve(applyPatch(patch)); });
      }
      if (!path.startsWith('/api/solutions/s1')) return json({ data: [] });
      server.gets += 1;
      const response = json({ data: server.data, ...neighbours });
      if (!server.holdNextGet) return response;
      server.holdNextGet = false;
      return new Promise<Response>((resolve) => { server.release = () => resolve(response); });
    }));
    render(
      <PicksProvider>
        <DetailScreen id="s1" query="" />
      </PicksProvider>,
    );
    // Form đánh giá nằm ở tab Đánh giá (ẩn khi chưa chọn): mở sẵn để các thao tác radio/ghi chú như trước.
    fireEvent.click(await screen.findByRole('tab', { name: 'Đánh giá' }));
    return server;
  }

  const note = () => screen.getByRole<HTMLTextAreaElement>('textbox');
  const type = (value: string) => fireEvent.change(note(), { target: { value } });
  const save = async () => {
    fireEvent.click(screen.getByRole('radio', { name: 'Khả thi' }));
    fireEvent.click(screen.getByRole('button', { name: 'Lưu đánh giá' }));
    await screen.findByText('Đã lưu đánh giá.');
  };

  it('hiện dữ liệu nguồn mới, giữ ghi chú đang nhập, không về skeleton', async () => {
    const server = await renderLive();
    await screen.findByRole('heading', { name: base.title });
    type('đang gõ dở');
    const field = note();
    server.data = { ...base, title: 'Tên mới từ Sheet' };

    act(() => refreshResources());
    expect(screen.queryByLabelText('Đang tải chi tiết')).toBeNull();
    expect(await screen.findByRole('heading', { name: 'Tên mới từ Sheet' })).toBeTruthy();
    expect(note()).toBe(field);
    expect(note().value).toBe('đang gõ dở');
    expect(screen.getByText('Có thay đổi chưa lưu.')).toBeTruthy();
  });

  it('form chưa sửa nhận đánh giá mới, không báo chưa lưu', async () => {
    const server = await renderLive();
    await screen.findByRole('heading', { name: base.title });
    server.data = { ...base, feasibility: 'feasible', internalNote: 'người khác vừa sửa' };

    act(() => refreshResources());
    await waitFor(() => expect(note().value).toBe('người khác vừa sửa'));
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Khả thi' }).checked).toBe(true);
    expect(screen.queryByText('Có thay đổi chưa lưu.')).toBeNull();
  });

  it('bản vừa lưu không che dữ liệu tải sau đó', async () => {
    const server = await renderLive();
    await screen.findByRole('heading', { name: base.title });
    await save();
    server.data = { ...server.data, title: 'Tên sau đồng bộ' };

    act(() => refreshResources());
    expect(await screen.findByRole('heading', { name: 'Tên sau đồng bộ' })).toBeTruthy();
    expect(note().value).toBe('ghi chú cũ');
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Khả thi' }).checked).toBe(true);
    expect(screen.queryByText('Có thay đổi chưa lưu.')).toBeNull();
  });

  it('nháp ghi chú rồi bật Shortlist và Lưu chỉ cập nhật note, giữ Khả thi', async () => {
    const server = await renderLive();
    const shortlist = await screen.findByRole('button', { name: `Danh sách rút gọn: ${base.title}` });
    expect(screen.getByRole('button', { name: `Thích: ${base.title}` })).toBeTruthy();
    type('ghi chú nháp');
    fireEvent.click(shortlist);
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Khả thi' }).checked).toBe(true);
    expect(note().value).toBe('ghi chú nháp');
    fireEvent.click(screen.getByRole('button', { name: 'Lưu đánh giá' }));
    await screen.findByText('Đã lưu đánh giá.');

    expect(server.patches).toEqual([
      { is_shortlisted: true, feasibility: 'feasible', is_read: true },
      { internal_note: 'ghi chú nháp' },
    ]);
    expect(server.data).toMatchObject({ feasibility: 'feasible', isShortlisted: true, internalNote: 'ghi chú nháp' });
  });

  it.each(['thành công', 'thất bại'] as const)('bỏ Shortlist chuyển khả thi ngay, giữ ghi chú nháp khi lưu %s', async (outcome) => {
    const server = await renderLive({ ...base, feasibility: 'feasible', isShortlisted: true });
    server.rejectPatch = outcome === 'thất bại';
    const shortlist = await screen.findByRole<HTMLButtonElement>('button', { name: `Danh sách rút gọn: ${base.title}` });
    type('ghi chú nháp');

    fireEvent.click(shortlist);
    expect(shortlist.getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Cần xem xét' }).checked).toBe(true);

    await waitFor(() => expect(shortlist.disabled).toBe(false));
    expect(server.patches).toEqual([{ is_shortlisted: false, feasibility: 'pending' }]);
    expect(server.data.internalNote).toBe('ghi chú cũ');
    expect(note().value).toBe('ghi chú nháp');
    expect(shortlist.getAttribute('aria-pressed')).toBe(String(server.rejectPatch));
    expect(screen.getByRole<HTMLInputElement>('radio', { name: server.rejectPatch ? 'Khả thi' : 'Cần xem xét' }).checked).toBe(true);
  });

  it('GET gửi trước khi lưu, về sau khi lưu: không lùi đánh giá vừa lưu', async () => {
    const server = await renderLive();
    await screen.findByRole('heading', { name: base.title });
    server.data = { ...base, title: 'Tên từ GET cũ' };
    server.holdNextGet = true;
    act(() => refreshResources());
    type('ghi chú vừa lưu');
    await save();

    await act(async () => server.release());
    expect(await screen.findByRole('heading', { name: 'Tên từ GET cũ' })).toBeTruthy();
    expect(note().value).toBe('ghi chú vừa lưu');
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Khả thi' }).checked).toBe(true);
    expect(screen.queryByText('Có thay đổi chưa lưu.')).toBeNull();
  });

  describe('CR-056: Lưu đánh giá đồng bộ Shortlist', () => {
    const unshortlisted = { ...base, isShortlisted: false };
    const shortlistButton = () => screen.getByRole<HTMLButtonElement>('button', { name: `Danh sách rút gọn: ${base.title}` });
    const pressed = () => shortlistButton().getAttribute('aria-pressed');
    const checked = (name: string) => screen.getByRole<HTMLInputElement>('radio', { name }).checked;
    const choose = (name: string) => fireEvent.click(screen.getByRole('radio', { name }));
    const saveForm = () => fireEvent.click(screen.getByRole('button', { name: 'Lưu đánh giá' }));

    it('chọn radio chưa Lưu không gửi PATCH và không đổi nút đầu trang', async () => {
      const server = await renderLive(unshortlisted);
      await screen.findByRole('heading', { name: base.title });
      choose('Khả thi');
      expect(server.patches).toHaveLength(0);
      expect(pressed()).toBe('false');
    });

    it('Lưu Khả thi bật nút đầu trang, Lưu Cần xem xét tắt nút; mỗi lần gửi đúng cờ', async () => {
      const server = await renderLive(unshortlisted);
      await screen.findByRole('heading', { name: base.title });
      choose('Khả thi');
      saveForm();
      await screen.findByText('Đã lưu đánh giá.');
      await waitFor(() => expect(pressed()).toBe('true'));

      choose('Cần xem xét');
      saveForm();
      await waitFor(() => expect(pressed()).toBe('false'));
      expect(server.patches).toEqual([
        { feasibility: 'feasible', is_shortlisted: true, is_read: true },
        { feasibility: 'pending', is_shortlisted: false },
      ]);
    });

    it('lưu lỗi: nút đầu trang không đổi, giữ radio và ghi chú nháp, có thông báo', async () => {
      const server = await renderLive(unshortlisted);
      server.rejectPatch = true;
      await screen.findByRole('heading', { name: base.title });
      type('ghi chú nháp');
      choose('Khả thi');
      saveForm();
      expect(await screen.findByRole('alert')).toBeTruthy();
      expect(pressed()).toBe('false');
      expect(checked('Khả thi')).toBe(true);
      expect(note().value).toBe('ghi chú nháp');
      expect(screen.queryByText('Đã lưu đánh giá.')).toBeNull();
    });

    it('chọn Không khả thi, bấm Shortlist rồi Lưu: lựa chọn của form áp dụng cho cả khả thi lẫn Shortlist', async () => {
      const server = await renderLive(unshortlisted);
      await screen.findByRole('heading', { name: base.title });
      choose('Không khả thi');
      type('Chi phí cao');
      fireEvent.click(shortlistButton());
      await waitFor(() => expect(pressed()).toBe('true'));
      saveForm();
      await screen.findByText('Đã lưu đánh giá.');

      expect(server.patches[server.patches.length - 1]).toEqual({
        feasibility: 'not_feasible',
        internal_note: 'Chi phí cao',
        is_shortlisted: false,
      });
      expect(pressed()).toBe('false');
      expect(checked('Không khả thi')).toBe(true);
    });

    it('chọn radio khi PATCH Shortlist còn treo: lựa chọn giữ lại, Lưu sau đó gửi đúng cờ', async () => {
      const server = await renderLive(unshortlisted);
      await screen.findByRole('heading', { name: base.title });
      server.holdNextPatch = true;
      fireEvent.click(shortlistButton());
      await waitFor(() => expect(server.patches).toHaveLength(1));
      choose('Cần xem xét');
      await act(async () => server.releasePatch());
      await waitFor(() => expect(shortlistButton().disabled).toBe(false));
      expect(checked('Cần xem xét')).toBe(true);

      saveForm();
      await waitFor(() => expect(server.patches).toHaveLength(2));
      await screen.findByText('Đã lưu đánh giá.');
      expect(server.patches).toEqual([
        { is_shortlisted: true, feasibility: 'feasible', is_read: true },
        { feasibility: 'pending', is_shortlisted: false },
      ]);
      expect(pressed()).toBe('false');
    });

    it('bấm Lưu khi PATCH Shortlist còn treo: Lưu chờ PATCH xong rồi mới gửi', async () => {
      const server = await renderLive(unshortlisted);
      await screen.findByRole('heading', { name: base.title });
      server.holdNextPatch = true;
      fireEvent.click(shortlistButton());
      await waitFor(() => expect(server.patches).toHaveLength(1));
      choose('Không khả thi');
      type('Chi phí cao');
      saveForm();
      expect(server.patches).toHaveLength(1);

      await act(async () => server.releasePatch());
      await screen.findByText('Đã lưu đánh giá.');
      expect(server.patches).toEqual([
        { is_shortlisted: true, feasibility: 'feasible', is_read: true },
        { feasibility: 'not_feasible', internal_note: 'Chi phí cao', is_shortlisted: false },
      ]);
      expect(pressed()).toBe('false');
    });

    it('lưu Khả thi, bỏ Shortlist, rồi Lưu ghi chú: không đưa Shortlist trở lại', async () => {
      const server = await renderLive(unshortlisted);
      await screen.findByRole('heading', { name: base.title });
      choose('Khả thi');
      saveForm();
      await screen.findByText('Đã lưu đánh giá.');
      fireEvent.click(shortlistButton());
      await waitFor(() => expect(pressed()).toBe('false'));

      type('ghi chú sau');
      saveForm();
      await waitFor(() => expect(server.patches).toHaveLength(3));
      expect(server.patches).toEqual([
        { feasibility: 'feasible', is_shortlisted: true, is_read: true },
        { is_shortlisted: false, feasibility: 'pending' },
        { internal_note: 'ghi chú sau' },
      ]);
      expect(pressed()).toBe('false');
    });

    it('lưu form không phát sinh GET chi tiết mới, giữ Bài trước và Bài tiếp', async () => {
      const server = await renderLive(unshortlisted, { previousId: 's0', nextId: 's2' });
      await screen.findByRole('heading', { name: base.title });
      const getsBefore = server.gets;
      choose('Khả thi');
      saveForm();
      await screen.findByText('Đã lưu đánh giá.');

      expect(server.gets).toBe(getsBefore);
      expect(screen.getByRole('link', { name: 'Giải pháp trước' }).getAttribute('href')).toBe('/solutions/s0');
      expect(screen.getByRole('link', { name: 'Giải pháp sau' }).getAttribute('href')).toBe('/solutions/s2');
    });
  });
});
