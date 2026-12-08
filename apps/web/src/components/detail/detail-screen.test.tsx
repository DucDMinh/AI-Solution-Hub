import * as React from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { PicksProvider } from '@/components/layout/picks-provider';
import { mockSolutions } from '@/lib/solutions-fixture';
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
  tags: Array<{ slug: string; displayLabel: string }>;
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

/** Giá trị `<dd>` đi kèm `<dt>` có nhãn cho trước trong khối meta của header. */
function metaValue(label: string): string | null {
  return screen.getByText(label).nextElementSibling?.textContent ?? null;
}

describe('DetailScreen', () => {
  it('prev/next giữ ngữ cảnh query, hết danh sách thì disable', async () => {
    renderDetail(() => json({ data: mockSolutions[0], previousId: null, nextId: 's2' }), '?sort=oldest');
    expect((await screen.findByRole('link', { name: 'Giải pháp sau' })).getAttribute('href')).toBe('/solutions/s2?sort=oldest');
    expect(screen.queryByRole('link', { name: 'Giải pháp trước' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Về Thư viện' }).getAttribute('href')).toBe('/?sort=oldest');
  });

  it('ảnh lỗi → fallback', async () => {
    const solution = { ...mockSolutions[0], imageUrl: 'https://example.com/hong.jpg' };
    renderDetail(() => json({ data: solution, previousId: null, nextId: null }));
    fireEvent.error(await screen.findByRole('img', { name: solution.title }));
    expect(screen.getByRole('img', { name: `Chưa có ảnh: ${solution.title}` })).toBeTruthy();
  });

  it('404 → trạng thái không tìm thấy', async () => {
    renderDetail(() => json({ error: { code: 'SOLUTION_NOT_FOUND', message: 'x' } }, 404));
    expect(await screen.findByRole('heading', { name: 'Không tìm thấy giải pháp' })).toBeTruthy();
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
    expect(await screen.findByText('Du lịch')).toBeTruthy();
    expect(metaValue('Lĩnh vực')).toBe('Du lịch');
    expect(metaValue('Năm triển khai')).toBe(solution.deployYear);
    expect(metaValue('Ngày cập nhật')).toBe(new Date(solution.updatedAt).toLocaleDateString('vi-VN'));

    const tagList = screen.getByRole('list', { name: 'Thẻ' });
    expect(within(tagList).getByText('Camera AI')).toBeTruthy();
    expect(within(tagList).getByText('Thí điểm')).toBeTruthy();
    // Tag không có definition thì rơi về slug, không ẩn.
    expect(within(tagList).getByText('pos')).toBeTruthy();
  });

  it('nút shortlist duy nhất nằm trong header, nút so sánh nằm ngoài header', async () => {
    const solution = mockSolutions[0];
    renderDetail(() => json({ data: solution, previousId: null, nextId: null }));

    // <header> nằm trong <article> nên không có role banner.
    const header = (await screen.findByRole('heading', { name: solution.title })).closest('header')!;
    expect(within(header).getByRole('button', { name: `Shortlist: ${solution.title}` })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /^Shortlist:/ })).toHaveLength(1);
    expect(header.contains(screen.getByRole('button', { name: `So sánh: ${solution.title}` }))).toBe(false);
  });

  it('video YouTube được nhúng bằng iframe', async () => {
    const solution = { ...mockSolutions[0], videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' };
    renderDetail(() => json({ data: solution, previousId: null, nextId: null }));

    const frame = await screen.findByTitle('Video 1');
    expect(frame.tagName).toBe('IFRAME');
    expect(frame.getAttribute('src')).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
  });

  it('ảnh có lightbox: bấm ảnh mở dialog phóng to', async () => {
    const solution = { ...mockSolutions[0], imageUrl: 'https://example.com/anh.jpg' };
    renderDetail(() => json({ data: solution, previousId: null, nextId: null }));

    const trigger = await screen.findByRole('button', { name: 'Phóng to ảnh' });
    expect(screen.queryByRole('img', { name: `Phóng to: ${solution.title}` })).toBeNull();

    fireEvent.click(trigger);

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: `Ảnh phóng to: ${solution.title}` })).toBeTruthy();
    expect(within(dialog).getByRole('img', { name: `Phóng to: ${solution.title}` })).toBeTruthy();
  });
});
