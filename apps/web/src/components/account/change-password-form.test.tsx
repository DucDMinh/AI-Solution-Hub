import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ChangePasswordForm, validatePasswordChange } from './change-password-form';
import { passwordStrength } from './strength-meter';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const field = (label: string) => screen.getByLabelText(label, { selector: 'input' }) as HTMLInputElement;

describe('đổi mật khẩu', () => {
  it('validate ≥8 ký tự, có số, khớp xác nhận', () => {
    expect(validatePasswordChange({ current: 'a', next: 'abcdefgh', confirm: 'abcdefgh' }).next).toBeTruthy();
    expect(validatePasswordChange({ current: 'a', next: 'abc1', confirm: 'abc1' }).next).toBeTruthy();
    expect(validatePasswordChange({ current: 'a', next: 'abcdefg1', confirm: 'khac' }).confirm).toBeTruthy();
    expect(validatePasswordChange({ current: 'a', next: 'abcdefg1', confirm: 'abcdefg1' })).toEqual({});
  });

  it('strength 3 mức', () => {
    expect(passwordStrength('abc')).toBe('weak');
    expect(passwordStrength('abcdefg1')).toBe('medium');
    expect(passwordStrength('Abcdefghij1!')).toBe('strong');
  });

  it('sai mật khẩu hiện tại: lỗi đúng field, focus lại, giữ mật khẩu mới', async () => {
    vi.stubGlobal('fetch', vi.fn(async (path: string) =>
      path.endsWith('/session')
        ? new Response(JSON.stringify({ data: { authenticated: true, user: { username: 'admin' } } }))
        : new Response(JSON.stringify({ error: { code: 'UNAUTHENTICATED', message: 'x' } }), { status: 401 }),
    ));
    render(<ChangePasswordForm />);
    fireEvent.change(field('Mật khẩu hiện tại'), { target: { value: 'sai' } });
    fireEvent.change(field('Mật khẩu mới'), { target: { value: 'abcdefg1' } });
    fireEvent.change(field('Xác nhận mật khẩu mới'), { target: { value: 'abcdefg1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cập nhật mật khẩu' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Mật khẩu hiện tại không đúng.');
    await waitFor(() => expect(document.activeElement).toBe(field('Mật khẩu hiện tại')));
    expect(field('Mật khẩu mới').value).toBe('abcdefg1');
  });
});
