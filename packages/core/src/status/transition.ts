export type SolutionStatus = 'new' | 'archive';

export interface TransitionContext {
  currentStatus: SolutionStatus;
  currentVersion: number;
  nextStatus: SolutionStatus;
  nextVersion: number;
}

export interface TransitionResult {
  allowed: boolean;
  reason?: string;
  context?: TransitionContext;
}

/**
 * Khung chuyển trạng thái (skeleton).
 *
 * Quy tắc (R-13, API_SPEC §5, SPEC §13):
 * - Status 'archive' không được đổi lại (ARCHIVED_STATUS_LOCKED).
 * - Đổi status bắt buộc status_version tăng đúng 1 (optimistic locking,
 *   STATUS_VERSION_CONFLICT nếu không khớp).
 *
 * Đây là khung xương — các hàm caller (API route, worker) sẽ bổ sung
 * lưu DB + Outbox trong cùng transaction ở task sau.
 */
export function canTransition(ctx: TransitionContext): TransitionResult {
  if (ctx.currentStatus === 'archive') {
    return { allowed: false, reason: 'ARCHIVED_STATUS_LOCKED' };
  }
  if (ctx.nextVersion !== ctx.currentVersion + 1) {
    return { allowed: false, reason: 'STATUS_VERSION_CONFLICT' };
  }
  return { allowed: true, context: ctx };
}

export function transitionStatus(ctx: TransitionContext): TransitionResult {
  const check = canTransition(ctx);
  if (!check.allowed) return check;
  return {
    allowed: true,
    context: {
      ...ctx,
      currentStatus: ctx.nextStatus,
      currentVersion: ctx.nextVersion,
    },
  };
}
