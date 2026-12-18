'use client';

import * as React from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { TagDot } from '@/components/tags/tag-dot';
import { cn } from '@/lib/utils';

interface LibrarySelectProps<Value extends string> {
  label: string;
  displayValue: string;
  /** `count` hiển thị cạnh nhãn nhưng không thuộc tên lựa chọn (typeahead và nhãn nút chỉ dùng `label`). */
  options: readonly { value: Value; label: string; description?: string; count?: number; color?: string | null }[];
  selected: readonly Value[];
  onSelect: (value: Value) => void;
  multiple?: boolean;
  className?: string;
  /** Giữ danh sách trong luồng cuộn của biểu mẫu trong dialog. */
  inline?: boolean;
  required?: boolean;
  /** Pill (CR-032): nút tròn bo góc + badge số đã chọn; panel rộng cố định, mobile thành bottom-sheet. */
  pill?: boolean;
  /** Số giá trị đang chọn của nhóm — chỉ dùng cho pill (`0`/không truyền = ẩn badge). */
  badgeCount?: number;
}

const TYPEAHEAD_TIMEOUT = 500;
const PANEL_GAP = 4;

const PILL_PANEL_WIDTH = 288;

function panelPlacement(trigger: HTMLButtonElement) {
  const bounds = trigger.getBoundingClientRect();
  const viewportHeight = window.innerHeight;
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  // 18rem: đủ 6 lựa chọn cao 44px (Số bài/trang 5–30) mà không phải cuộn.
  const preferredHeight = Math.min(18 * rem, viewportHeight * 0.45);
  const topSpace = bounds.top - PANEL_GAP;
  const bottomSpace = viewportHeight - bounds.bottom - PANEL_GAP;
  const above = bottomSpace < preferredHeight && topSpace > bottomSpace;
  return {
    above,
    maxHeight: Math.max(0, Math.min(preferredHeight, above ? topSpace : bottomSpace)),
    // Panel pill (288px) mở sang trái khi nút nằm sát mép phải, tránh tràn viewport.
    alignRight: bounds.left + PILL_PANEL_WIDTH > window.innerWidth,
  };
}

export function LibrarySelect<Value extends string>({
  label, displayValue, options, selected, onSelect, multiple = false, className, inline = false, required, pill = false, badgeCount = 0,
}: LibrarySelectProps<Value>) {
  const id = React.useId();
  const root = React.useRef<HTMLDivElement>(null);
  const trigger = React.useRef<HTMLButtonElement>(null);
  const listbox = React.useRef<HTMLDivElement>(null);
  const typeahead = React.useRef({ text: '', at: 0 });
  const [open, setOpen] = React.useState(false);
  const [placement, setPlacement] = React.useState({ above: false, maxHeight: 0, alignRight: false });
  const [activeValue, setActiveValue] = React.useState<Value>();
  // Metadata can insert or reorder options while the menu is open.
  const activeIndex = options.findIndex((option) => option.value === activeValue);
  const selectedIndex = options.findIndex((option) => selected.includes(option.value));
  const active = activeIndex >= 0 ? activeIndex : Math.min(Math.max(0, selectedIndex), options.length - 1);
  const activeId = active >= 0 ? `${id}-option-${active}` : undefined;

  React.useEffect(() => {
    if (!open) return;
    function dismiss(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    function reposition() {
      if (!inline && trigger.current) setPlacement(panelPlacement(trigger.current));
    }
    document.addEventListener('pointerdown', dismiss);
    window.addEventListener('resize', reposition);
    window.addEventListener('scroll', reposition, { passive: true });
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      window.removeEventListener('resize', reposition);
      window.removeEventListener('scroll', reposition);
    };
  }, [open, inline]);

  // Inline trong dialog: đưa cả listbox vào vùng nhìn của form trước (effect khai báo trước chạy trước),
  // rồi mới cuộn tới option đang active bên trong listbox.
  React.useEffect(() => {
    if (open && inline) listbox.current?.scrollIntoView?.({ block: 'nearest' });
  }, [open, inline]);

  React.useEffect(() => {
    if (open && activeId) document.getElementById(activeId)?.scrollIntoView?.({ block: 'nearest' });
  }, [open, activeId]);

  function activate(index: number) {
    setActiveValue(options[index]?.value);
  }

  function show(index = Math.max(0, selectedIndex)) {
    if (!inline && trigger.current) setPlacement(panelPlacement(trigger.current));
    activate(index);
    setOpen(true);
  }

  function choose(value: Value) {
    onSelect(value);
    // Chọn đơn: đóng + trả focus. Chọn nhiều (pill): giữ panel mở để tích tiếp,
    // focus vẫn ở nút; đóng bằng Escape/click ngoài/click nút.
    if (!multiple) {
      setOpen(false);
      trigger.current?.focus();
    }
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
      if (open) activate(index);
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
          activate(Math.min(options.length - 1, Math.max(0, active + step)));
        } else {
          show();
        }
        return;
      }
      case 'Home':
      case 'End':
        event.preventDefault();
        if (open) activate(event.key === 'Home' ? 0 : options.length - 1);
        else show(event.key === 'Home' ? 0 : options.length - 1);
        return;
      case 'Escape':
        if (open) {
          event.preventDefault();
          event.stopPropagation();
          setOpen(false);
          trigger.current?.focus();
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

  const pillActive = pill && (open || badgeCount > 0);
  return (
    <div ref={root} className={cn('relative min-w-0', pill && 'shrink-0', className)}>
      <button
        ref={trigger}
        type="button"
        role="combobox"
        aria-label={badgeCount > 0 ? `${label}, ${badgeCount} đã chọn` : label}
        aria-required={required}
        aria-expanded={open}
        aria-controls={open ? `${id}-options` : undefined}
        aria-activedescendant={open ? activeId : undefined}
        onClick={() => open ? setOpen(false) : show()}
        onKeyDown={onKeyDown}
        onBlur={() => setOpen(false)}
        className={cn(
          'flex min-h-11 w-full min-w-0 items-center justify-between gap-2 text-left text-base text-ink sm:text-sm',
          pill
            ? cn(
                'rounded-[var(--radius-pill)] border px-3.5 whitespace-nowrap',
                pillActive ? 'border-brand bg-brand-soft font-semibold text-brand' : 'border-input bg-surface hover:bg-surface-sage',
              )
            : 'rounded-[var(--radius-md)] border border-input bg-surface px-3 hover:bg-surface-sage',
        )}
      >
        <span className="truncate">{displayValue}</span>
        {pill && badgeCount > 0 ? (
          <span aria-hidden="true" className="inline-flex h-[18px] min-w-[18px] shrink-0 items-center justify-center rounded-[var(--radius-pill)] bg-brand px-1 text-xs font-bold text-white tabular-nums">
            {badgeCount}
          </span>
        ) : null}
        <ChevronDown aria-hidden="true" className={cn('size-4 shrink-0', pillActive ? 'text-brand' : 'text-ink-muted', open && 'rotate-180')} />
      </button>
      {open ? (
        <div
          ref={listbox}
          id={`${id}-options`}
          role="listbox"
          // Chrome cho vùng cuộn nhận Tab; -1 để Tab đi thẳng tới điều khiển kế tiếp thay vì mất focus khi list đóng.
          tabIndex={-1}
          // Nhấn/kéo thanh cuộn không được lấy focus của nút, nếu không onBlur đóng list.
          onMouseDown={(event) => event.preventDefault()}
          aria-label={label}
          aria-multiselectable={multiple || undefined}
          style={inline ? undefined : {
            maxHeight: placement.maxHeight,
            marginBottom: placement.above ? PANEL_GAP : undefined,
            marginTop: placement.above ? undefined : PANEL_GAP,
          }}
          className={cn(
            'overflow-y-auto overscroll-contain rounded-[var(--radius-lg)] border border-line bg-surface p-1 shadow-lg',
            inline
              ? 'mt-1 max-h-[min(12rem,40dvh)]'
              : 'absolute z-30',
            !inline && (pill
              ? cn(
                  // Đến 700px hàng lọc là vùng cuộn ngang (overflow kẹp panel): panel thành bottom-sheet cố định
                  // ra ngoài hàng. Mốc `max-[701px]`/`min-[701px]` bù khít nhau (cùng mốc với hàng ở library-filters).
                  'w-72 max-w-[calc(100vw-2rem)] max-[701px]:fixed max-[701px]:inset-x-4 max-[701px]:bottom-4 max-[701px]:top-auto max-[701px]:w-auto',
                  placement.alignRight ? 'right-0' : 'left-0',
                  placement.above ? 'min-[701px]:bottom-full' : 'min-[701px]:top-full',
                )
              : cn('inset-x-0 rounded-[var(--radius-md)]', placement.above ? 'bottom-full' : 'top-full')),
          )}
        >
          {options.map((option, index) => {
            const checked = selected.includes(option.value);
            const countId = option.count === undefined ? undefined : `${id}-count-${index}`;
            const descriptionId = option.description ? `${id}-description-${index}` : undefined;
            return (
              <div
                key={option.value}
                id={`${id}-option-${index}`}
                role="option"
                aria-selected={checked}
                aria-describedby={[descriptionId, countId].filter(Boolean).join(' ') || undefined}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(option.value)}
                className={cn(
                  'flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-sm)] px-2 py-1.5 text-sm [overflow-wrap:anywhere]',
                  checked && 'bg-brand-soft font-semibold text-brand',
                  index === active && 'ring-1 ring-inset ring-brand',
                  !checked && 'hover:bg-surface-sage',
                )}
              >
                {pill && multiple ? (
                  <span aria-hidden="true" className={cn('grid size-[18px] shrink-0 place-items-center rounded-[5px] border', checked ? 'border-brand bg-brand text-white' : 'border-line-strong bg-surface text-transparent')}>
                    <Check aria-hidden="true" className="size-3" />
                  </span>
                ) : null}
                <TagDot color={option.color} />
                {descriptionId ? (
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{option.label}</span>
                    <span id={descriptionId} className="block text-xs font-normal text-ink-muted">{option.description}</span>
                  </span>
                ) : <span className="min-w-0 flex-1">{option.label}</span>}
                {countId ? (
                  <span id={countId} aria-hidden="true" className={cn('shrink-0 tabular-nums', !checked && 'text-ink-muted')}>
                    {option.count}
                  </span>
                ) : null}
                {checked && !(pill && multiple) ? <Check aria-hidden="true" className="size-4 shrink-0" /> : null}
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
