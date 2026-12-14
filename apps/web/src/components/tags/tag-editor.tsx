'use client';

import * as React from 'react';
import { MANAGED_TAG_GROUP_KEYS, TagCreateSchema, TagPatchSchema, type TagItemDTO } from '@aih/contracts';
import { LibrarySelect } from '@/components/library/library-select';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api-client';
import { refreshResources } from '@/lib/use-resource';
import { groupLabel } from './tag-fields';

type TagEditorProps = {
  tag?: TagItemDTO;
  solutionId?: string;
  onSaved?: () => void;
  /** Màu (chữ thường) của thẻ khác đang dùng; các màu gợi ý này bị ẩn. */
  takenColors?: readonly string[];
};

const TAG_COLORS = [
  '#ef4444', '#f97316', '#f59e0b', '#22c55e', '#14b8a6',
  '#06b6d4', '#3b82f6', '#6366f1', '#a855f7', '#ec4899', '#64748b',
];
type ManagedTagGroup = (typeof MANAGED_TAG_GROUP_KEYS)[number];
const GROUP_OPTIONS = MANAGED_TAG_GROUP_KEYS.map((value) => ({ value, label: groupLabel(value) }));

function TagColorField({ initial, takenColors }: { initial: string; takenColors: readonly string[] }) {
  const [color, setColor] = React.useState(initial);
  const current = color.trim().toLowerCase();
  // Màu đã thuộc thẻ khác thì không gợi ý; màu đang chọn luôn hiện để người dùng thấy nó là gì.
  const suggested = TAG_COLORS.filter((preset) => preset === current || !takenColors.includes(preset));
  return (
    <fieldset className="grid min-w-0 gap-2 text-sm font-medium">
      <legend className="mb-1">Màu</legend>
      <div className="flex flex-wrap gap-2">
        {suggested.map((preset) => (
          <button
            key={preset}
            type="button"
            aria-label={`Chọn màu ${preset}`}
            aria-pressed={current === preset}
            onClick={() => setColor(preset)}
            className="size-8 rounded-full border border-line aria-pressed:ring-2 aria-pressed:ring-ink aria-pressed:ring-offset-2"
            style={{ backgroundColor: preset }}
          />
        ))}
      </div>
      <div className="flex items-center gap-2">
        {/* Không đặt `name`: input màu luôn có giá trị nên chỉ ô mã màu được gửi đi. */}
        <input
          type="color"
          aria-label="Mở bảng chọn màu"
          value={/^#[\da-f]{6}$/.test(current) ? current : '#000000'}
          onChange={(event) => setColor(event.target.value)}
          className="size-11 shrink-0 cursor-pointer rounded-[var(--radius-md)] border border-input bg-surface p-1"
        />
        <Input
          name="color"
          aria-label="Mã màu"
          placeholder="#336699"
          pattern="#[0-9A-Fa-f]{6}"
          maxLength={7}
          value={color}
          onChange={(event) => setColor(event.target.value)}
          className="min-w-0 flex-1"
        />
        {/* Bỏ trống = server tự chọn một màu chưa dùng (gửi color_hex null). */}
        <Button variant="outline" aria-pressed={!current} onClick={() => setColor('')}>Tự động</Button>
      </div>
    </fieldset>
  );
}

async function saveTag(form: FormData, { tag, solutionId }: TagEditorProps, group: ManagedTagGroup): Promise<void> {
  const metadata = {
    display_label: String(form.get('label') ?? ''),
    color_hex: String(form.get('color') ?? '').trim() || null,
    is_active: form.has('visible'),
  };
  if (tag && tag.id !== null) {
    await api.patch(`/api/tags/${tag.id}`, TagPatchSchema.parse(metadata));
    return;
  }
  await api.post('/api/tags', TagCreateSchema.parse({
    ...metadata,
    group_key: tag?.groupKey ?? (solutionId ? 'custom_tag' : group),
    existing_value: tag?.slug,
    solution_id: solutionId,
  }));
}

function TagEditorFields({ tag, solutionId, group, selectGroup, takenColors }: TagEditorProps & {
  group: ManagedTagGroup; selectGroup: (value: ManagedTagGroup) => void;
}) {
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
        <div className="grid gap-1 text-sm font-medium">
          <span>Nhóm</span>
          <LibrarySelect label="Nhóm" displayValue={groupLabel(group)} options={GROUP_OPTIONS} selected={[group]} onSelect={selectGroup} inline />
        </div>
      ) : null}
      <TagColorField initial={tag?.colorHex ?? ''} takenColors={takenColors ?? []} />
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
  const [group, setGroup] = React.useState<ManagedTagGroup>('custom_tag');
  const title = tag ? 'Sửa thẻ' : 'Tạo thẻ';

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      await saveTag(new FormData(event.currentTarget), props, group);
      refreshResources();
      onSaved?.();
      setOpen(false);
    } catch (failure) {
      setError(failure instanceof Error && failure.name === 'ApiError' ? failure.message : 'Không lưu được thẻ. Kiểm tra lại tên và thông tin đã nhập.');
    } finally {
      setSaving(false);
    }
  }

  function changeOpen(next: boolean) {
    if (saving) return;
    if (next) setGroup('custom_tag');
    setError('');
    setOpen(next);
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger
        className={tag || props.solutionId
          ? 'inline-flex min-h-11 items-center rounded-[var(--radius-md)] border border-input bg-surface px-3 text-sm font-medium hover:bg-muted'
          : 'rounded-[var(--radius-md)] bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-brand-hover'}
        aria-label={tag ? `Sửa thẻ ${tag.displayLabel}` : undefined}
      >
        {tag ? 'Sửa' : title}
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>{title}</DialogTitle>
        {open ? (
          <form className="-mx-1.5 mt-4 grid max-h-[calc(100dvh-9rem)] gap-3 overflow-y-auto p-1.5 scroll-p-1.5" onSubmit={handleSubmit}>
            <TagEditorFields {...props} group={group} selectGroup={setGroup} />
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
