'use client';

import * as React from 'react';
import { Tag } from 'lucide-react';
import type { TagGroupDTO, TagItemDTO } from '@aih/contracts';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorCallout } from '@/components/common/error-callout';
import { PageHead } from '@/components/common/page-head';
import { LibrarySelect } from '@/components/library/library-select';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api, ApiError } from '@/lib/api-client';
import { takenColors } from '@/lib/use-tags';
import { refreshResources, useResource } from '@/lib/use-resource';
import { TagDot } from './tag-dot';
import { TagEditor } from './tag-editor';
import { groupLabel, MANAGED_TAG_GROUPS } from './tag-fields';
import { TagMergeDialog } from './tag-merge-dialog';

function VisibilityButton({ tag, notify }: { tag: TagItemDTO; notify: (message: string, failed?: boolean) => void }) {
  const [saving, setSaving] = React.useState(false);
  const [savedVisibility, setSavedVisibility] = React.useState<boolean>();
  if (tag.id === null) return <Badge variant="outline">Chưa cấu hình</Badge>;

  const id = tag.id;
  const active = savedVisibility ?? tag.isActive;
  async function toggle() {
    setSaving(true);
    try {
      await api.patch(`/api/tags/${id}`, { is_active: !active });
      setSavedVisibility(!active);
      refreshResources();
      notify(active ? 'Đã ẩn thẻ khỏi bộ lọc.' : 'Đã hiện thẻ trong bộ lọc.');
    } catch (error) {
      notify(error instanceof ApiError ? error.message : 'Không đổi được trạng thái hiển thị.', true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Button variant="outline" size="sm" role="switch" aria-checked={active}
      aria-label={`Hiện ${tag.displayLabel} trong bộ lọc`} disabled={saving} onClick={toggle}>
      {active ? 'Đang hiện' : 'Đang ẩn'}
    </Button>
  );
}

function TagRow({ tag, group, groups, notify }: {
  tag: TagItemDTO; group: TagGroupDTO; groups: TagGroupDTO[]; notify: (message: string, failed?: boolean) => void;
}) {
  const candidates = MANAGED_TAG_GROUPS.has(group.groupKey) && tag.id !== null
    ? group.tags.filter((item) => item.id !== null && item.id !== tag.id)
    : [];
  return (
    <li className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 rounded-[10px] border border-line bg-surface-soft px-3.5 py-1.5 sm:flex-nowrap">
      <p className="flex min-w-0 flex-1 items-center gap-2">
        <TagDot color={tag.colorHex} swatch />
        <span className="min-w-0 truncate font-semibold">{tag.displayLabel}</span>
        <span className="min-w-0 truncate font-mono text-xs text-ink-muted">{tag.slug}</span>
      </p>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <VisibilityButton key={String(tag.isActive)} tag={tag} notify={notify} />
        <TagEditor
          tag={tag}
          takenColors={takenColors(groups, { id: tag.id, groupKey: group.groupKey, slug: tag.slug })}
          onSaved={() => notify('Đã lưu thẻ.')}
        />
        {candidates.length > 0 ? <TagMergeDialog source={tag} candidates={candidates} onSaved={() => notify('Đã gộp thẻ.')} /> : null}
      </div>
    </li>
  );
}

function TagLists({ groups, groupFilter, query, inUse, notify }: {
  groups: TagGroupDTO[]; groupFilter: string; query: string; inUse: boolean; notify: (message: string, failed?: boolean) => void;
}) {
  const lists = [];
  for (const group of groups) {
    if (groupFilter && group.groupKey !== groupFilter) continue;
    const visible = group.tags.filter((tag) => (!inUse || tag.count > 0) &&
      [tag.displayLabel, tag.slug, ...tag.aliases].some((value) => value.toLowerCase().includes(query)));
    if (visible.length === 0) continue;
    lists.push(
      <section key={group.groupKey} className="flex min-w-0 flex-col gap-2.5 rounded-[var(--radius-lg)] border border-line bg-surface p-[1.125rem] shadow-sm">
        <h2 className="border-l-4 border-brand pl-[0.5625rem] text-[0.9375rem] leading-tight font-bold [overflow-wrap:anywhere]">{groupLabel(group.groupKey)}</h2>
        <ul className="flex flex-col gap-2">
          {visible.map((tag) => <TagRow key={tag.id ?? tag.slug} group={group} groups={groups} tag={tag} notify={notify} />)}
        </ul>
      </section>,
    );
  }
  return lists.length ? <div className="grid gap-3.5">{lists}</div> : (
    <EmptyState icon={Tag} title={groups.length ? 'Không có thẻ phù hợp' : 'Chưa có thẻ'}
      description={groups.length ? 'Thử đổi từ khóa hoặc bộ lọc.' : 'Dùng nút Tạo thẻ để thêm mục đầu tiên.'} />
  );
}

export function TagManagerScreen() {
  const resource = useResource('tag-manager', () => api.get<TagGroupDTO[]>('/api/tags'));
  const [query, setQuery] = React.useState('');
  const [groupFilter, setGroupFilter] = React.useState('');
  const [inUse, setInUse] = React.useState(false);
  const [notice, setNotice] = React.useState<{ message: string; failed: boolean }>();
  const notify = (message: string, failed = false) => setNotice({ message, failed });
  const groups = resource.status === 'ready' ? resource.data : [];
  const groupOptions = [
    { value: '', label: 'Tất cả nhóm' },
    ...groups.map(({ groupKey }) => ({ value: groupKey, label: groupLabel(groupKey) })),
  ];

  return (
    <div className="min-w-0">
      <PageHead title="Quản lý thẻ" action={<TagEditor takenColors={takenColors(groups)} onSaved={() => notify('Đã tạo thẻ.')} />} />
      <div className="mb-4 grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
        <label className="grid gap-1 text-sm font-medium">Tìm thẻ
          <Input type="search" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <div className="grid gap-1 text-sm font-medium">
          <span>Nhóm thẻ</span>
          <LibrarySelect label="Nhóm thẻ" displayValue={groupFilter ? groupLabel(groupFilter) : groupOptions[0].label}
            options={groupOptions} selected={[groupFilter]} onSelect={setGroupFilter} />
        </div>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" checked={inUse} onChange={(event) => setInUse(event.target.checked)} className="size-4 accent-primary" />
          Chỉ hiện thẻ đang dùng
        </label>
      </div>
      {notice ? <p role={notice.failed ? 'alert' : 'status'} className={`mb-3 text-sm ${notice.failed ? 'text-destructive' : 'text-ink-muted'}`}>{notice.message}</p> : null}
      {resource.status === 'loading' ? <p role="status" className="text-sm text-ink-muted">Đang tải thẻ…</p> : null}
      {resource.status === 'error' ? <ErrorCallout message="Không tải được danh sách thẻ." onRetry={resource.reload} /> : null}
      {resource.status === 'ready'
        ? <TagLists groups={groups} groupFilter={groupFilter} query={query.trim().toLowerCase()} inUse={inUse} notify={notify} />
        : null}
    </div>
  );
}
