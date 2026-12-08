'use client';

import * as React from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Input, type InputProps } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface PasswordFieldProps extends Omit<InputProps, 'id' | 'type'> {
  id: string;
  label: string;
  helper?: string;
  error?: string;
}

export const PasswordField = React.forwardRef<HTMLInputElement, PasswordFieldProps>(function PasswordField(
  { id, label, helper, error, ...props },
  ref,
) {
  const [visible, setVisible] = React.useState(false);
  const [capsLock, setCapsLock] = React.useState(false);
  const hint = capsLock ? 'Caps Lock đang bật' : helper;
  const describedBy = [hint ? `${id}-hint` : '', error ? `${id}-error` : ''].join(' ').trim();
  const detectCapsLock = (event: React.KeyboardEvent) => setCapsLock(event.getModifierState?.('CapsLock') ?? false);

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex gap-2">
        <Input
          ref={ref}
          id={id}
          type={visible ? 'text' : 'password'}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          onKeyDown={detectCapsLock}
          onKeyUp={detectCapsLock}
          {...props}
        />
        <button
          type="button"
          aria-label={visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
          aria-pressed={visible}
          onClick={() => setVisible((value) => !value)}
          className="flex size-11 shrink-0 items-center justify-center rounded-[var(--radius-md)] border border-input bg-surface"
        >
          {visible ? <EyeOff aria-hidden="true" className="size-5" /> : <Eye aria-hidden="true" className="size-5" />}
        </button>
      </div>
      {hint ? <p id={`${id}-hint`} className="text-xs text-ink-muted">{hint}</p> : null}
      {error ? <p id={`${id}-error`} role="alert" className="text-xs text-[var(--danger-ink)]">{error}</p> : null}
    </div>
  );
});
