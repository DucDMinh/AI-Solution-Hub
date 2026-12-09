'use client';

import * as React from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

interface LibrarySelectProps<Value extends string> {
  label: string;
  displayValue: string;
  /** `count` hiển thị cạnh nhãn nhưng không thuộc tên lựa chọn (typeahead và nhãn nút chỉ dùng `label`). */
  options: readonly { value: Value; label: string; count?: number }[];
  selected: readonly Value[];
  onSelect: (value: Value) => void;
  multiple?: boolean;
  className?: string;
}

const TYPEAHEAD_TIMEOUT = 500;
const PANEL_GAP = 4;

function panelPlacement(trigger: HTMLButtonElement) {
  const bounds = trigger.getBoundingClientRect();
  const viewportHeight = window.innerHeight;
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const preferredHeight = Math.min(16 * rem, viewportHeight * 0.45);
  const topSpace = bounds.top - PANEL_GAP;
  const bottomSpace = viewportHeight - bounds.bottom - PANEL_GAP;
  const above = bottomSpace < preferredHeight && topSpace > bottomSpace;
  return {
    above,
    maxHeight: Math.max(0, Math.min(preferredHeight, above ? topSpace : bottomSpace)),
  };
}

export function LibrarySelect<Value extends string>({
  label, displayValue, options, selected, onSelect, multiple = false, className,
}: LibrarySelectProps<Value>) {
  const id = React.useId();
  const root = React.useRef<HTMLDivElement>(null);
  const trigger = React.useRef<HTMLButtonElement>(null);
  const typeahead = React.useRef({ text: '', at: 0 });
  const [open, setOpen] = React.useState(false);
  const [placement, setPlacement] = React.useState({ above: false, maxHeight: 0 });
  const [activeIndex, setActiveIndex] = React.useState(0);
  const active = Math.min(activeIndex, options.length - 1);
  const activeId = active >= 0 ? `${id}-option-${active}` : undefined;

  React.useEffect(() => {
    if (!open) return;
    function dismiss(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    function reposition() {
      if (trigger.current) setPlacement(panelPlacement(trigger.current));
    }
    document.addEventListener('pointerdown', dismiss);
    window.addEventListener('resize', reposition);
    window.addEventListener('scroll', reposition, { passive: true });
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      window.removeEventListener('resize', reposition);
      window.removeEventListener('scroll', reposition);
    };
  }, [open]);

  React.useEffect(() => {
    if (open && activeId) document.getElementById(activeId)?.scrollIntoView?.({ block: 'nearest' });
  }, [open, activeId]);

  function show(index = Math.max(0, options.findIndex((option) => selected.includes(option.value)))) {
    if (trigger.current) setPlacement(panelPlacement(trigger.current));
    setActiveIndex(index);
    setOpen(true);
  }

  function choose(value: Value) {
    setOpen(false);
    onSelect(value);
    trigger.current?.focus();
  }

  function typeAhead(key: string) {
    const now = Date.now();
    const previous = now - typeahead.current.at < TYPEAHEAD_TIMEOUT ? typeahead.current.text : '';
    const text = previous + key.toLocaleLowerCase('vi');
    typeahead.current = { text, at: now };
    const prefix = Array.from(text).every((character) => character === text[0]) ? text[0] : text;
    const start = open && prefix.length > 1 ? active : active + 1;
    for (let offset = 0; offset < options.length; offset++) {
      const index = (start + offset) % options.length;
      if (!options[index]?.label.toLocaleLowerCase('vi').startsWith(prefix)) continue;
      if (open) setActiveIndex(index);
      else show(index);
      break;
    }
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLButtonElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.nativeEvent.isComposing) return;
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        event.preventDefault();
        if (open) {
          const step = event.key === 'ArrowDown' ? 1 : -1;
          setActiveIndex(Math.min(options.length - 1, Math.max(0, active + step)));
        } else {
          show();
        }
        return;
      }
      case 'Home':
      case 'End':
        event.preventDefault();
        if (open) setActiveIndex(event.key === 'Home' ? 0 : options.length - 1);
        else show(event.key === 'Home' ? 0 : options.length - 1);
        return;
      case 'Escape':
        if (open) {
          event.preventDefault();
          event.stopPropagation();
          setOpen(false);
        }
        return;
      case 'Enter':
      case ' ':
        event.preventDefault();
        if (event.repeat) return;
        if (!open) show();
        else if (options[active]) choose(options[active].value);
        return;
      default:
        if (event.key.length === 1 && event.key.trim()) typeAhead(event.key);
    }
  }

  return (
    <div ref={root} className={cn('relative min-w-0', className)}>
      <button
        ref={trigger}
        type="button"
        role="combobox"
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? `${id}-options` : undefined}
        aria-activedescendant={open ? activeId : undefined}
        onClick={() => open ? setOpen(false) : show()}
        onKeyDown={onKeyDown}
        onBlur={() => setOpen(false)}
        className="flex min-h-11 w-full min-w-0 items-center justify-between gap-2 rounded-[var(--radius-md)] border border-input bg-surface px-3 text-left text-base text-ink hover:bg-surface-sage sm:text-sm"
      >
        <span className="truncate">{displayValue}</span>
        <ChevronDown aria-hidden="true" className={cn('size-4 shrink-0 text-ink-muted', open && 'rotate-180')} />
      </button>
      {open ? (
        <div
          id={`${id}-options`}
          role="listbox"
          aria-label={label}
          aria-multiselectable={multiple || undefined}
          style={{
            maxHeight: placement.maxHeight,
            marginBottom: placement.above ? PANEL_GAP : undefined,
            marginTop: placement.above ? undefined : PANEL_GAP,
          }}
          className={cn(
            'absolute inset-x-0 z-30 overflow-y-auto overscroll-contain rounded-[var(--radius-md)] border border-line bg-surface p-1 shadow-lg',
            placement.above ? 'bottom-full' : 'top-full',
          )}
        >
          {options.map((option, index) => {
            const checked = selected.includes(option.value);
            const countId = option.count === undefined ? undefined : `${id}-count-${index}`;
            return (
              <div
                key={option.value}
                id={`${id}-option-${index}`}
                role="option"
                aria-selected={checked}
                aria-describedby={countId}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(option.value)}
                className={cn(
                  'flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-sm)] px-2 py-1.5 text-sm [overflow-wrap:anywhere]',
                  checked && 'bg-brand-soft font-semibold text-brand',
                  index === active && 'ring-1 ring-inset ring-brand',
                  !checked && 'hover:bg-surface-sage',
                )}
              >
                <span className="min-w-0 flex-1">{option.label}</span>
                {countId ? (
                  <span id={countId} aria-hidden="true" className={cn('shrink-0 tabular-nums', !checked && 'text-ink-muted')}>
                    {option.count}
                  </span>
                ) : null}
                {checked ? <Check aria-hidden="true" className="size-4 shrink-0" /> : null}
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
