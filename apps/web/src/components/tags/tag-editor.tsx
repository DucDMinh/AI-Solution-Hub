'use client';

import * as React from 'react';
import { MANAGED_TAG_GROUP_KEYS, TagCreateSchema, TagPatchSchema, type TagItemDTO } from '@aih/contracts';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api-client';
import { refreshResources } from '@/lib/use-resource';
import { groupLabel, TAG_SELECT_CLASS } from './tag-fields';

type TagEditorProps = {
  tag?: TagItemDTO;
  solutionId?: string;
  onSaved?: () => void;
};

async function saveTag(form: FormData, { tag, solutionId }: TagEditorProps): Promise<void> {
  const metadata = {
    display_label: String(form.get('label') ?? ''),
    color_hex: String(form.get('color') ?? '').trim() || null,
    sort_order: Number(form.get('order') ?? 0),
    is_active: form.has('visible'),
  };
  if (tag && tag.id !== null) {
    await api.patch(`/api/tags/${tag.id}`, TagPatchSchema.parse(metadata));
    return;
  }
  await api.post('/api/tags', TagCreateSchema.parse({
    ...metadata,
    group_key: tag?.groupKey ?? (solutionId ? 'custom_tag' : form.get('group')),
    existing_value: tag?.slug,
    solution_id: solutionId,
  }));
}

function TagEditorFields({ tag, solutionId }: TagEditorProps) {
  return (
    <>
      <label className="grid gap-1 text-sm font-medium">
        Tên hiển thị
        <Input name="label" required maxLength={255} defaultValue={tag?.displayLabel} />
      </label>
      {tag ? (
        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          <div className="min-w-0"><dt className="text-ink-muted">Slug</dt><dd className="font-mono [overflow-wrap:anywhere]">{tag.slug}</dd></div>
          <div><dt className="text-ink-muted">Nhóm</dt><dd>{groupLabel(tag.groupKey)}</dd></div>
        </dl>
      ) : !solutionId ? (
        <label className="grid gap-1 text-sm font-medium">
          Nhóm
          <select name="group" className={TAG_SELECT_CLASS} defaultValue="custom_tag">
            {MANAGED_TAG_GROUP_KEYS.map((group) => <option key={group} value={group}>{groupLabel(group)}</option>)}
          </select>
        </label>
      ) : null}
      <div className="grid grid-cols-2 gap-3">
        <label className="grid min-w-0 gap-1 text-sm font-medium">
          Màu
          <Input name="color" placeholder="#336699" pattern="#[0-9A-Fa-f]{6}" maxLength={7} defaultValue={tag?.colorHex ?? ''} />
        </label>
        <label className="grid min-w-0 gap-1 text-sm font-medium">
          Thứ tự
          <Input name="order" type="number" min={0} max={999} defaultValue={tag?.sortOrder ?? 0} required />
        </label>
      </div>
      <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
        <input name="visible" type="checkbox" className="size-4 accent-primary" defaultChecked={tag?.isActive ?? true} />
        Hiện trong bộ lọc
      </label>
    </>
  );
}

export function TagEditor(props: TagEditorProps) {
  const { tag, onSaved } = props;
  const [open, setOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState('');
  const title = tag ? 'Sửa thẻ' : 'Tạo thẻ';

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      await saveTag(new FormData(event.currentTarget), props);
      refreshResources();
      onSaved?.();
      setOpen(false);
    } catch (failure) {
      setError(failure instanceof Error && failure.name === 'ApiError' ? failure.message : 'Không lưu được thẻ. Kiểm tra lại tên và thông tin đã nhập.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!saving) { setError(''); setOpen(next); } }}>
      <DialogTrigger
        className={tag || props.solutionId
          ? 'rounded-[var(--radius-md)] border border-input bg-surface px-3 text-sm font-medium hover:bg-muted'
          : 'rounded-[var(--radius-md)] bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-brand-hover'}
        aria-label={tag ? `Sửa thẻ ${tag.displayLabel}` : undefined}
      >
        {tag ? 'Sửa' : title}
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>{title}</DialogTitle>
        {open ? (
          <form className="mt-4 grid max-h-[calc(100dvh-9rem)] gap-3 overflow-y-auto" onSubmit={handleSubmit}>
            <TagEditorFields {...props} />
            {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
            <DialogFooter>
              <Button variant="outline" disabled={saving} onClick={() => setOpen(false)}>Hủy</Button>
              <Button type="submit" disabled={saving}>{saving ? 'Đang lưu…' : props.solutionId ? 'Tạo và gắn thẻ' : 'Lưu thẻ'}</Button>
            </DialogFooter>
          </form>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
