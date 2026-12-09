'use client';

import * as React from 'react';
import { X } from 'lucide-react';
import { usePicks } from '@/components/layout/picks-provider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useFilterCounts, type FilterCounts } from '@/lib/filter-counts';
import { clearedQuery, FILTER_KEYS, FILTER_VALUES, selectedFilterValues, type FilterKey, type LibraryQuery } from '@/lib/library-query';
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

/** Shortlist là toggle một chạm, không phải select như các filter enum khác. */
const SHORTLIST_KEY: FilterKey = 'shortlisted';
const SELECT_KEYS = FILTER_KEYS.filter((key) => key !== SHORTLIST_KEY);

function optionsFor(key: FilterKey, groups: TagGroup[]): TagOption[] {
  if (key === 'domain') return tagOptions(groups, 'domain');
  if (key === 'tags') return tagOptions(groups, 'device_tag', 'custom_tag');
  return (FILTER_VALUES[key] ?? []).map((value) => ({ slug: value, displayLabel: ENUM_LABEL[key]?.[value] ?? value }));
}

interface LibraryFiltersProps {
  query: LibraryQuery;
  groups: TagGroup[];
  onChange: (next: LibraryQuery) => void;
}

/** Nhãn trên nút: chưa chọn là "tất cả", một giá trị là tên của nó, từ hai trở lên là số đã chọn. */
function triggerLabel(field: FilterKey, selected: string[], options: TagOption[]): string {
  const [first] = selected;
  if (!first) return `${FIELD_LABEL[field]}: tất cả`;
  return selected.length === 1 ? labelFor(options, first) : `${FIELD_LABEL[field]}: ${selected.length} đã chọn`;
}

type FilterSelectProps = LibraryFiltersProps & { field: FilterKey; counts: FilterCounts };

function FilterSelect({ field, query, groups, counts, onChange }: FilterSelectProps) {
  const selected = selectedFilterValues(query, field);
  const choices = optionsFor(field, groups);
  const options = [
    { value: '', label: `${FIELD_LABEL[field]}: tất cả` },
    // `domain`/`tags` mang sẵn số từ `/api/tags`; filter enum lấy số đếm phía trình duyệt.
    ...choices.map(({ slug, displayLabel, count }) => ({ value: slug, label: displayLabel, count: counts[field]?.[slug] ?? count })),
  ];

  return (
    <LibrarySelect
      label={`Lọc theo ${FIELD_LABEL[field]}`}
      displayValue={triggerLabel(field, selected, choices)}
      options={options}
      selected={selected.length ? selected : ['']}
      multiple
      onSelect={(value) => {
        const next = value ? [...new Set([...selected, value])].join(',') : '';
        onChange({ ...query, [field]: next || undefined });
      }}
      // `sm:min-w-44`: menu rộng bằng nút, nên nút ghi một giá trị ngắn vẫn phải đủ chỗ cho nhãn và số.
      className="w-full max-w-full sm:w-auto sm:min-w-44"
    />
  );
}

type DateKey = 'updatedFrom' | 'updatedTo';

const DATE_FIELDS: readonly { key: DateKey; label: string }[] = [
  { key: 'updatedFrom', label: 'Từ ngày' },
  { key: 'updatedTo', label: 'Đến ngày' },
];

/** Rỗng = bỏ điều kiện ngày; giá trị `YYYY-MM-DD` do `<input type="date">` đảm bảo đúng định dạng. */
function withDate(query: LibraryQuery, key: DateKey, value: string): LibraryQuery {
  const updated = value || undefined;
  return key === 'updatedFrom' ? { ...query, updatedFrom: updated } : { ...query, updatedTo: updated };
}

function DateRangeInputs({ query, onChange }: LibraryFiltersProps) {
  return (
    <>
      {DATE_FIELDS.map(({ key, label }) => (
        <label
          key={key}
          className="flex w-full min-w-0 flex-col gap-1 text-xs font-semibold text-ink-soft sm:w-auto sm:min-w-44"
        >
          {label}
          <Input
            type="date"
            aria-label={label}
            value={query[key] ?? ''}
            onChange={(event) => onChange(withDate(query, key, event.target.value))}
          />
        </label>
      ))}
    </>
  );
}

/** Nhãn chip khoảng ngày: một đầu vẫn hiển thị được đầu còn lại. */
function dateRangeLabel(from: string | undefined, to: string | undefined): string | null {
  if (from && to) return `Cập nhật: từ ${from} đến ${to}`;
  if (from) return `Cập nhật: từ ${from}`;
  if (to) return `Cập nhật: đến ${to}`;
  return null;
}

function ActiveFilters({ query, groups, onChange }: LibraryFiltersProps) {
  const chips = FILTER_KEYS.flatMap((key) =>
    selectedFilterValues(query, key).map((value) => ({ key, value, text: `${FIELD_LABEL[key]}: ${labelFor(optionsFor(key, groups), value)}` })),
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
        <Button variant="outline" onClick={() => onChange(clearedQuery(query))}>Xoá hết</Button>
      </li>
    </ul>
  );
}

function ShortlistToggle({ query, onChange }: LibraryFiltersProps) {
  const active = query.shortlisted === '1';
  const picks = usePicks();
  const countId = React.useId();
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-describedby={picks.ready ? countId : undefined}
      onClick={() => onChange({ ...query, shortlisted: active ? undefined : '1' })}
      className={
        active
          ? 'min-h-11 rounded-[var(--radius-pill)] border border-brand bg-brand-soft px-4 text-sm font-semibold text-brand'
          : 'min-h-11 rounded-[var(--radius-pill)] border border-input bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-sage'
      }
    >
      {ENUM_LABEL[SHORTLIST_KEY]?.['1']}
      {picks.ready ? (
        <span id={countId} aria-hidden="true" className="ml-2 tabular-nums">{picks.shortlist.size}</span>
      ) : null}
    </button>
  );
}

export function LibraryFilters(props: LibraryFiltersProps) {
  const counts = useFilterCounts();
  return (
    <div className="mb-4 flex flex-col gap-3">
      {/* `sm:items-end`: ô ngày có nhãn phía trên nên cao hơn select — canh đáy để hàng vẫn thẳng. */}
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-end">
        {SELECT_KEYS.map((key) => <FilterSelect key={key} field={key} counts={counts} {...props} />)}
        <ShortlistToggle {...props} />
        <DateRangeInputs {...props} />
      </div>
      <ActiveFilters {...props} />
    </div>
  );
}
