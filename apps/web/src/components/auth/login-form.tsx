'use client';

import * as React from 'react';
import { LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiError } from '@/lib/api-client';
import { login } from '@/lib/session';
import { PasswordField } from './password-field';

function errorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 401) return 'Tên đăng nhập hoặc mật khẩu không đúng.';
  if (error instanceof ApiError && error.status === 429) return 'Bạn đã thử đăng nhập quá nhiều lần. Vui lòng thử lại sau.';
  return 'Không đăng nhập được. Kiểm tra kết nối rồi thử lại.';
}

/** `next` đã qua safeNext ở server component. */
function useLogin(next: string) {
  const [username, setUsername] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string>();
  const passwordRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (error && !submitting) passwordRef.current?.focus();
  }, [error, submitting]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (submitting || !username || !password) return;
    setSubmitting(true);
    setError(undefined);
    try {
      await login(username, password);
      window.location.assign(next);
    } catch (caught) {
      setError(errorMessage(caught));
      setPassword('');
      setSubmitting(false);
    }
  }

  return { username, setUsername, password, setPassword, submitting, error, passwordRef, submit };
}

export function LoginForm({ next, notice }: { next: string; notice?: string }) {
  const form = useLogin(next);
  return (
    <form method="post" onSubmit={form.submit} aria-busy={form.submitting} className="flex flex-col gap-4">
      {form.error ? (
        <p role="alert" className="rounded-[var(--radius-md)] bg-[var(--danger-bg)] p-3 text-sm text-[var(--danger-ink)]">{form.error}</p>
      ) : notice ? (
        <p role="status" className="rounded-[var(--radius-md)] bg-[var(--info-bg)] p-3 text-sm text-[var(--info-ink)]">{notice}</p>
      ) : null}
      <div className="flex flex-col gap-2">
        <Label htmlFor="username">Tên đăng nhập</Label>
        <Input
          id="username"
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          value={form.username}
          disabled={form.submitting}
          onChange={(event) => form.setUsername(event.target.value)}
        />
      </div>
      <PasswordField
        ref={form.passwordRef}
        id="password"
        name="password"
        label="Mật khẩu"
        autoComplete="current-password"
        value={form.password}
        disabled={form.submitting}
        onChange={(event) => form.setPassword(event.target.value)}
      />
      <Button type="submit" disabled={form.submitting || !form.username || !form.password} className="w-full">
        {form.submitting ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : null}
        {form.submitting ? 'Đang đăng nhập' : 'Đăng nhập'}
      </Button>
    </form>
  );
}
