import * as React from 'react';
import { cn } from '@/lib/utils';

export interface SwitchProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'type'> {
  checked?: boolean;
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
}

export const Switch = React.forwardRef<HTMLInputElement, SwitchProps>(function Switch(
  { checked, defaultChecked, onCheckedChange, className, disabled, readOnly, ...props },
  ref,
) {
  const isControlled = checked !== undefined;

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const nextValue = (event.currentTarget as HTMLInputElement).checked;
    onCheckedChange?.(nextValue);
  };

  return (
    <label className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center">
      <input
        ref={ref}
        type="checkbox"
        role="switch"
        checked={isControlled ? checked : undefined}
        defaultChecked={!isControlled ? defaultChecked : undefined}
        disabled={disabled}
        readOnly={readOnly || (isControlled && !onCheckedChange)}
        onChange={handleChange}
        className={cn('size-5 rounded-full accent-primary disabled:opacity-50', className)}
        {...props}
      />
    </label>
  );
});
