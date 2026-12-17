import * as React from 'react';
import { cn } from '@/lib/utils';

type ButtonVariant = 'default' | 'secondary' | 'outline' | 'ghost' | 'destructive';
type ButtonSize = 'default' | 'sm' | 'lg' | 'icon';

interface ButtonBaseProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

interface IconButtonProps extends ButtonBaseProps {
  size: 'icon';
  /** Required for icon-only buttons. */
  'aria-label': string;
}

interface LabeledButtonProps extends ButtonBaseProps {
  size?: Exclude<ButtonSize, 'icon'>;
  /** Required for icon-only buttons; provide aria-label when size="icon". */
  'aria-label'?: string;
}

export type ButtonProps = IconButtonProps | LabeledButtonProps;

// Theo .btn của mẫu NTA v2. cn() không merge class, nên viền khai riêng từng variant (tránh border-transparent xung đột).
// outline = nút trung tính (.quiet trong mẫu), không phải viền brand. ghost = nền trong suốt như trước.
const variantClass: Record<ButtonVariant, string> = {
  default: 'border border-transparent text-surface [background-image:var(--grad)] hover:brightness-95',
  secondary: 'border border-transparent bg-lav text-brand-ink hover:bg-lav-2',
  outline: 'border border-line-strong bg-surface text-ink hover:bg-lav',
  ghost: 'border border-transparent text-brand-ink hover:bg-lav',
  destructive: 'border border-transparent bg-destructive text-destructive-foreground hover:brightness-95',
};

const sizeClass: Record<ButtonSize, string> = {
  default: 'min-h-11 px-5 py-2',
  sm: 'min-h-11 px-3 py-1 text-sm',
  lg: 'min-h-11 px-5 py-2',
  icon: 'size-11 p-0',
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant = 'default', size = 'default', type = 'button', ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        'inline-flex min-h-11 items-center justify-center gap-[9px] rounded-[var(--radius-md)] text-sm font-semibold whitespace-nowrap transition-[filter,background-color] disabled:pointer-events-none disabled:opacity-50',
        variantClass[variant],
        sizeClass[size],
        className,
      )}
      data-icon-only={size === 'icon' ? true : undefined}
      {...props}
    />
  );
});
