import { SolutionSchema, type SolutionDTO } from '@aih/contracts';
import { isSheetErrorLiteral } from '@aih/core';
import { stringList } from './list-query.ts';

export interface SolutionRowForSerialize {
  id: string;
  title: string;
  domain: string;
  tech_type: string;
  status: string;
  status_updated_at: string | Date | null;
  status_updated_by: string | null;
  status_version: number | string | null;
  added_date: string | Date;
  deploy_year: string | number | null;
  location: string;
  summary: string;
  hardware: string | null;
  software: string;
  reason: string;
  impact: string;
  metrics_json: unknown;
  sources_json: unknown;
  operation_details: string;
  images_json: unknown;
  videos_json: unknown;
  tags_json: unknown;
  scale_tier: string | null;
  sheet_updated_at: string | Date | null;
  feasibility: string | null;
  internal_note: string | null;
  is_shortlisted: boolean;
  is_liked?: boolean;
  is_read?: boolean;
  custom_tags: unknown;
  evaluated_at: string | Date | null;
  synced_at: string | Date | null;
  notified_at: string | Date | null;
  is_archived: boolean;
  /** URL ảnh tự lấy từ nguồn (CR-069); thiếu cột (hàng chiếu/fixture cũ) coi như null. */
  auto_cover_url?: string | null;
}

function iso(value: string | Date | null | undefined): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function dateOnly(value: string | Date): string {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return value.slice(0, 10);
}

// Dữ liệu cũ trong DB có thể còn literal lỗi Sheet → lọc lại khi trả DTO (ingest đã sạch từ fix).
function pipe(value: unknown): string | undefined {
  const items = stringList(value).filter((item) => !isSheetErrorLiteral(item));
  return items.length > 0 ? items.join('|') : undefined;
}

function sourceString(value: unknown): string | undefined {
  if (!Array.isArray(value) || value.length === 0) return undefined;
  const parts = value.map((item) => {
    if (typeof item === 'string') return item;
    if (item && typeof item === 'object') {
      const record = item as Record<string, unknown>;
      const name = typeof record.name === 'string' ? record.name : typeof record.title === 'string' ? record.title : '';
      const url = typeof record.url === 'string' ? record.url : typeof record.href === 'string' ? record.href : '';
      return name && url ? `${name}::${url}` : url || name;
    }
    return '';
  }).filter(Boolean);
  return parts.length > 0 ? parts.join(' || ') : undefined;
}

// Ảnh tự lấy (CR-069): chỉ trả URL http/https tuyệt đối còn parse được; null/rỗng/rác → bỏ hẳn
// khỏi DTO (client cũ không vỡ, không nhận giá trị không dùng được).
function autoCoverUrl(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return undefined;
    return trimmed;
  } catch {
    return undefined;
  }
}

export function serializeSolution(row: SolutionRowForSerialize): SolutionDTO {
  const updatedAt = iso(row.sheet_updated_at) ?? iso(row.synced_at) ?? `${dateOnly(row.added_date)}T00:00:00.000Z`;
  const statusUpdatedAt = iso(row.status_updated_at) ?? `${dateOnly(row.added_date)}T00:00:00.000Z`;
  const sheetUpdatedAt = iso(row.sheet_updated_at);
  const evaluatedAt = iso(row.evaluated_at);
  const syncedAt = iso(row.synced_at);
  const notifiedAt = iso(row.notified_at);
  const deployYear = row.deploy_year == null || row.deploy_year === '' ? null : String(row.deploy_year);
  const techType = row.tech_type === 'hybrid' ? 'hybrid' : 'software';
  // Chỉ thêm trường khi URL dùng được; thiếu/rác thì client cũ không thấy key này.
  const coverUrl = autoCoverUrl(row.auto_cover_url);

  return SolutionSchema.parse({
    id: row.id,
    title: row.title,
    domain: row.domain,
    techType,
    status: row.status === 'archive' ? 'archive' : 'new',
    addedDate: dateOnly(row.added_date),
    deployYear,
    location: row.location,
    summary: row.summary,
    hardware: row.hardware ?? (techType === 'hybrid' ? '' : undefined),
    software: row.software,
    reason: row.reason,
    impact: row.impact,
    metrics: pipe(row.metrics_json),
    sources: sourceString(row.sources_json),
    operationDetails: row.operation_details,
    imageUrl: pipe(row.images_json),
    ...(coverUrl ? { autoCoverUrl: coverUrl } : {}),
    videoUrl: pipe(row.videos_json),
    tags: pipe(row.tags_json),
    scaleTier: row.scale_tier === 'small' || row.scale_tier === 'medium' || row.scale_tier === 'large' ? row.scale_tier : undefined,
    updatedAt,
    statusUpdatedAt,
    statusUpdatedBy: row.status_updated_by === 'app' || row.status_updated_by === 'sheet' ? row.status_updated_by : undefined,
    statusVersion: Number(row.status_version ?? 1),
    sheetUpdatedAt: sheetUpdatedAt ?? undefined,
    feasibility: row.feasibility === 'feasible' || row.feasibility === 'not_feasible' ? row.feasibility : 'pending',
    internalNote: row.internal_note ?? undefined,
    isShortlisted: row.is_shortlisted,
    isLiked: row.is_liked ?? false,
    isRead: row.is_read ?? false,
    customTags: pipe(row.custom_tags),
    evaluatedAt,
    syncedAt,
    notifiedAt,
    isArchived: row.is_archived,
  });
}
