import * as React from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { AppShell } from './app-shell';

const url = vi.hoisted(() => ({ search: '', path: '/' }));
vi.mock('next/navigation', () => ({ usePathname: () => url.path, useSearchParams: () => new URLSearchParams(url.search) }));

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open');
  };
});

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () =>
        new Response(JSON.stringify({ data: { status: 'success' } }), { status: 200, headers: { 'content-type': 'application/json' } }),
    ),
  );
});

afterEach(() => {
  url.search = '';
  url.path = '/';
  cleanup();
  vi.unstubAllGlobals();
});

const shell = () => document.querySelector('[data-app-shell]') as HTMLElement;
const aside = () => document.getElementById('sidebar-desktop') as HTMLElement;
const desktopToggle = () => screen.getByRole('button', { name: 'Thanh điều hướng' });
const mobileMenu = () => screen.getByRole('button', { name: 'Mở điều hướng' });

/** Render và chờ khu đồng bộ trên topbar settle (tránh act-warning do fetch còn treo). */
async function renderShell() {
  const view = render(<AppShell>nội dung</AppShell>);
  await screen.findByText('Đã đồng bộ');
  return view;
}

describe('AppShell: đóng/mở sidebar desktop (CR-026)', () => {
  it('mặc định mở: aria đúng và aside là con trực tiếp của [data-app-shell]', async () => {
    await renderShell();
    expect(shell().getAttribute('data-sidebar')).toBe('open');
    expect(aside().hasAttribute('inert')).toBe(false);
    expect(aside().classList.contains('invisible')).toBe(false);
    // aside phải là con trực tiếp để CSS in `[data-app-shell] > aside` còn hiệu lực.
    expect(shell().querySelector(':scope > aside#sidebar-desktop')).toBe(aside());

    const toggle = desktopToggle();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(toggle.getAttribute('aria-controls')).toBe('sidebar-desktop');
    expect(toggle.getAttribute('title')).toBe('Ẩn thanh điều hướng');
    expect(document.getElementById('sidebar-desktop')).toBe(aside());
  });

  it('bấm đóng: inert + data-sidebar=closed; bấm lại: khôi phục như cũ', async () => {
    await renderShell();
    const toggle = desktopToggle();

    // Cơ chế cột về 0 (F-02): mở thì không có inline --shell-nav, grid-cols dùng biến CSS.
    expect(shell().classList.contains('lg:grid-cols-[var(--shell-nav)_minmax(0,1fr)]')).toBe(true);
    expect(shell().style.getPropertyValue('--shell-nav')).toBe('');
    expect(aside().classList.contains('border-r')).toBe(true);

    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.getAttribute('title')).toBe('Hiện thanh điều hướng');
    expect(shell().getAttribute('data-sidebar')).toBe('closed');
    expect(aside().hasAttribute('inert')).toBe(true);
    expect(aside().classList.contains('invisible')).toBe(true);
    // Inline style thắng media query ≥1440: cột sidebar = 0px thật; bỏ viền 1px khi đóng.
    expect(shell().style.getPropertyValue('--shell-nav')).toBe('0px');
    expect(aside().classList.contains('border-r-0')).toBe(true);

    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(toggle.getAttribute('title')).toBe('Ẩn thanh điều hướng');
    expect(shell().getAttribute('data-sidebar')).toBe('open');
    expect(aside().hasAttribute('inert')).toBe(false);
    expect(aside().classList.contains('invisible')).toBe(false);
    expect(shell().style.getPropertyValue('--shell-nav')).toBe('');
    expect(aside().classList.contains('border-r-0')).toBe(false);
    expect(aside().classList.contains('border-r')).toBe(true);
  });

  it('đóng khi focus đang trong aside → focus chuyển về nút toggle', async () => {
    await renderShell();
    const link = within(aside()).getByRole('link', { name: 'Thư viện giải pháp' });
    link.focus();
    expect(document.activeElement).toBe(link);

    const toggle = desktopToggle();
    fireEvent.click(toggle);
    expect(document.activeElement).toBe(toggle);
    expect(aside().hasAttribute('inert')).toBe(true);
  });

  it('đổi route khi đang đóng → vẫn đóng', async () => {
    const { rerender } = await renderShell();
    fireEvent.click(desktopToggle());
    expect(shell().getAttribute('data-sidebar')).toBe('closed');

    url.path = '/news';
    rerender(<AppShell>nội dung</AppShell>);
    expect(shell().getAttribute('data-sidebar')).toBe('closed');
    expect(desktopToggle().getAttribute('aria-expanded')).toBe('false');
    expect(aside().hasAttribute('inert')).toBe(true);
  });

  it('không lưu trạng thái: unmount rồi render lại thì mở, storage/cookie/URL không đổi', async () => {
    const { unmount } = await renderShell();
    const localKeys = Object.keys(window.localStorage);
    const sessionKeys = Object.keys(window.sessionStorage);
    const cookie = document.cookie;
    const href = window.location.href;

    fireEvent.click(desktopToggle());
    expect(shell().getAttribute('data-sidebar')).toBe('closed');
    // Bật/tắt không ghi vào URL (không pushState, không đổi hash/search).
    expect(window.location.href).toBe(href);
    expect(url.path).toBe('/');
    expect(url.search).toBe('');
    unmount();

    await renderShell();
    expect(shell().getAttribute('data-sidebar')).toBe('open');
    expect(desktopToggle().getAttribute('aria-expanded')).toBe('true');
    expect(aside().hasAttribute('inert')).toBe(false);
    expect(Object.keys(window.localStorage)).toEqual(localKeys);
    expect(Object.keys(window.sessionStorage)).toEqual(sessionKeys);
    expect(document.cookie).toBe(cookie);
    expect(window.location.href).toBe(href);
  });

  it('mobile giữ nguyên drawer: nút menu mở dialog, nút desktop không mở, không trùng breakpoint', async () => {
    await renderShell();
    const menu = mobileMenu();
    const toggle = desktopToggle();

    // Hai nút CSS-split: mobile chỉ <1024px, desktop chỉ ≥1024px.
    expect(menu.classList.contains('lg:hidden')).toBe(true);
    expect(toggle.classList.contains('max-lg:hidden')).toBe(true);
    expect(toggle.classList.contains('lg:inline-flex')).toBe(true);
    expect(menu.getAttribute('aria-controls')).toBe('sidebar');

    // Bấm nút desktop không mở dialog drawer.
    fireEvent.click(toggle);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(shell().getAttribute('data-sidebar')).toBe('closed');
    fireEvent.click(toggle); // mở lại cho bằng trạng thái đầu

    // Mở drawer mobile không đổi trạng thái desktop.
    fireEvent.click(menu);
    expect(screen.getByRole('dialog', { name: 'Điều hướng' })).toBeTruthy();
    expect(shell().getAttribute('data-sidebar')).toBe('open');
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    fireEvent(screen.getByRole('dialog', { name: 'Điều hướng' }), new Event('cancel', { cancelable: true }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(shell().getAttribute('data-sidebar')).toBe('open');
  });

  it('phần tử chuyển động có class transition ≤200ms và tôn trọng motion-reduce', async () => {
    await renderShell();
    expect(shell().classList.contains('transition-[grid-template-columns]')).toBe(true);
    expect(shell().classList.contains('duration-200')).toBe(true);
    expect(shell().classList.contains('motion-reduce:transition-none')).toBe(true);
    expect(aside().classList.contains('transition-[visibility]')).toBe(true);
    expect(aside().classList.contains('motion-reduce:transition-none')).toBe(true);
    // Wrapper cuộn có chiều rộng cố định: cột co về 0 thì nav không xuống dòng.
    const scroller = aside().querySelector('div') as HTMLElement;
    expect(scroller.classList.contains('w-[232px]')).toBe(true);
    expect(scroller.classList.contains('min-[1440px]:w-[244px]')).toBe(true);
  });
});
