'use client';

import * as React from 'react';
import type { SyncScheduleDTO } from '@aih/contracts';
import { ErrorCallout } from '@/components/common/error-callout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api, ApiError } from '@/lib/api-client';
import { useResource } from '@/lib/use-resource';

const PATH = '/api/sync/schedule';
const TIME_LABELS = ['Giờ 1', 'Giờ 2', 'Giờ 3'];
const NOT_CONFIGURED = 'Chưa cấu hình chỉnh lịch đồng bộ trên Render.';

function ScheduleForm({ schedule }: { schedule: SyncScheduleDTO }) {
  const [times, setTimes] = React.useState(schedule.times);
  const [saving, setSaving] = React.useState(false);
  const [notice, setNotice] = React.useState<{ ok: boolean; text: string }>();

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setNotice(undefined);
    try {
      const confirmed = await api.patch<SyncScheduleDTO>(PATH, { times });
      setTimes(confirmed.times);
      setNotice({ ok: true, text: 'Đã lưu lịch đồng bộ.' });
    } catch (error) {
      const text = error instanceof ApiError ? error.message : 'Không lưu được lịch đồng bộ. Thử lại sau.';
      setNotice({ ok: false, text });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="space-y-3" onSubmit={(event) => void save(event)}>
      <p className="text-sm">Chọn ba giờ khác nhau, cùng phút, theo giờ Việt Nam.</p>
      <div className="grid gap-3 sm:grid-cols-3">
        {TIME_LABELS.map((label, index) => (
          <label key={label} className="min-w-0 space-y-1 text-sm">
            <span className="block">{label}</span>
            <Input
              type="time"
              required
              disabled={saving}
              value={times[index]}
              onChange={(event) => {
                const value = event.currentTarget.value;
                setTimes((current) => current.map((time, slot) => slot === index ? value : time));
                setNotice(undefined);
              }}
            />
          </label>
        ))}
      </div>
      <Button type="submit" disabled={saving}>{saving ? 'Đang lưu…' : 'Lưu lịch'}</Button>
      {notice?.ok ? <p role="status">{notice.text}</p> : null}
      {notice && !notice.ok ? <ErrorCallout message={notice.text} /> : null}
    </form>
  );
}

export function SyncSchedule() {
  const schedule = useResource('sync-schedule', () => api.get<SyncScheduleDTO>(PATH));
  const unavailable = schedule.status === 'error'
    && schedule.error instanceof ApiError
    && schedule.error.code === 'SYNC_SCHEDULE_NOT_CONFIGURED';

  return (
    <section aria-label="Lịch đồng bộ tự động" className="mb-6 space-y-3 rounded-[var(--radius-xl)] border border-line bg-surface p-4">
      <h2 className="text-base font-semibold">Lịch đồng bộ tự động</h2>
      {schedule.status === 'loading' ? <p role="status">Đang tải lịch…</p> : null}
      {schedule.status === 'error' && !unavailable ? (
        <ErrorCallout message={schedule.error instanceof ApiError ? schedule.error.message : 'Không tải được lịch đồng bộ.'} onRetry={schedule.reload} />
      ) : null}
      {unavailable ? <p>{NOT_CONFIGURED}</p> : null}
      {schedule.status === 'ready' ? <ScheduleForm schedule={schedule.data} /> : null}
    </section>
  );
}
