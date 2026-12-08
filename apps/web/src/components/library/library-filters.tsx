'use client';

import * as React from 'react';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { clearedQuery, FILTER_KEYS, FILTER_VALUES, type FilterKey, type LibraryQuery } from '@/lib/library-query';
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
  shortlisted: 'Shortlist',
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

const MULTI: readonly FilterKey[] = ['domain', 'tags'];

/** Shortlist là toggle một chạm, không phải select như các filter enum khác. */
const SHORTLIST_KEY: FilterKey = 'shortlisted';
const SELECT_KEYS = FILTER_KEYS.filter((key) => key !== SHORTLIST_KEY);

function optionsFor(key: FilterKey, groups: TagGroup[]): TagOption[] {
  if (key === 'domain') return tagOptions(groups, 'domain');
  if (key === 'tags') return tagOptions(groups, 'device_tag', 'custom_tag');
  return (FILTER_VALUES[key] ?? []).map((value) => ({ slug: value, displayLabel: ENUM_LABEL[key]?.[value] ?? value }));
}

const values = (query: LibraryQuery, key: FilterKey) => query[key]?.split(',').filter(Boolean) ?? [];

interface LibraryFiltersProps {
  query: LibraryQuery;
  groups: TagGroup[];
  onChange: (next: LibraryQuery) => void;
}

function FilterSelect({ field, query, groups, onChange }: LibraryFiltersProps & { field: FilterKey }) {
  const multi = MULTI.includes(field);
  const selected = values(query, field);
  const all = { value: '', label: `${FIELD_LABEL[field]}: tất cả` };
  const options = [all, ...optionsFor(field, groups).map((option) => ({ value: option.slug, label: option.displayLabel }))];
  const displayValue = multi ? all.label : options.find((option) => option.value === selected[0])?.label ?? all.label;

  return (
    <LibrarySelect
      label={`Lọc theo ${FIELD_LABEL[field]}`}
      displayValue={displayValue}
      options={options}
      selected={selected.length ? selected : ['']}
      multiple={multi}
      onSelect={(value) => {
        const next = multi && value ? [...new Set([...selected, value])].join(',') : value;
        onChange({ ...query, [field]: next || undefined });
      }}
      className="w-full max-w-full sm:w-auto"
    />
  );
}

function ActiveFilters({ query, groups, onChange }: LibraryFiltersProps) {
  const chips = FILTER_KEYS.flatMap((key) =>
    values(query, key).map((value) => ({ key, value, text: `${FIELD_LABEL[key]}: ${labelFor(optionsFor(key, groups), value)}` })),
  );
  const search = query.search.trim();
  if (chips.length === 0 && !search) return null;
  const remove = (key: FilterKey, value: string) => {
    const rest = values(query, key).filter((item) => item !== value).join(',');
    onChange({ ...query, [key]: rest || undefined });
  };
  const items = [
    ...(search ? [{ id: 'search', text: `Tìm: ${search}`, onRemove: () => onChange({ ...query, search: '' }) }] : []),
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
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={() => onChange({ ...query, shortlisted: active ? undefined : '1' })}
      className={
        active
          ? 'min-h-11 rounded-[var(--radius-pill)] border border-brand bg-brand-soft px-4 text-sm font-semibold text-brand'
          : 'min-h-11 rounded-[var(--radius-pill)] border border-input bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-sage'
      }
    >
      {ENUM_LABEL[SHORTLIST_KEY]?.['1']}
    </button>
  );
}

export function LibraryFilters(props: LibraryFiltersProps) {
  return (
    <div className="mb-4 flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        {SELECT_KEYS.map((key) => <FilterSelect key={key} field={key} {...props} />)}
        <ShortlistToggle {...props} />
      </div>
      <ActiveFilters {...props} />
    </div>
  );
}
