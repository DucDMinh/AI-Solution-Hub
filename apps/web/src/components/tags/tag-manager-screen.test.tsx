import * as React from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { TagEditor } from './tag-editor';
import { TagManagerScreen } from './tag-manager-screen';

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const json = (data: unknown) => new Response(JSON.stringify({ data }));
const fixture = {
  id: 7, groupKey: 'custom_tag', slug: 'pilot', displayLabel: 'Thí điểm',
  colorHex: null, sortOrder: 0, isActive: true, aliases: [], count: 2,
};

describe('Quản lý thẻ', () => {
  it('ẩn thẻ trong bộ lọc và vẫn giữ mục trong màn quản lý', async () => {
    let tag = fixture;
    const fetch = vi.fn(async (_path: string, init?: RequestInit) => {
      if (init?.method === 'PATCH') {
        tag = { ...tag, isActive: false };
        return json({ id: tag.id, slug: tag.slug });
      }
      return json([{ groupKey: tag.groupKey, tags: [tag] }]);
    });
    vi.stubGlobal('fetch', fetch);
    render(<TagManagerScreen />);

    const switchLabel = 'Hiện Thí điểm trong bộ lọc';
    fireEvent.click(await screen.findByRole('switch', { name: switchLabel, checked: true }));
    expect(await screen.findByRole('switch', { name: switchLabel, checked: false })).toBeTruthy();
    expect(screen.getByText('Thí điểm')).toBeTruthy();
    expect(fetch).toHaveBeenCalledWith('/api/tags/7', expect.objectContaining({
      method: 'PATCH', body: JSON.stringify({ is_active: false }),
    }));
  });

  it('form ở chi tiết gửi yêu cầu tạo thẻ tùy chỉnh và gắn với giải pháp', async () => {
    const fetch = vi.fn(async () => json({ id: 42, slug: 'the-moi' }));
    vi.stubGlobal('fetch', fetch);
    render(<TagEditor solutionId="solution-a" />);

    fireEvent.click(screen.getByRole('button', { name: 'Tạo thẻ' }));
    const dialog = screen.getByRole('dialog', { name: 'Tạo thẻ' });
    fireEvent.change(within(dialog).getByLabelText('Tên hiển thị'), { target: { value: 'Thẻ mới' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tạo và gắn thẻ' }));
    await screen.findByRole('button', { name: 'Tạo thẻ' });

    expect(fetch).toHaveBeenCalledWith('/api/tags', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({
        display_label: 'Thẻ mới', color_hex: null, sort_order: 0, is_active: true,
        group_key: 'custom_tag', solution_id: 'solution-a',
      }),
    }));
  });

  it('gửi màu chọn từ bảng màu hoặc mã màu tự nhập', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () => json({ id: 42, slug: 'the-moi' }));
    vi.stubGlobal('fetch', fetch);
    render(<TagEditor />);

    for (const color of ['#3b82f6', '#123abc']) {
      fireEvent.click(screen.getByRole('button', { name: 'Tạo thẻ' }));
      const dialog = screen.getByRole('dialog', { name: 'Tạo thẻ' });
      fireEvent.change(within(dialog).getByLabelText('Tên hiển thị'), { target: { value: 'Thẻ mới' } });
      const code = within(dialog).getByLabelText('Mã màu');
      if (color === '#3b82f6') fireEvent.click(within(dialog).getByRole('button', { name: `Chọn màu ${color}` }));
      else fireEvent.change(code, { target: { value: color } });
      expect((code as HTMLInputElement).value).toBe(color);
      fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu thẻ' }));
      await screen.findByRole('button', { name: 'Tạo thẻ' });
      expect(JSON.parse(String(fetch.mock.lastCall?.[1]?.body)).color_hex).toBe(color);
    }
  });
});
