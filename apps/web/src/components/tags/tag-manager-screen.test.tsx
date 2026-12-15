import * as React from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { TagEditor } from './tag-editor';
import { TagManagerScreen } from './tag-manager-screen';
import { TagMergeDialog } from './tag-merge-dialog';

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

  it('dòng thẻ một dòng không còn ghi chú số giải pháp hay Thứ tự, tên và slug cùng dòng', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json([{ groupKey: fixture.groupKey, tags: [fixture] }])));
    render(<TagManagerScreen />);

    const label = await screen.findByText('Thí điểm');
    const slug = screen.getByText('pilot');
    expect(label.parentElement).toBe(slug.parentElement);
    expect(label.className).toContain('truncate');
    expect(slug.className).toContain('truncate');
    const row = label.closest('li');
    expect(row?.className).toContain('flex');
    expect(row?.className).toContain('sm:flex-nowrap');
    expect(row?.className).toContain('py-1.5');
    expect(row?.textContent).not.toContain('giải pháp');
    expect(row?.textContent).not.toContain('Thứ tự');
    expect(screen.getByRole('switch', { name: 'Hiện Thí điểm trong bộ lọc' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sửa thẻ Thí điểm' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Sửa thẻ Thí điểm' }));
    const dialog = screen.getByRole('dialog', { name: 'Sửa thẻ' });
    expect(within(dialog).queryByLabelText('Thứ tự')).toBeNull();
    expect(within(dialog).queryByText('Thứ tự')).toBeNull();
  });

  it('sửa thẻ chỉ gửi nhãn, màu và trạng thái, không gửi thứ tự', async () => {
    let tag = fixture;
    const fetch = vi.fn(async (_path: string, init?: RequestInit) => {
      if (init?.method === 'PATCH') {
        tag = { ...tag, displayLabel: 'Thí điểm mới' };
        return json({ id: tag.id, slug: tag.slug });
      }
      return json([{ groupKey: tag.groupKey, tags: [tag] }]);
    });
    vi.stubGlobal('fetch', fetch);
    render(<TagManagerScreen />);

    fireEvent.click(await screen.findByRole('button', { name: 'Sửa thẻ Thí điểm' }));
    const dialog = screen.getByRole('dialog', { name: 'Sửa thẻ' });
    fireEvent.change(within(dialog).getByLabelText('Tên hiển thị'), { target: { value: 'Thí điểm mới' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu thẻ' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Sửa thẻ' })).toBeNull());

    expect(fetch).toHaveBeenCalledWith('/api/tags/7', expect.objectContaining({
      method: 'PATCH',
      body: JSON.stringify({ display_label: 'Thí điểm mới', color_hex: null, is_active: true }),
    }));
    expect(String(fetch.mock.lastCall?.[1]?.body)).not.toContain('sort_order');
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
        display_label: 'Thẻ mới', color_hex: null, is_active: true,
        group_key: 'custom_tag', solution_id: 'solution-a',
      }),
    }));
  });

  it('chọn Nhóm trong dialog, Escape chỉ đóng danh sách và lần mở sau chọn lại Tùy chỉnh', async () => {
    const fetch = vi.fn(async () => json({ id: 42, slug: 'the-moi' }));
    vi.stubGlobal('fetch', fetch);
    render(<TagEditor />);

    const trigger = screen.getByRole('button', { name: 'Tạo thẻ' });
    fireEvent.click(trigger);
    const dialog = screen.getByRole('dialog', { name: 'Tạo thẻ' });
    const group = within(dialog).getByRole('combobox', { name: 'Nhóm' });
    expect(group.textContent).toBe('Tùy chỉnh');

    expect(fireEvent.keyDown(group, { key: 'Enter' })).toBe(false);
    const list = within(dialog).getByRole('listbox', { name: 'Nhóm' });
    expect(within(list).getAllByRole('option').map(({ textContent }) => textContent)).toEqual(['Từ Sheet', 'Tùy chỉnh', 'Lĩnh vực']);
    expect(fireEvent.keyDown(group, { key: 'Escape' })).toBe(false);
    expect(within(dialog).queryByRole('listbox')).toBeNull();
    expect(dialog.hasAttribute('open')).toBe(true);

    fireEvent.keyDown(group, { key: 'l' });
    expect(fireEvent.keyDown(group, { key: 'Enter' })).toBe(false);
    expect(group.textContent).toBe('Lĩnh vực');
    expect(fetch).not.toHaveBeenCalled();
    fireEvent.change(within(dialog).getByLabelText('Tên hiển thị'), { target: { value: 'Thẻ mới' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu thẻ' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Tạo thẻ' })).toBeNull());
    expect(fetch).toHaveBeenCalledWith('/api/tags', expect.objectContaining({
      method: 'POST', body: JSON.stringify({
        display_label: 'Thẻ mới', color_hex: null, is_active: true, group_key: 'domain',
      }),
    }));

    fireEvent.click(trigger);
    expect(screen.getByRole('combobox', { name: 'Nhóm' }).textContent).toBe('Tùy chỉnh');
  });

  it('chọn Nhóm thẻ lọc danh sách và Tất cả nhóm khôi phục kết quả', async () => {
    const domain = { ...fixture, id: 8, groupKey: 'domain', slug: 'tourism', displayLabel: 'Du lịch' };
    vi.stubGlobal('fetch', vi.fn(async () => json([
      { groupKey: fixture.groupKey, tags: [fixture] },
      { groupKey: domain.groupKey, tags: [domain] },
    ])));
    render(<TagManagerScreen />);

    expect(await screen.findByText('Thí điểm')).toBeTruthy();
    expect(screen.getByText('Du lịch')).toBeTruthy();
    const group = screen.getByRole('combobox', { name: 'Nhóm thẻ' });
    fireEvent.click(group);
    fireEvent.click(screen.getByRole('option', { name: 'Lĩnh vực' }));
    expect(group.textContent).toBe('Lĩnh vực');
    expect(screen.queryByText('Thí điểm')).toBeNull();
    expect(screen.getByText('Du lịch')).toBeTruthy();

    fireEvent.click(group);
    fireEvent.click(screen.getByRole('option', { name: 'Tất cả nhóm' }));
    expect(screen.getByText('Thí điểm')).toBeTruthy();
    expect(screen.getByText('Du lịch')).toBeTruthy();
  });

  it('Gộp thẻ chỉ có đích hợp lệ cùng nhóm và gửi số ID của lựa chọn cuối', async () => {
    const fetch = vi.fn(async () => json({}));
    vi.stubGlobal('fetch', fetch);
    const candidates = [
      fixture,
      { ...fixture, id: null, displayLabel: 'Chưa cấu hình' },
      { ...fixture, id: 8, groupKey: 'domain', displayLabel: 'Khác nhóm' },
      { ...fixture, id: 9, slug: 'new', displayLabel: 'Thẻ mới' },
      { ...fixture, id: 10, slug: 'test', displayLabel: 'Thử nghiệm' },
    ];
    render(<TagMergeDialog source={fixture} candidates={candidates} onSaved={vi.fn()} />);

    const trigger = screen.getByRole('button', { name: 'Gộp thẻ Thí điểm' });
    fireEvent.click(trigger);
    const dialog = within(screen.getByRole('dialog', { name: 'Gộp thẻ' }));
    const target = dialog.getByRole('combobox', { name: 'Thẻ đích' });
    expect(target.getAttribute('aria-required')).toBe('true');
    expect(target.textContent).toBe('Chọn thẻ cùng nhóm');
    expect((dialog.getByRole('button', { name: 'Xác nhận gộp' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.submit(target.closest('form')!);
    expect(fetch).not.toHaveBeenCalled();

    fireEvent.click(target);
    expect(dialog.getAllByRole('option').map(({ textContent }) => textContent)).toEqual(['Thẻ mới (new)', 'Thử nghiệm (test)']);
    fireEvent.click(dialog.getByRole('option', { name: 'Thẻ mới (new)' }));
    fireEvent.click(dialog.getByRole('button', { name: 'Hủy' }));
    fireEvent.click(trigger);

    const reopenedTarget = screen.getByRole('combobox', { name: 'Thẻ đích' });
    expect(reopenedTarget.textContent).toBe('Chọn thẻ cùng nhóm');
    fireEvent.keyDown(reopenedTarget, { key: 'End' });
    fireEvent.keyDown(reopenedTarget, { key: 'Enter' });
    expect(fetch).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận gộp' }));
    await waitFor(() => expect(fetch).toHaveBeenCalledWith('/api/tags/merge', expect.objectContaining({
      method: 'POST', body: JSON.stringify({ sourceTagIds: [7], targetTagId: 10 }),
    })));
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
      const body = JSON.parse(String(fetch.mock.lastCall?.[1]?.body));
      expect(body).toMatchObject({ color_hex: color, group_key: 'custom_tag' });
    }
  });
});

describe('Màu thẻ tự động', () => {
  const colorOf = (element: HTMLElement) => element.querySelector<HTMLElement>('[aria-hidden="true"]')?.style.backgroundColor ?? null;

  it('dòng thẻ hiện chấm màu; màu gợi ý bỏ màu thẻ khác đang dùng, vẫn giữ màu của thẻ đang sửa', async () => {
    const other = { ...fixture, id: 8, slug: 'khac', displayLabel: 'Khác', colorHex: '#22c55e' };
    const pilot = { ...fixture, colorHex: '#3b82f6' };
    vi.stubGlobal('fetch', vi.fn(async () => json([{ groupKey: 'custom_tag', tags: [pilot, other] }])));
    render(<TagManagerScreen />);

    const row = (await screen.findByText('Thí điểm')).closest('li')!;
    expect(colorOf(row)).toBe('rgb(59, 130, 246)');
    fireEvent.click(screen.getByRole('button', { name: 'Sửa thẻ Thí điểm' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Sửa thẻ' }));
    expect(dialog.queryByRole('button', { name: 'Chọn màu #22c55e' })).toBeNull();
    expect(dialog.getByRole('button', { name: 'Chọn màu #3b82f6', pressed: true })).toBeTruthy();
    expect(dialog.getByRole('button', { name: 'Chọn màu #ef4444' })).toBeTruthy();
  });

  it('tạo thẻ mặc định Tự động, không còn Không màu; quay về Tự động gửi color_hex null', async () => {
    const fetch = vi.fn(async () => json({ id: 42, slug: 'the-moi' }));
    vi.stubGlobal('fetch', fetch);
    render(<TagEditor />);

    fireEvent.click(screen.getByRole('button', { name: 'Tạo thẻ' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Tạo thẻ' }));
    expect(dialog.queryByRole('button', { name: 'Không màu' })).toBeNull();
    expect(dialog.getByRole('button', { name: 'Tự động' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(dialog.getByRole('button', { name: 'Chọn màu #3b82f6' }));
    expect(dialog.getByRole('button', { name: 'Tự động' }).getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(dialog.getByRole('button', { name: 'Tự động' }));
    fireEvent.change(dialog.getByLabelText('Tên hiển thị'), { target: { value: 'Thẻ mới' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Lưu thẻ' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Tạo thẻ' })).toBeNull());

    expect(fetch).toHaveBeenCalledWith('/api/tags', expect.objectContaining({
      method: 'POST', body: JSON.stringify({
        display_label: 'Thẻ mới', color_hex: null, is_active: true, group_key: 'custom_tag',
      }),
    }));
  });

  it('sửa thẻ có màu: hiện màu hiện tại; Tự động gửi color_hex null khi lưu', async () => {
    const pilot = { ...fixture, colorHex: '#3b82f6' };
    const fetch = vi.fn(async (_path: string, init?: RequestInit) => (
      init?.method === 'PATCH' ? json({ id: 7, slug: 'pilot' }) : json([{ groupKey: pilot.groupKey, tags: [pilot] }])
    ));
    vi.stubGlobal('fetch', fetch);
    render(<TagManagerScreen />);

    fireEvent.click(await screen.findByRole('button', { name: 'Sửa thẻ Thí điểm' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Sửa thẻ' }));
    expect(dialog.getByRole('button', { name: 'Chọn màu #3b82f6', pressed: true })).toBeTruthy();
    fireEvent.click(dialog.getByRole('button', { name: 'Tự động' }));
    fireEvent.click(dialog.getByRole('button', { name: 'Lưu thẻ' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Sửa thẻ' })).toBeNull());

    expect(fetch).toHaveBeenCalledWith('/api/tags/7', expect.objectContaining({
      method: 'PATCH', body: JSON.stringify({ display_label: 'Thí điểm', color_hex: null, is_active: true }),
    }));
  });

  it('409 TAG_COLOR_CONFLICT hiện thông báo của server, giữ form mở và nhập liệu', async () => {
    const message = 'Màu #3b82f6 đang thuộc thẻ Khác. Chọn màu khác.';
    vi.stubGlobal('fetch', vi.fn(async () => new Response(
      JSON.stringify({ error: { code: 'TAG_COLOR_CONFLICT', message } }),
      { status: 409 },
    )));
    render(<TagEditor />);

    fireEvent.click(screen.getByRole('button', { name: 'Tạo thẻ' }));
    const dialog = screen.getByRole('dialog', { name: 'Tạo thẻ' });
    fireEvent.change(within(dialog).getByLabelText('Tên hiển thị'), { target: { value: 'Thẻ mới' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Chọn màu #3b82f6' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu thẻ' }));

    expect((await within(dialog).findByRole('alert')).textContent).toBe(message);
    expect(screen.getByRole('dialog', { name: 'Tạo thẻ' })).toBeTruthy();
    expect((within(dialog).getByLabelText('Tên hiển thị') as HTMLInputElement).value).toBe('Thẻ mới');
  });

  it('sửa custom/camera vẫn ẩn màu của device/camera cùng slug (loại theo thẻ, không theo slug)', async () => {
    const customPilot = { ...fixture, id: 7, groupKey: 'custom_tag', colorHex: '#3b82f6' };
    const devicePilot = { ...fixture, id: 9, groupKey: 'device_tag', displayLabel: 'Thí điểm thiết bị', colorHex: '#22c55e' };
    vi.stubGlobal('fetch', vi.fn(async () => json([
      { groupKey: 'custom_tag', tags: [customPilot] },
      { groupKey: 'device_tag', tags: [devicePilot] },
    ])));
    render(<TagManagerScreen />);

    fireEvent.click(await screen.findByRole('button', { name: 'Sửa thẻ Thí điểm' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Sửa thẻ' }));
    expect(dialog.queryByRole('button', { name: 'Chọn màu #22c55e' })).toBeNull();
    expect(dialog.getByRole('button', { name: 'Chọn màu #3b82f6', pressed: true })).toBeTruthy();
  });
});
