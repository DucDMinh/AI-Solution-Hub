'use client';

import * as React from 'react';
import type { TagItemDTO } from '@aih/contracts';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { api, ApiError } from '@/lib/api-client';
import { refreshResources } from '@/lib/use-resource';
import { TAG_SELECT_CLASS } from './tag-fields';

interface TagMergeDialogProps {
  source: TagItemDTO;
  candidates: TagItemDTO[];
  onSaved: () => void;
}

export function TagMergeDialog({ source, candidates, onSaved }: TagMergeDialogProps) {
  const [open, setOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState('');

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || source.id === null) return;
    const targetTagId = Number(new FormData(event.currentTarget).get('target'));
    setSaving(true);
    setError('');
    try {
      await api.post('/api/tags/merge', { sourceTagIds: [source.id], targetTagId });
      refreshResources();
      onSaved();
      setOpen(false);
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : 'Không gộp được thẻ. Vui lòng thử lại.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!saving) { setOpen(next); setError(''); } }}>
      <DialogTrigger className="rounded-[var(--radius-md)] border border-input bg-surface px-3 text-sm font-medium hover:bg-muted" aria-label={`Gộp thẻ ${source.displayLabel}`}>
        Gộp
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>Gộp thẻ</DialogTitle>
        <DialogDescription>Chuyển các giải pháp có thẻ “{source.displayLabel}” sang thẻ đích. Tên cũ được lưu để nhận diện khi đồng bộ.</DialogDescription>
        {open ? (
          <form className="mt-4 grid max-h-[calc(100dvh-12rem)] gap-4 overflow-y-auto" onSubmit={handleSubmit}>
            <label className="grid gap-1 text-sm font-medium">
              Thẻ đích
              <select className={TAG_SELECT_CLASS} name="target" required defaultValue="">
                <option value="" disabled>Chọn thẻ cùng nhóm</option>
                {candidates.map((tag) => <option key={tag.id} value={String(tag.id)}>{tag.displayLabel} ({tag.slug})</option>)}
              </select>
            </label>
            {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
            <DialogFooter>
              <Button variant="outline" disabled={saving} onClick={() => setOpen(false)}>Hủy</Button>
              <Button type="submit" disabled={saving}>{saving ? 'Đang gộp…' : 'Xác nhận gộp'}</Button>
            </DialogFooter>
          </form>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
