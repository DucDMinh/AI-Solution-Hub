'use client';

import * as React from 'react';
import { CalendarDays } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { todayInVietnam, type LibraryQuery } from '@/lib/library-query';

/** Props tối thiểu của bộ lọc khoảng ngày; tách riêng để không import vòng với library-filters. */
interface DateRangeFilterProps {
  query: LibraryQuery;
  onChange: (next: LibraryQuery) => void;
}
type DateKey = 'updatedFrom' | 'updatedTo';

const DATE_FIELDS: readonly { key: DateKey; label: string }[] = [
  { key: 'updatedFrom', label: 'Từ ngày' }, { key: 'updatedTo', label: 'Đến ngày' },
];

/**
 * Pill "Khoảng ngày" mở popover 2 ô ngày (CR-032): nháp trong popover, "Áp dụng" mới ghi URL, "Xóa" bỏ cả khoảng; Escape/click ngoài đóng và trả focus về nút. CR-033: hai ô `max` = hôm nay (giờ VN), ô Đến `min` theo ô Từ; bấm "Áp dụng" khoảng sai thì không ghi URL, giữ popover mở, focus ô sai — không message, không disable nút.
 */
export function DateRangeFilter({ query, onChange }: DateRangeFilterProps) {
  const [open, setOpen] = React.useState(false);
  const [alignRight, setAlignRight] = React.useState(false);
  const [draft, setDraft] = React.useState<Record<DateKey, string>>({ updatedFrom: '', updatedTo: '' });
  const rootRef = React.useRef<HTMLDivElement>(null);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const fromRef = React.useRef<HTMLInputElement>(null);
  const toRef = React.useRef<HTMLInputElement>(null);
  const panelId = React.useId();
  const hasDates = Boolean(query.updatedFrom || query.updatedTo);
  const today = todayInVietnam();

  React.useEffect(() => {
    if (open) setDraft({ updatedFrom: query.updatedFrom ?? '', updatedTo: query.updatedTo ?? '' });
  }, [open, query.updatedFrom, query.updatedTo]);

  React.useEffect(() => {
    if (!open) return;
    function dismiss(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    // Escape phải đóng được cả khi focus còn ở trigger (mở bằng bàn phím), không chỉ khi đã vào panel.
    function onKey(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    }
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  function closeAndRefocus() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  function apply(from: string, to: string) {
    const fromInvalid = from > today;
    const toInvalid = to !== '' && (to > today || to < from);
    if (fromInvalid || toInvalid) return (fromInvalid ? fromRef : toRef).current?.focus();
    onChange({ ...query, updatedFrom: from || undefined, updatedTo: to || undefined });
    closeAndRefocus();
  }

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={hasDates ? 'Khoảng ngày cập nhật, đang áp dụng khoảng ngày' : 'Khoảng ngày cập nhật'}
        onClick={() => {
          if (!open && triggerRef.current) {
            setAlignRight(triggerRef.current.getBoundingClientRect().left + 320 > window.innerWidth);
          }
          setOpen((value) => !value);
        }}
        className={
          hasDates || open
            ? 'flex min-h-11 items-center gap-1.5 rounded-[var(--radius-pill)] border border-brand bg-brand-soft px-3.5 text-sm font-semibold whitespace-nowrap text-brand'
            : 'flex min-h-11 items-center gap-1.5 rounded-[var(--radius-pill)] border border-input bg-surface px-3.5 text-sm whitespace-nowrap text-ink hover:bg-surface-sage'
        }
      >
        <CalendarDays aria-hidden="true" className="size-4 shrink-0" />
        Khoảng ngày
        {hasDates ? (
          <span aria-hidden="true" className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-[var(--radius-pill)] bg-brand px-1 text-xs font-bold text-white tabular-nums">
            1
          </span>
        ) : null}
      </button>
      {open ? (
        <div
          id={panelId}
          role="dialog"
          aria-label="Lọc theo khoảng ngày cập nhật"
          className={`absolute top-full z-30 mt-1 w-72 max-w-[calc(100vw-2rem)] rounded-[var(--radius-lg)] border border-line bg-surface p-3 shadow-lg max-[701px]:fixed max-[701px]:inset-x-4 max-[701px]:bottom-4 max-[701px]:top-auto max-[701px]:w-auto ${alignRight ? 'right-0' : 'left-0'}`}
        >
          {DATE_FIELDS.map(({ key, label }) => (
            <div key={key} className="mb-2.5 flex flex-col gap-1">
              <label htmlFor={`${panelId}-${key}`} className="text-xs font-semibold text-ink-soft">{label}</label>
              <Input
                id={`${panelId}-${key}`} ref={key === 'updatedFrom' ? fromRef : toRef}
                type="date" aria-label={label}
                max={today} min={key === 'updatedTo' ? draft.updatedFrom || undefined : undefined}
                value={draft[key]}
                onChange={(event) => setDraft((current) => ({ ...current, [key]: event.target.value }))}
              />
            </div>
          ))}
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="ghost" size="sm" onClick={() => apply('', '')}>
              Xóa
            </Button>
            <Button size="sm" onClick={() => apply(draft.updatedFrom, draft.updatedTo)}>
              Áp dụng
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/**
 * `YYYY-MM-DD` → `DD/MM/YYYY` để chip khớp định dạng ô `<input type="date">` và chi tiết (vi-VN).
 * Tách chuỗi thay vì `new Date()` để không lệch timezone; chuỗi không đúng 3 phần thì giữ nguyên.
 */
function formatChipDate(value: string): string {
  const [year, month, day] = value.split('-');
  if (!year || !month || !day || year.length !== 4 || month.length !== 2 || day.length !== 2) return value;
  return `${day}/${month}/${year}`;
}

/** Nhãn chip khoảng ngày: một đầu vẫn hiển thị được đầu còn lại. */
export function dateRangeLabel(from: string | undefined, to: string | undefined): string | null {
  if (from && to) return `Cập nhật: từ ${formatChipDate(from)} đến ${formatChipDate(to)}`;
  if (from) return `Cập nhật: từ ${formatChipDate(from)}`;
  if (to) return `Cập nhật: đến ${formatChipDate(to)}`;
  return null;
}
