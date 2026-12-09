import type { SyncScheduleDTO } from '@aih/contracts';
import { z } from 'zod';
import { ApiError } from '../../plugins/errors.ts';

const VN_OFFSET = 7;
const RENDER_TIMEOUT_MS = 5_000;
const Time = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
const Schedule = z.object({ times: z.tuple([Time, Time, Time]) }).strict()
  .refine(({ times }) => new Set(times.map((time) => time.slice(0, 2))).size === 3
    && times.every((time) => time.slice(3) === times[0].slice(3)));

interface RenderCron {
  id: string;
  apiKey: string;
}

const RenderCronResponse = z.object({
  id: z.string(),
  type: z.literal('cron_job'),
  serviceDetails: z.object({ schedule: z.string() }),
});

function renderCronFromEnv(): RenderCron {
  const id = process.env.RENDER_SYNC_CRON_ID?.trim();
  const apiKey = process.env.RENDER_API_KEY?.trim();
  if (!id || !/^[a-z0-9]+(?:-[a-z0-9]+)+$/.test(id) || !apiKey) {
    throw new ApiError(503, 'SYNC_SCHEDULE_NOT_CONFIGURED', 'Chưa cấu hình chỉnh lịch đồng bộ trên Render.');
  }
  return { id, apiKey };
}

function encodeSchedule({ times }: z.infer<typeof Schedule>): string {
  const minute = Number(times[0].slice(3));
  const hours = times.map((time) => (Number(time.slice(0, 2)) + 24 - VN_OFFSET) % 24)
    .sort((left, right) => left - right);
  return `${minute} ${hours.join(',')} * * *`;
}

function decodeSchedule(cron: string): z.infer<typeof Schedule> | null {
  const match = /^(\d{1,2})\s+(\d{1,2},\d{1,2},\d{1,2})\s+\*\s+\*\s+\*$/.exec(cron.trim());
  if (!match) return null;
  const [, minute, hourList] = match;
  const hours = hourList.split(',').map(Number);
  if (Number(minute) > 59 || hours.some((hour) => hour > 23)) return null;
  const times = hours.map((hour) =>
    `${String((hour + VN_OFFSET) % 24).padStart(2, '0')}:${minute.padStart(2, '0')}`).sort();
  const schedule = Schedule.safeParse({ times });
  return schedule.success ? schedule.data : null;
}

async function requestRender(cron: RenderCron, init: RequestInit): Promise<Response> {
  try {
    const response = await fetch(`https://api.render.com/v1/services/${cron.id}`, {
      ...init,
      headers: { Authorization: `Bearer ${cron.apiKey}`, ...init.headers },
      signal: AbortSignal.timeout(RENDER_TIMEOUT_MS),
      redirect: 'error',
    });
    if (response.ok) return response;
    await response.body?.cancel();
  } catch {
    // Phản hồi và lỗi từ nhà cung cấp có thể chứa dữ liệu riêng.
  }
  throw new ApiError(502, 'SYNC_SCHEDULE_UNAVAILABLE', 'Không kết nối được với lịch đồng bộ trên Render.');
}

async function readCron(cron: RenderCron): Promise<string> {
  const response = await requestRender(cron, { method: 'GET' });
  const service = RenderCronResponse.safeParse(await response.json().catch(() => null));
  if (!service.success || service.data.id !== cron.id) {
    throw new ApiError(502, 'SYNC_SCHEDULE_UNAVAILABLE', 'Render không trả về đúng Cron Job đồng bộ.');
  }
  return service.data.serviceDetails.schedule;
}

export async function readSyncSchedule(): Promise<SyncScheduleDTO> {
  const schedule = decodeSchedule(await readCron(renderCronFromEnv()));
  if (!schedule) {
    throw new ApiError(502, 'SYNC_SCHEDULE_UNAVAILABLE', 'Lịch Render hiện tại không có đúng ba giờ cùng phút.');
  }
  return schedule;
}

export async function updateSyncSchedule(body: unknown): Promise<SyncScheduleDTO> {
  const parsed = Schedule.safeParse(body);
  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Nhập ba giờ khác nhau, cùng phút, theo định dạng HH:mm.');
  }
  const cron = renderCronFromEnv();
  const requested = encodeSchedule(parsed.data);
  await readCron(cron);
  const response = await requestRender(cron, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ serviceDetails: { schedule: requested } }),
  });
  await response.body?.cancel().catch(() => undefined);
  const confirmed = await readCron(cron).then(decodeSchedule, () => null);
  if (!confirmed || encodeSchedule(confirmed) !== requested) {
    throw new ApiError(502, 'SYNC_SCHEDULE_UNCONFIRMED', 'Render chưa xác nhận lịch đã yêu cầu.');
  }
  return confirmed;
}
