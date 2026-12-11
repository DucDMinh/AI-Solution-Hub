'use client';

import * as React from 'react';
import type { TagItemDTO } from '@aih/contracts';
import { LibrarySelect } from '@/components/library/library-select';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { api, ApiError } from '@/lib/api-client';
import { refreshResources } from '@/lib/use-resource';

interface TagMergeDialogProps {
  source: TagItemDTO;
  candidates: TagItemDTO[];
  onSaved: () => void;
}

export function TagMergeDialog({ source, candidates, onSaved }: TagMergeDialogProps) {
  const [open, setOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState('');
  const [target, setTarget] = React.useState('');
  const options = candidates.flatMap((tag) => tag.id !== null && tag.id !== source.id && tag.groupKey === source.groupKey
    ? [{ value: String(tag.id), label: `${tag.displayLabel} (${tag.slug})` }]
    : []);
  const selected = options.find(({ value }) => value === target);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || source.id === null || !selected) return;
    setSaving(true);
    setError('');
    try {
      await api.post('/api/tags/merge', { sourceTagIds: [source.id], targetTagId: Number(selected.value) });
      refreshResources();
      onSaved();
      setOpen(false);
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : 'Không gộp được thẻ. Vui lòng thử lại.');
    } finally {
      setSaving(false);
    }
  }

  function changeOpen(next: boolean) {
    if (saving) return;
    if (next) setTarget('');
    setError('');
    setOpen(next);
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger className="inline-flex min-h-11 items-center rounded-[var(--radius-md)] border border-input bg-surface px-3 text-sm font-medium hover:bg-muted" aria-label={`Gộp thẻ ${source.displayLabel}`}>
        Gộp
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>Gộp thẻ</DialogTitle>
        <DialogDescription>Chuyển các giải pháp có thẻ “{source.displayLabel}” sang thẻ đích. Tên cũ được lưu để nhận diện khi đồng bộ.</DialogDescription>
        {open ? (
          <form className="-mx-1.5 mt-4 grid max-h-[calc(100dvh-12rem)] gap-4 overflow-y-auto p-1.5 scroll-p-1.5" onSubmit={handleSubmit}>
            <div className="grid min-w-0 gap-1 text-sm font-medium">
              <span>Thẻ đích</span>
              <LibrarySelect label="Thẻ đích" displayValue={selected?.label ?? 'Chọn thẻ cùng nhóm'}
                options={options} selected={selected ? [selected.value] : []} onSelect={setTarget} inline required />
            </div>
            {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
            <DialogFooter>
              <Button variant="outline" disabled={saving} onClick={() => setOpen(false)}>Hủy</Button>
              <Button type="submit" disabled={saving || !selected}>{saving ? 'Đang gộp…' : 'Xác nhận gộp'}</Button>
            </DialogFooter>
          </form>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
