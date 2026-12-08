import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { LoginForm } from './login-form';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const username = () => screen.getByLabelText('Tên đăng nhập') as HTMLInputElement;
const password = () => screen.getByLabelText('Mật khẩu', { selector: 'input' }) as HTMLInputElement;
const submit = () => screen.getByRole('button', { name: 'Đăng nhập' }) as HTMLButtonElement;

function fill() {
  fireEvent.change(username(), { target: { value: 'admin' } });
  fireEvent.change(password(), { target: { value: 'sai-mat-khau' } });
}

describe('LoginForm', () => {
  it('nút disabled cho tới khi đủ 2 field; field user không phải type email', () => {
    render(<LoginForm next="/" />);
    expect(submit().disabled).toBe(true);
    expect(username().type).toBe('text');
    fill();
    expect(submit().disabled).toBe(false);
  });

  it('sai mật khẩu: alert trung tính, giữ tên, xoá và focus lại mật khẩu', async () => {
    const body = JSON.stringify({ error: { code: 'UNAUTHENTICATED', message: 'x' } });
    vi.stubGlobal('fetch', vi.fn(async () => new Response(body, { status: 401 })));
    render(<LoginForm next="/" />);
    fill();
    fireEvent.click(submit());
    expect((await screen.findByRole('alert')).textContent).toBe('Tên đăng nhập hoặc mật khẩu không đúng.');
    expect(username().value).toBe('admin');
    expect(password().value).toBe('');
    await waitFor(() => expect(document.activeElement).toBe(password()));
  });

  it('429: báo thử lại sau', async () => {
    const body = JSON.stringify({ error: { code: 'RATE_LIMITED', message: 'x' } });
    vi.stubGlobal('fetch', vi.fn(async () => new Response(body, { status: 429 })));
    render(<LoginForm next="/" />);
    fill();
    fireEvent.click(submit());
    expect((await screen.findByRole('alert')).textContent).toContain('thử lại sau');
  });

  it('hiện/ẩn mật khẩu đổi aria-label và aria-pressed', () => {
    render(<LoginForm next="/" />);
    fireEvent.click(screen.getByRole('button', { name: 'Hiện mật khẩu' }));
    expect(password().type).toBe('text');
    expect(screen.getByRole('button', { name: 'Ẩn mật khẩu' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('không có link đăng ký hay remember-me', () => {
    render(<LoginForm next="/" />);
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.queryByRole('checkbox')).toBeNull();
  });
});
