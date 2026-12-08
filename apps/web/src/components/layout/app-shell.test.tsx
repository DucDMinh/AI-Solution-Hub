import * as React from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { AppShell } from './app-shell';
import { SyncSummary } from './topbar';

const url = vi.hoisted(() => ({ search: '' }));
vi.mock('next/navigation', () => ({ usePathname: () => '/', useSearchParams: () => new URLSearchParams(url.search) }));

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open');
  };
});
afterEach(() => {
  url.search = '';
  cleanup();
});

describe('AppShell', () => {
  it('topbar lấy trạng thái đồng bộ từ API', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ data: { status: 'success' } }), { status: 200, headers: { 'content-type': 'application/json' } })));
    render(<AppShell>x</AppShell>);
    expect(await screen.findByText('Đã đồng bộ')).toBeTruthy();
    vi.unstubAllGlobals();
  });

  it('nav đánh dấu trang hiện tại, skip link tới #main', () => {
    render(<AppShell>nội dung</AppShell>);
    expect(screen.getByRole('link', { name: 'Thư viện giải pháp' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('link', { name: 'Bỏ qua điều hướng' }).getAttribute('href')).toBe('#main');
    expect(screen.getByRole('main').id).toBe('main');
  });

  it('?shortlisted=true tô Shortlist, không tô Thư viện', () => {
    url.search = 'shortlisted=true';
    render(<AppShell>x</AppShell>);
    expect(screen.getByRole('link', { name: 'Shortlist' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('link', { name: 'Thư viện giải pháp' }).getAttribute('aria-current')).toBeNull();
    expect(screen.getByRole('link', { name: 'Nhật ký đồng bộ' }).getAttribute('href')).toBe('/sync');
  });

  it('không còn link tài khoản / đăng nhập', () => {
    render(<AppShell>x</AppShell>);
    const hrefs = screen.getAllByRole('link').map((link) => link.getAttribute('href'));
    expect(hrefs).not.toContain('/account');
    expect(hrefs).not.toContain('/login');
  });

  it('count > 0 mới hiện pill', () => {
    const { rerender } = render(<AppShell counts={{ shortlist: 0 }}>x</AppShell>);
    expect(screen.queryByText('mục đã chọn')).toBeNull();
    rerender(<AppShell counts={{ shortlist: 3 }}>x</AppShell>);
    expect(screen.getAllByText('mục đã chọn').length).toBeGreaterThan(0);
  });

  it('drawer: aria-expanded, Esc đóng và trả focus về nút menu', () => {
    render(<AppShell>x</AppShell>);
    const menu = screen.getByRole('button', { name: 'Mở điều hướng' });
    fireEvent.click(menu);
    expect(menu.getAttribute('aria-expanded')).toBe('true');
    const drawer = screen.getByRole('dialog', { name: 'Điều hướng' });
    expect(within(drawer).getByRole('link', { name: 'Thư viện giải pháp' })).toBeTruthy();
    fireEvent(drawer, new Event('cancel', { cancelable: true }));
    expect(menu.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(menu);
  });

  it('browser tự đóng drawer (chỉ có event close) → state đóng theo, body cuộn lại được', () => {
    render(<AppShell>x</AppShell>);
    const menu = screen.getByRole('button', { name: 'Mở điều hướng' });
    fireEvent.click(menu);
    const drawer = screen.getByRole('dialog', { name: 'Điều hướng' }) as HTMLDialogElement;
    act(() => {
      drawer.removeAttribute('open');
      drawer.dispatchEvent(new Event('close'));
    });
    expect(menu.getAttribute('aria-expanded')).toBe('false');
    expect(document.body.style.overflow).toBe('');
  });

  it('click scrim đóng drawer', () => {
    render(<AppShell>x</AppShell>);
    fireEvent.click(screen.getByRole('button', { name: 'Mở điều hướng' }));
    fireEvent.click(screen.getByRole('dialog', { name: 'Điều hướng' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it.each([
    ['ok', 'Đã đồng bộ'],
    ['running', 'Đang đồng bộ'],
    ['fail', 'Đồng bộ thất bại'],
  ] as const)('sync summary %s luôn có text', (state, text) => {
    render(<SyncSummary state={state} />);
    expect(screen.getByText(text)).toBeTruthy();
  });
});
