'use client';

import * as React from 'react';
import { ListFilter, Star, X } from 'lucide-react';
import { usePicks } from '@/components/layout/picks-provider';
import { TagDot } from '@/components/tags/tag-dot';
import { Button } from '@/components/ui/button';
import { useScopedShortlistCount, type FilterCounts } from '@/lib/filter-counts';
import { BOOLEAN_FILTER_KEYS, clearedQuery, FILTER_VALUES, librarySection, PILL_FILTER_KEYS, selectedFilterValues, type FilterKey, type LibraryQuery, type LibrarySection } from '@/lib/library-query';
import { FEASIBILITY, SCALE_LABEL, TECH_LABEL } from '@/lib/solution-view';
import { findTag, labelFor, tagOptions, type TagGroup, type TagOption } from '@/lib/use-tags';
import { cn } from '@/lib/utils';
import { DomainChips, type DomainChipOption } from './domain-chips';
import { LibrarySelect } from './library-select';
import { DateRangeFilter, dateRangeLabel } from './date-range-filter';

/** Khoá của pill và chip: mọi bộ lọc trừ tab `status` (CR-050). */
type PillKey = Exclude<FilterKey, 'status'>;

// Không có nhãn cho `status`: tab Mới/Lưu trữ nằm ở thanh tab, không phải pill lọc (CR-050).
const FIELD_LABEL: Record<PillKey, string> = {
  domain: 'Lĩnh vực',
  techType: 'Công nghệ',
  scaleTier: 'Quy mô',
  feasibility: 'Khả thi',
  tags: 'Thẻ',
  shortlisted: 'Danh sách rút gọn',
  liked: 'Đã thích',
  read: 'Đã đọc',
};

const ENUM_LABEL: Partial<Record<FilterKey, Record<string, string>>> = {
  techType: TECH_LABEL,
  scaleTier: SCALE_LABEL,
  feasibility: {
    feasible: FEASIBILITY.feasible.label,
    pending: FEASIBILITY.pending.label,
    not_feasible: FEASIBILITY.not_feasible.label,
  },
  shortlisted: { '1': 'Chỉ mục đã chọn' },
};

const booleanFilters: ReadonlySet<FilterKey> = new Set(BOOLEAN_FILTER_KEYS);
/** Lĩnh vực chọn bằng chip (R-21); các nhóm còn lại nằm sau nút phễu. */
const SELECT_KEYS = PILL_FILTER_KEYS.filter((key) => !booleanFilters.has(key) && key !== 'domain');

function optionsFor(key: FilterKey, groups: TagGroup[]): TagOption[] {
  if (key === 'domain') return tagOptions(groups, 'domain');
  if (key === 'tags') return tagOptions(groups, 'device_tag', 'custom_tag');
  const definitions = tagOptions(groups, key === 'techType' ? 'tech_type' : key === 'scaleTier' ? 'scale_tier' : '');
  return (FILTER_VALUES[key] ?? []).map((value) => definitions.find(({ slug }) => slug === value)
    ?? { slug: value, displayLabel: ENUM_LABEL[key]?.[value] ?? value });
}

/** Màu chỉ có ở Lĩnh vực và Thẻ; Công nghệ/Quy mô là enum, không gắn chấm dù định nghĩa có màu. */
function colorOf(key: FilterKey, value: string, catalog: TagOption[]): string | null | undefined {
  if (key !== 'domain' && key !== 'tags') return undefined;
  // Tra như thẻ giải pháp (findTag): URL có thể chứa nhãn hiển thị hoặc alias thay vì slug.
  return findTag(catalog, value)?.colorHex;
}

interface LibraryFiltersProps {
  query: LibraryQuery;
  groups: TagGroup[];
  onChange: (next: LibraryQuery) => void;
}

type FilterCountsProps = { counts: FilterCounts; countedGroups: TagGroup[]; tagCountsReady: boolean };
type FilterSelectProps = LibraryFiltersProps & FilterCountsProps & { field: PillKey };

type OptionListProps = Pick<LibraryFiltersProps, 'query' | 'groups'> & FilterCountsProps;

/**
 * Lựa chọn của một nhóm filter kèm số bài (CR-055): dùng cho select và chip Lĩnh vực.
 * Số đếm dùng chung khoá với các số đếm khác, không đổi theo tìm kiếm hay bộ lọc đang chọn.
 */
function optionsWithCounts(field: PillKey, { query, groups, counts, countedGroups, tagCountsReady }: OptionListProps): DomainChipOption[] {
  const selected = selectedFilterValues(query, field);
  const scoped = librarySection(query) !== 'home';
  const catalog = optionsFor(field, groups);
  const counted = field === 'domain' || field === 'tags' ? optionsFor(field, countedGroups) : [];
  const tagCounts = new Map(counted.map(({ slug, count }) => [slug, count]));
  const choices = new Map<string, TagOption>();
  for (const option of scoped ? [...counted, ...catalog] : catalog) {
    if (option.isActive !== false || (scoped && selected.includes(option.slug))) {
      if (!choices.has(option.slug)) choices.set(option.slug, option);
    }
  }
  if (scoped) {
    for (const slug of selected) {
      if (!choices.has(slug)) choices.set(slug, { slug, displayLabel: slug });
    }
  }
  const options: DomainChipOption[] = [
    { value: '', label: 'Tất cả' },
  ];
  const missingTagCount = scoped && tagCountsReady && (field === 'domain' || field === 'tags') ? 0 : undefined;
  for (const { slug, displayLabel } of choices.values()) {
    const count = counts[field]?.[slug] ?? tagCounts.get(slug) ?? missingTagCount;
    if (!scoped || (count ?? 0) > 0 || selected.includes(slug)) {
      options.push({ value: slug, label: displayLabel, count, color: colorOf(field, slug, catalog) });
    }
  }
  return options;
}

function FilterSelect({ field, query, groups, counts, countedGroups, tagCountsReady, onChange }: FilterSelectProps) {
  const selected = selectedFilterValues(query, field);
  const options = optionsWithCounts(field, { query, groups, counts, countedGroups, tagCountsReady });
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

function ActiveFilters({ query, groups, onChange }: LibraryFiltersProps) {
  const section = librarySection(query);
  const chips = PILL_FILTER_KEYS.flatMap((key) =>
    key === section ? [] : selectedFilterValues(query, key).map((value) => {
      const catalog = optionsFor(key, groups);
      return {
        key, value, color: colorOf(key, value, catalog),
        text: key === 'liked' || key === 'read' ? FIELD_LABEL[key] : `${FIELD_LABEL[key]}: ${labelFor(catalog, value)}`,
      };
    }),
  );
  const search = query.search.trim();
  const dates = dateRangeLabel(query.updatedFrom, query.updatedTo);
  if (chips.length === 0 && !search && !dates) return null;
  const remove = (key: FilterKey, value: string) => {
    const rest = selectedFilterValues(query, key).filter((item) => item !== value).join(',');
    onChange({ ...query, [key]: rest || undefined });
  };
  const items = [
    ...(search ? [{ id: 'search', text: `Tìm: ${search}`, color: undefined, onRemove: () => onChange({ ...query, search: '' }) }] : []),
    ...(dates ? [{ id: 'dates', text: dates, color: undefined, onRemove: () => onChange({ ...query, updatedFrom: undefined, updatedTo: undefined }) }] : []),
    ...chips.map((chip) => ({ id: `${chip.key}:${chip.value}`, text: chip.text, color: chip.color, onRemove: () => remove(chip.key, chip.value) })),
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
            <TagDot color={item.color} />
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

type SectionChangeProps = { onSectionChange: (section: LibrarySection) => void };

function ShortlistToggle({ query, onChange, onSectionChange }: LibraryFiltersProps & SectionChangeProps) {
  const active = query.shortlisted === '1';
  const section = librarySection(query);
  const picks = usePicks();
  const shortcut = section === 'home' || section === 'shortlisted';
  const scopedCount = useScopedShortlistCount(
    section, section === 'liked' ? picks.pickRevisions.isLiked : picks.readRevision, picks.pickRevisions.isShortlisted,
  );
  const count = shortcut ? (picks.ready ? picks.shortlist.size : undefined) : scopedCount;
  if (!shortcut && !active && !count) return null;

  const label = count === undefined ? 'Chỉ mục đã chọn' : `Chỉ mục đã chọn, ${count} giải pháp`;
  const toggle = () => {
    if (shortcut) {
      onSectionChange(section === 'home' ? 'shortlisted' : 'home');
    } else {
      onChange({ ...query, shortlisted: active ? undefined : '1' });
    }
  };
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={section === 'shortlisted' ? `${label}, về Thư viện` : label}
      onClick={toggle}
      className={
        active
          ? 'flex min-h-11 shrink-0 items-center gap-1.5 rounded-[var(--radius-pill)] border border-brand bg-brand-soft px-3.5 text-sm font-semibold whitespace-nowrap text-brand'
          : 'flex min-h-11 shrink-0 items-center gap-1.5 rounded-[var(--radius-pill)] border border-input bg-surface px-3.5 text-sm font-semibold whitespace-nowrap text-ink hover:bg-surface-sage'
      }
    >
      <Star aria-hidden="true" className="size-4 shrink-0 text-[var(--warn-ink)]" />
      {section === 'shortlisted' ? 'Về Thư viện' : 'Đã chọn'}
      {count !== undefined ? (
        <span aria-hidden="true" className="tabular-nums">{count}</span>
      ) : null}
    </button>
  );
}

interface RowSlots {
  /** Đứng đầu hàng chip (Sắp xếp). */
  leading?: React.ReactNode;
  /** Đứng cuối hàng chip (chọn dạng lưới/danh sách). */
  trailing?: React.ReactNode;
}

export function LibraryFilters(props: LibraryFiltersProps & FilterCountsProps & SectionChangeProps & RowSlots) {
  const { query, onChange, leading, trailing } = props;
  const hiddenActive = SELECT_KEYS.some((key) => selectedFilterValues(query, key).length > 0)
    || Boolean(query.shortlisted)
    || Boolean(query.updatedFrom || query.updatedTo);
  // Đóng mặc định (R-21): bộ lọc còn lại nằm sau nút phễu; mở sẵn chỉ khi URL đang có bộ lọc nằm trong hàng ẩn.
  const [open, setOpen] = React.useState(hiddenActive);
  // Vừa bật một bộ lọc đang nằm trong hàng ẩn (bấm thẻ trên bài viết) thì tự mở hàng đó ra.
  React.useEffect(() => {
    if (hiddenActive) setOpen(true);
  }, [hiddenActive]);
  const filtersId = React.useId();
  const domainOptions = optionsWithCounts('domain', props);
  const selectedDomains = selectedFilterValues(query, 'domain');
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        {leading}
        <DomainChips
          options={domainOptions}
          selected={selectedDomains}
          onChange={(next) => onChange({ ...query, domain: next.join(',') || undefined })}
        />
        <button
          type="button"
          aria-expanded={open}
          aria-controls={open ? filtersId : undefined}
          aria-label="Bộ lọc"
          title="Bộ lọc"
          onClick={() => setOpen((value) => !value)}
          className={cn(
            'flex size-11 shrink-0 items-center justify-center rounded-[var(--radius-pill)] border focus-visible:outline-2 focus-visible:outline-brand',
            open ? 'border-brand bg-brand-soft text-brand' : 'border-input bg-surface text-ink hover:bg-surface-sage',
          )}
        >
          <ListFilter aria-hidden="true" className="size-4" />
        </button>
        {trailing}
      </div>
      {open ? (
        <div
          id={filtersId}
          role="group"
          aria-label="Bộ lọc"
          // p-1.5 + -m-1.5: vòng focus (2px + offset 3px) nằm trong phần đệm, layout không đổi.
          className="-m-1.5 flex items-center gap-2 overflow-x-auto p-1.5 [scrollbar-width:none] min-[701px]:flex-wrap min-[701px]:overflow-x-visible"
        >
          {SELECT_KEYS.map((key) => <FilterSelect key={key} field={key} {...props} />)}
          <ShortlistToggle {...props} />
          <DateRangeFilter {...props} />
        </div>
      ) : null}
      <ActiveFilters {...props} />
    </div>
  );
}
