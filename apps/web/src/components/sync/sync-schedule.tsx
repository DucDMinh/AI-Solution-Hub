'use client';

import * as React from 'react';
import type { SyncScheduleDTO } from '@aih/contracts';
import { ErrorCallout } from '@/components/common/error-callout';
import { Button } from '@/components/ui/button';
import { ApiError, api } from '@/lib/api-client';
import { useResource } from '@/lib/use-resource';

/** Khối "Lịch tự động" (R-45): giờ đọc từ `cron.job`, cho sửa 1–3 mốc giờ VN cùng phút. */

const loadSchedule = () => api.get<SyncScheduleDTO>('/api/sync/schedule');

const NOTE = {
  unreadable: 'Không đọc được lịch tự động: database thiếu schema cron hoặc quyền đọc.',
  noJob: 'Chưa có lịch tự động: job cron chưa tồn tại nên chưa sửa được.',
  unsupported: 'Lịch hiện tại không ở dạng hỗ trợ nên không sửa được từ đây. Sửa bằng SQL theo README mục "Đổi giờ đồng bộ".',
} as const;

export function SyncSchedule() {
  const schedule = useResource('sync-schedule', loadSchedule);
  const data = schedule.status === 'ready' ? schedule.data : null;
  const [times, setTimes] = React.useState<string[]>([]);
  const [saving, setSaving] = React.useState(false);
  const [saved, setSaved] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  // Người dùng đã sửa tay thì phản hồi làm mới nền (đọc lại từ GET) không đạp lên.
  const edited = React.useRef(false);

  React.useEffect(() => {
    if (!data || edited.current) return;
    setTimes(data.times.length > 0 ? [...data.times] : ['']);
  }, [data]);

  const editable = Boolean(data && data.readable && data.editable);
  const disabled = !editable || saving;

  function update(index: number, value: string) {
    edited.current = true;
    setSaved(false);
    setTimes((list) => list.map((time, i) => (i === index ? value : time)));
  }

  function addTime() {
    edited.current = true;
    setTimes((list) => (list.length >= 3 ? list : [...list, '']));
  }

  function removeTime() {
    edited.current = true;
    setTimes((list) => (list.length <= 1 ? list : list.slice(0, -1)));
  }

  async function save() {
    setSaving(true);
    setSaved(false);
    setError(null);
    try {
      await api.post<SyncScheduleDTO>('/api/sync/schedule', { times });
      edited.current = false;
      setSaved(true);
      schedule.refresh();
    } catch (cause) {
      // Lỗi 400/409/503 lấy nguyên văn từ server (lý do bằng tiếng Việt).
      setError(cause instanceof ApiError ? cause.message : 'Không lưu được lịch. Thử lại sau.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section aria-label="Lịch tự động" className="rounded-[var(--radius-lg)] border border-line bg-surface p-[1.125rem] shadow-sm">
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <h2 className="border-l-4 border-brand pl-[0.5625rem] text-[0.9375rem] leading-tight font-bold">Lịch tự động</h2>
        {data ? (
          <span className="text-sm text-ink-muted">
            {data.jobExists ? 'Đồng bộ chạy theo lịch pg_cron' : 'Chưa có job cron'}
          </span>
        ) : null}
      </div>

      {schedule.status === 'loading' ? <p className="text-sm text-ink-muted">Đang đọc lịch tự động…</p> : null}
      {schedule.status === 'error' ? (
        <ErrorCallout
          message={schedule.error instanceof ApiError ? schedule.error.message : 'Không đọc được lịch tự động.'}
          onRetry={schedule.reload}
        />
      ) : null}

      {data ? (
        <>
          <div className="mb-3 flex flex-wrap gap-x-6 gap-y-1 text-sm">
            <p>
              Giờ Việt Nam:{' '}
              <span className="tabular-nums">{data.times.length > 0 ? data.times.join(', ') : '—'}</span>
            </p>
            <p>
              Biểu thức cron: <code>{data.cron ?? '—'}</code>
            </p>
          </div>
          {!data.readable ? <p className="mb-3 text-sm text-ink-muted">{NOTE.unreadable}</p> : null}
          {data.readable && !data.jobExists ? <p className="mb-3 text-sm text-ink-muted">{NOTE.noJob}</p> : null}
          {data.readable && data.jobExists && !data.editable ? (
            <p className="mb-3 text-sm text-ink-muted">{NOTE.unsupported}</p>
          ) : null}

          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-end gap-3">
              {times.map((time, index) => (
                <label key={index} className="flex flex-col gap-1 text-sm">
                  Mốc giờ {index + 1}
                  <input
                    type="time"
                    value={time}
                    disabled={disabled}
                    onChange={(event) => update(index, event.target.value)}
                    className="min-h-11 rounded-[var(--radius-md)] border border-input bg-surface px-3"
                  />
                </label>
              ))}
              {times.length < 3 ? (
                <Button variant="outline" size="sm" disabled={disabled} onClick={addTime}>
                  Thêm mốc
                </Button>
              ) : null}
              {times.length > 1 ? (
                <Button variant="ghost" size="sm" disabled={disabled} onClick={removeTime}>
                  Bớt mốc
                </Button>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <Button onClick={() => void save()} disabled={disabled || times.length === 0}>
                Lưu
              </Button>
              {saving ? <span className="text-ink-muted">Đang lưu…</span> : null}
              {saved ? (
                <p role="status" className="text-[var(--success-ink)]">
                  Đã lưu lịch tự động.
                </p>
              ) : null}
              {error ? (
                <p role="alert" className="text-[var(--danger-ink)]">
                  {error}
                </p>
              ) : null}
            </div>
          </div>
        </>
      ) : null}
    </section>
  );
}
