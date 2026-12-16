'use client';

import * as React from 'react';
import type { EvaluationPatch, SolutionDTO } from '@aih/contracts';
import { api } from './api-client';
import { refreshResources } from './use-resource';

type MutableField = 'feasibility' | 'internalNote' | 'isShortlisted' | 'isLiked' | 'isRead';
type Saved<T> = { value: T; order: number };
type SavedFields = { [K in MutableField]?: Saved<SolutionDTO[K]> };
export type PickField = Extract<MutableField, 'isShortlisted' | 'isLiked' | 'isRead'>;
type PendingPicks = Partial<Record<PickField, boolean>>;

function latest<T>(saved: Saved<T> | undefined, fetchedBefore: number, fromServer: T): T {
  return saved && saved.order > fetchedBefore ? saved.value : fromServer;
}

/** Bật Shortlist cũng đánh dấu Đã đọc trong cùng request (CR-061); bỏ Shortlist không đụng `is_read`. */
function shortlistPatch(on: boolean): EvaluationPatch {
  return on
    ? { is_shortlisted: true, feasibility: 'feasible', is_read: true }
    : { is_shortlisted: false, feasibility: 'pending' };
}

export function useSolutionEdits() {
  const order = React.useRef(0);
  const [saved, setSaved] = React.useState(new Map<string, SavedFields>());
  const pending = React.useRef(new Map<string, PendingPicks>());
  const [pendingPicks, setPendingPicks] = React.useState<ReadonlyMap<string, PendingPicks>>(pending.current);
  const writes = React.useRef(new Map<string, Promise<SolutionDTO>>());

  function setPick(id: string, field: PickField, value: boolean | undefined) {
    const next = new Map(pending.current);
    const picks = { ...next.get(id), [field]: value };
    if (picks.isLiked === undefined && picks.isShortlisted === undefined && picks.isRead === undefined) next.delete(id);
    else next.set(id, picks);
    pending.current = next;
    setPendingPicks(next);
  }

  function publish(id: string, patch: EvaluationPatch, solution: SolutionDTO) {
    const revision = ++order.current;
    // A full response may include fields last written by another action; publish only what this PATCH changed.
    const changes: SavedFields = {};
    if (patch.feasibility !== undefined) changes.feasibility = { order: revision, value: solution.feasibility };
    if (patch.internal_note !== undefined) changes.internalNote = { order: revision, value: solution.internalNote };
    if (patch.is_shortlisted !== undefined) changes.isShortlisted = { order: revision, value: solution.isShortlisted };
    if (patch.is_liked !== undefined) changes.isLiked = { order: revision, value: solution.isLiked };
    if (patch.is_read !== undefined) changes.isRead = { order: revision, value: solution.isRead };
    setSaved((current) => new Map(current).set(id, { ...current.get(id), ...changes }));
  }

  async function saveEvaluation(id: string, patch: EvaluationPatch) {
    const send = async () => {
      const solution = await api.patch<SolutionDTO>(`/api/solutions/${encodeURIComponent(id)}/evaluation`, patch);
      publish(id, patch, solution);
      return solution;
    };
    const previous = writes.current.get(id);
    // Shortlist and the form can both change feasibility. Preserve the order of actions for this record.
    const request = previous ? previous.then(send, send) : send();
    writes.current.set(id, request);
    try {
      return await request;
    } finally {
      if (writes.current.get(id) === request) writes.current.delete(id);
    }
  }

  async function togglePick(solution: SolutionDTO, field: PickField) {
    const { id } = solution;
    if (pending.current.get(id)?.[field] !== undefined) return false;
    const next = !solution[field];
    const patch: EvaluationPatch = field === 'isLiked' ? { is_liked: next } :
      field === 'isRead' ? { is_read: next } :
      shortlistPatch(next);
    setPick(id, field, next);
    try {
      await saveEvaluation(id, patch);
      // A removal can change both shortlist membership and the result of a feasibility filter.
      if (field === 'isShortlisted' && !next) refreshResources();
      return true;
    } finally {
      setPick(id, field, undefined);
    }
  }

  function withEdits(solution: SolutionDTO, fetchedBefore: number): SolutionDTO {
    const fields = saved.get(solution.id);
    const picks = pendingPicks.get(solution.id);
    if (!fields && !picks) return solution;
    const pendingShortlist = picks?.isShortlisted;
    return {
      ...solution,
      feasibility: pendingShortlist === undefined
        ? latest(fields?.feasibility, fetchedBefore, solution.feasibility)
        : pendingShortlist ? 'feasible' : 'pending',
      internalNote: latest(fields?.internalNote, fetchedBefore, solution.internalNote),
      isShortlisted: pendingShortlist ?? latest(fields?.isShortlisted, fetchedBefore, solution.isShortlisted),
      isLiked: picks?.isLiked ?? latest(fields?.isLiked, fetchedBefore, solution.isLiked),
      // Bật Shortlist đang chờ thì bài coi như đã đọc (CR-061), để Trang chủ rời thẻ ngay (CR-057).
      isRead: picks?.isRead ?? (pendingShortlist ? true : latest(fields?.isRead, fetchedBefore, solution.isRead)),
    };
  }

  return { order, saved, pendingPicks, saveEvaluation, togglePick, withEdits };
}
