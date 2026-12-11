'use client';

import * as React from 'react';
import { CalendarDays, ListFilter, Star, X } from 'lucide-react';
import { usePicks } from '@/components/layout/picks-provider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { FilterCounts } from '@/lib/filter-counts';
import { BOOLEAN_FILTER_KEYS, clearedQuery, FILTER_KEYS, FILTER_VALUES, selectedFilterValues, todayInVietnam, type FilterKey, type LibraryQuery } from '@/lib/library-query';
import { FEASIBILITY, SCALE_LABEL, STATUS, TECH_LABEL } from '@/lib/solution-view';
import { labelFor, tagOptions, type TagGroup, type TagOption } from '@/lib/use-tags';
import { LibrarySelect } from './library-select';

const FIELD_LABEL: Record<FilterKey, string> = {
  domain: 'Lĩnh vực',
  techType: 'Công nghệ',
  scaleTier: 'Quy mô',
  status: 'Trạng thái',
  feasibility: 'Khả thi',
  tags: 'Thẻ',
  shortlisted: 'Danh sách rút gọn',
  liked: 'Đã thích',
  read: 'Đã đọc',
};

const ENUM_LABEL: Partial<Record<FilterKey, Record<string, string>>> = {
  techType: TECH_LABEL,
  scaleTier: SCALE_LABEL,
  status: { new: STATUS.new.label, archive: STATUS.archive.label },
  feasibility: {
    feasible: FEASIBILITY.feasible.label,
    pending: FEASIBILITY.pending.label,
    not_feasible: FEASIBILITY.not_feasible.label,
  },
  shortlisted: { '1': 'Chỉ mục đã chọn' },
};

const booleanFilters: ReadonlySet<FilterKey> = new Set(BOOLEAN_FILTER_KEYS);
const SELECT_KEYS = FILTER_KEYS.filter((key) => !booleanFilters.has(key));

function optionsFor(key: FilterKey, groups: TagGroup[]): TagOption[] {
  if (key === 'domain') return tagOptions(groups, 'domain');
  if (key === 'tags') return tagOptions(groups, 'device_tag', 'custom_tag');
  const definitions = tagOptions(groups, key === 'techType' ? 'tech_type' : key === 'scaleTier' ? 'scale_tier' : '');
  return (FILTER_VALUES[key] ?? []).map((value) => definitions.find(({ slug }) => slug === value)
    ?? { slug: value, displayLabel: ENUM_LABEL[key]?.[value] ?? value });
}

interface LibraryFiltersProps {
  query: LibraryQuery;
  groups: TagGroup[];
  onChange: (next: LibraryQuery) => void;
}

type FilterCountsProps = { counts: FilterCounts; countedGroups: TagGroup[] };
type FilterSelectProps = LibraryFiltersProps & FilterCountsProps & { field: FilterKey };

function FilterSelect({ field, query, groups, counts, countedGroups, onChange }: FilterSelectProps) {
  const selected = selectedFilterValues(query, field);
  const choices = new Map<string, TagOption>();
  for (const option of optionsFor(field, groups)) {
    if (option.isActive !== false && !choices.has(option.slug)) choices.set(option.slug, option);
  }
  const tagCounts = field === 'domain' || field === 'tags'
    ? new Map(optionsFor(field, countedGroups).map(({ slug, count }) => [slug, count]))
    : undefined;
  const options = [
    { value: '', label: 'Tất cả' },
    ...[...choices.values()].map(({ slug, displayLabel }) => ({
      value: slug, label: displayLabel, count: counts[field]?.[slug] ?? tagCounts?.get(slug),
    })),
  ];

  return (
    <LibrarySelect
      pill
      label={`Lọc theo ${FIELD_LABEL[field]}`}
      displayValue={FIELD_LABEL[field]}
      options={options}
      selected={selected.length ? selected : ['']}
      badgeCount={selected.length}
      multiple
      onSelect={(value) => {
        // "Tất cả" reset cả nhóm; tích lại giá trị đã chọn thì bỏ nó (checkbox trong popover).
        const next = !value
          ? []
          : selected.includes(value)
            ? selected.filter((item) => item !== value)
            : [...selected, value];
        onChange({ ...query, [field]: next.join(',') || undefined });
      }}
    />
  );
}

type DateKey = 'updatedFrom' | 'updatedTo';

const DATE_FIELDS: readonly { key: DateKey; label: string }[] = [
  { key: 'updatedFrom', label: 'Từ ngày' }, { key: 'updatedTo', label: 'Đến ngày' },
];

/**
 * Pill "Khoảng ngày" mở popover 2 ô ngày (CR-032): nháp trong popover, "Áp dụng" mới ghi URL, "Xóa" bỏ cả khoảng; Escape/click ngoài đóng và trả focus về nút. CR-033: hai ô `max` = hôm nay (giờ VN), ô Đến `min` theo ô Từ; bấm "Áp dụng" khoảng sai thì không ghi URL, giữ popover mở, focus ô sai — không message, không disable nút.
 */
function DateRangeFilter({ query, onChange }: LibraryFiltersProps) {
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
          className={`absolute top-full z-30 mt-1 w-72 max-w-[calc(100vw-2rem)] rounded-[var(--radius-lg)] border border-line bg-surface p-3 shadow-lg max-sm:fixed max-sm:inset-x-4 max-sm:bottom-4 max-sm:top-auto max-sm:w-auto ${alignRight ? 'right-0' : 'left-0'}`}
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
function dateRangeLabel(from: string | undefined, to: string | undefined): string | null {
  if (from && to) return `Cập nhật: từ ${formatChipDate(from)} đến ${formatChipDate(to)}`;
  if (from) return `Cập nhật: từ ${formatChipDate(from)}`;
  if (to) return `Cập nhật: đến ${formatChipDate(to)}`;
  return null;
}

function ActiveFilters({ query, groups, onChange }: LibraryFiltersProps) {
  const chips = FILTER_KEYS.flatMap((key) =>
    selectedFilterValues(query, key).map((value) => ({
      key, value, text: key === 'liked' || key === 'read' ? FIELD_LABEL[key] : `${FIELD_LABEL[key]}: ${labelFor(optionsFor(key, groups), value)}`,
    })),
  );
  const search = query.search.trim();
  const dates = dateRangeLabel(query.updatedFrom, query.updatedTo);
  if (chips.length === 0 && !search && !dates) return null;
  const remove = (key: FilterKey, value: string) => {
    const rest = selectedFilterValues(query, key).filter((item) => item !== value).join(',');
    onChange({ ...query, [key]: rest || undefined });
  };
  const items = [
    ...(search ? [{ id: 'search', text: `Tìm: ${search}`, onRemove: () => onChange({ ...query, search: '' }) }] : []),
    ...(dates ? [{ id: 'dates', text: dates, onRemove: () => onChange({ ...query, updatedFrom: undefined, updatedTo: undefined }) }] : []),
    ...chips.map((chip) => ({ id: `${chip.key}:${chip.value}`, text: chip.text, onRemove: () => remove(chip.key, chip.value) })),
  ];
  return (
    <ul aria-label="Điều kiện đang lọc" className="flex flex-wrap items-center gap-2">
      {items.map((item) => (
        <li key={item.id}>
          <button
            type="button"
            aria-label={`Bỏ điều kiện ${item.text}`}
            onClick={item.onRemove}
            className="flex min-h-11 items-center gap-2 rounded-[var(--radius-pill)] border border-brand bg-brand-soft px-3 text-sm text-brand"
          >
            {item.text} <X aria-hidden="true" className="size-4" />
          </button>
        </li>
      ))}
      <li>
        <Button variant="outline" onClick={() => onChange(clearedQuery(query))}>Xóa lọc</Button>
      </li>
    </ul>
  );
}

function ShortlistToggle({ query, onChange }: LibraryFiltersProps) {
  const active = query.shortlisted === '1';
  const picks = usePicks();
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={picks.ready ? `Chỉ mục đã chọn, ${picks.shortlist.size} giải pháp` : 'Chỉ mục đã chọn'}
      onClick={() => onChange({ ...query, shortlisted: active ? undefined : '1' })}
      className={
        active
          ? 'flex min-h-11 shrink-0 items-center gap-1.5 rounded-[var(--radius-pill)] border border-brand bg-brand-soft px-3.5 text-sm font-semibold whitespace-nowrap text-brand'
          : 'flex min-h-11 shrink-0 items-center gap-1.5 rounded-[var(--radius-pill)] border border-input bg-surface px-3.5 text-sm font-semibold whitespace-nowrap text-ink hover:bg-surface-sage'
      }
    >
      <Star aria-hidden="true" className="size-4 shrink-0 text-[var(--warn-ink)]" />
      Đã chọn
      {picks.ready ? (
        <span aria-hidden="true" className="tabular-nums">{picks.shortlist.size}</span>
      ) : null}
    </button>
  );
}

export function LibraryFilters(props: LibraryFiltersProps & FilterCountsProps) {
  return (
    <div className="flex flex-col gap-3">
      <div role="group" aria-label="Bộ lọc" className="mt-3 flex flex-wrap items-center gap-2 border-t border-dashed border-line-soft pt-3">
        <span aria-hidden="true" className="inline-flex items-center gap-1.5 pr-1 text-xs font-bold tracking-wider text-ink-faint uppercase">
          <ListFilter aria-hidden="true" className="size-4" />
          Lọc
        </span>
        {SELECT_KEYS.map((key) => <FilterSelect key={key} field={key} {...props} />)}
        <ShortlistToggle {...props} />
        <DateRangeFilter {...props} />
      </div>
      <ActiveFilters {...props} />
    </div>
  );
}
