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

const variantClass: Record<ButtonVariant, string> = {
  default: 'bg-primary text-primary-foreground hover:bg-brand-hover',
  secondary: 'bg-secondary text-secondary-foreground hover:bg-surface-sage',
  outline: 'border border-input bg-surface hover:bg-muted',
  ghost: 'hover:bg-muted',
  destructive: 'bg-destructive text-destructive-foreground',
};

const sizeClass: Record<ButtonSize, string> = {
  default: 'min-h-11 px-4 py-2',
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
        'inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-md)] text-sm font-medium transition-colors disabled:pointer-events-none disabled:opacity-50',
        variantClass[variant],
        sizeClass[size],
        className,
      )}
      data-icon-only={size === 'icon' ? true : undefined}
      {...props}
    />
  );
});
