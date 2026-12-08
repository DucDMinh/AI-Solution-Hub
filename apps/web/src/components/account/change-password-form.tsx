'use client';

import * as React from 'react';
import { LoaderCircle } from 'lucide-react';
import { PasswordField } from '@/components/auth/password-field';
import { useOnline } from '@/components/layout/offline-banner';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api-client';
import { changePassword, getSession } from '@/lib/session';
import { redirectToLogin } from '@/lib/use-resource';
import { StrengthMeter } from './strength-meter';

type Field = 'current' | 'next' | 'confirm';
type Errors = Partial<Record<Field | 'form', string>>;

export function validatePasswordChange(values: Record<Field, string>): Errors {
  const errors: Errors = {};
  if (!values.current) errors.current = 'Nhập mật khẩu hiện tại.';
  if (values.next.length < 8 || !/\d/.test(values.next)) errors.next = 'Tối thiểu 8 ký tự và có ít nhất 1 số.';
  if (values.confirm !== values.next) errors.confirm = 'Mật khẩu xác nhận không khớp.';
  return errors;
}

/** API trả 401 cho cả sai mật khẩu hiện tại lẫn hết phiên: hỏi lại session để phân biệt. */
async function toErrors(error: unknown): Promise<Errors> {
  if (error instanceof ApiError && error.status === 401) {
    const session = await getSession();
    if (session.authenticated) return { current: 'Mật khẩu hiện tại không đúng.' };
    redirectToLogin();
    return {};
  }
  return { form: 'Chưa đổi được mật khẩu. Vui lòng thử lại.' };
}

function useChangePassword() {
  const [values, setValues] = React.useState<Record<Field, string>>({ current: '', next: '', confirm: '' });
  const [errors, setErrors] = React.useState<Errors>({});
  const [saving, setSaving] = React.useState(false);
  const currentRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (errors.current && !saving) currentRef.current?.focus();
  }, [errors, saving]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const invalid = validatePasswordChange(values);
    setErrors(invalid);
    if (saving || Object.keys(invalid).length > 0) return;
    setSaving(true);
    try {
      await changePassword(values.current, values.next);
      // API thu hồi mọi phiên sau khi đổi, nên phải đăng nhập lại.
      window.location.assign('/login?changed=1');
    } catch (caught) {
      setErrors(await toErrors(caught).catch(() => ({ form: 'Chưa đổi được mật khẩu. Vui lòng thử lại.' })));
      setSaving(false);
    }
  }

  const bind = (field: Field) => ({
    value: values[field],
    disabled: saving,
    error: errors[field],
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => setValues({ ...values, [field]: event.target.value }),
  });

  return { values, errors, saving, currentRef, submit, bind };
}

export function ChangePasswordForm() {
  const form = useChangePassword();
  const online = useOnline();
  return (
    <form method="post" onSubmit={form.submit} noValidate aria-busy={form.saving} className="flex flex-col gap-4">
      <PasswordField ref={form.currentRef} id="current-password" label="Mật khẩu hiện tại" autoComplete="current-password" {...form.bind('current')} />
      <PasswordField id="new-password" label="Mật khẩu mới" autoComplete="new-password" helper="Tối thiểu 8 ký tự, có số." {...form.bind('next')} />
      <StrengthMeter password={form.values.next} />
      <PasswordField id="confirm-password" label="Xác nhận mật khẩu mới" autoComplete="new-password" {...form.bind('confirm')} />
      {form.errors.form ? <p role="alert" className="text-sm text-[var(--danger-ink)]">{form.errors.form}</p> : null}
      <p className="text-xs text-ink-muted">Sau khi đổi, bạn sẽ đăng nhập lại bằng mật khẩu mới.</p>
      <Button type="submit" disabled={form.saving || !online} className="self-start">
        {form.saving ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : null}
        Cập nhật mật khẩu
      </Button>
    </form>
  );
}
