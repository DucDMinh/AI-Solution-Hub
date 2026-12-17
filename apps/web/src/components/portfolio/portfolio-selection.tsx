'use client';

import * as React from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { ScaleTier, SolutionDTO } from '@aih/contracts';
import { Button } from '@/components/ui/button';
import {
  PORTFOLIO_PRESETS,
  idsForPreset,
  moveSelected,
  sameSelection,
  toggleSelected,
  visibleSelection,
  type PresetFilter,
  type PresetKey,
} from '@/lib/portfolio-presets';
import { SCALE_LABEL } from '@/lib/solution-view';
import { labelFor, type TagOption } from '@/lib/use-tags';

const ROW_CLASS = 'rounded-[0.625rem] border border-line bg-surface-soft px-3.5 py-2.5';
/** Web chỉ import type từ contracts, nên không đọc ScaleTierSchema.options lúc chạy. */
const SCALE_TIERS: readonly ScaleTier[] = ['small', 'medium', 'large'];
const SCALE_OPTIONS = SCALE_TIERS.map((tier) => ({ value: tier, label: SCALE_LABEL[tier] }));

/**
 * Nút bật/tắt thay vì radio: radio chọn ngay khi bấm mũi tên, mà chọn preset
 * là thay toàn bộ lựa chọn và thứ tự in. Nút chỉ áp khi click, Enter hoặc Space.
 */
function ToggleGroup<Value extends string>(props: {
  legend: string;
  options: readonly { value: Value; label: string }[];
  pressed: Value | null;
  disabled: boolean;
  onPress: (value: Value) => void;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-sm font-semibold">{props.legend}</legend>
      <div className="flex flex-wrap gap-2">
        {props.options.map(({ value, label }) => (
          <Button
            key={value}
            variant={props.pressed === value ? 'default' : 'outline'}
            aria-pressed={props.pressed === value}
            disabled={props.disabled}
            onClick={() => props.onPress(value)}
          >
            {label}
          </Button>
        ))}
      </div>
    </fieldset>
  );
}

function SelectionChecklist(props: {
  eligible: SolutionDTO[];
  domains: TagOption[];
  ids: readonly string[];
  onToggle: (id: string) => void;
}) {
  return (
    <ul className="grid gap-2 md:grid-cols-2">
      {props.eligible.map((solution) => (
        <li key={solution.id}>
          <label className={`flex h-full min-h-11 cursor-pointer items-center gap-3 ${ROW_CLASS}`}>
            <input type="checkbox" className="size-[1.125rem] shrink-0 accent-brand" checked={props.ids.includes(solution.id)} onChange={() => props.onToggle(solution.id)} />
            <span className="min-w-0 break-words">
              <span className="block">{solution.title}</span>
              <span className="block text-sm text-ink-muted">
                {labelFor(props.domains, solution.domain)} · {solution.location}
              </span>
            </span>
          </label>
        </li>
      ))}
    </ul>
  );
}

type Direction = 'up' | 'down';

/**
 * Nút vừa bấm có thể bị disabled (tới đầu/cuối) hoặc mất focus khi DOM đổi chỗ,
 * nên sau mỗi lần chuyển phải trả focus về bài đó để dùng bàn phím liên tục được.
 */
function useMoveFocus(items: readonly SolutionDTO[]) {
  const prefix = React.useId();
  const pending = React.useRef<{ id: string; direction: Direction } | null>(null);
  const buttonId = (id: string, direction: Direction) => `${prefix}-${direction}-${id}`;
  React.useLayoutEffect(() => {
    const moved = pending.current;
    if (!moved) return;
    pending.current = null;
    const same = document.getElementById(buttonId(moved.id, moved.direction));
    const opposite = document.getElementById(buttonId(moved.id, moved.direction === 'up' ? 'down' : 'up'));
    (same?.matches(':disabled') ? opposite : same)?.focus();
  }, [items]);
  return { buttonId, pending };
}

function OrderList({ items, onChange }: { items: SolutionDTO[]; onChange: (ids: string[]) => void }) {
  const headingId = React.useId();
  const [announcement, setAnnouncement] = React.useState('');
  const { buttonId, pending } = useMoveFocus(items);
  const move = (solution: SolutionDTO, direction: Direction) => {
    const next = moveSelected(items.map((item) => item.id), solution.id, direction === 'up' ? -1 : 1);
    pending.current = { id: solution.id, direction };
    setAnnouncement(`Đã chuyển ${solution.title} ${direction === 'up' ? 'lên' : 'xuống'} vị trí ${next.indexOf(solution.id) + 1}`);
    onChange(next);
  };
  const moveButton = (solution: SolutionDTO, direction: Direction, disabled: boolean) => (
    <Button
      id={buttonId(solution.id, direction)}
      variant="outline"
      size="icon"
      className="shrink-0"
      aria-label={`Chuyển "${solution.title}" ${direction === 'up' ? 'lên' : 'xuống'}`}
      disabled={disabled}
      onClick={() => move(solution, direction)}
    >
      {direction === 'up' ? <ChevronUp aria-hidden="true" className="size-4" /> : <ChevronDown aria-hidden="true" className="size-4" />}
    </Button>
  );
  return (
    <div>
      <h3 id={headingId} className="mb-2 border-l-4 border-brand pl-[0.5625rem] text-[0.9375rem] leading-tight font-bold">Thứ tự in</h3>
      {items.length === 0 ? <p className="text-sm text-ink-muted">Chưa chọn giải pháp nào.</p> : null}
      <ol aria-labelledby={headingId} className="flex flex-col gap-2">
        {items.map((solution, index) => (
          <li key={solution.id} className={`flex items-center gap-2 ${ROW_CLASS}`}>
            <span className="w-8 shrink-0 text-sm tabular-nums">{index + 1}.</span>
            <span className="min-w-0 flex-1 break-words">{solution.title}</span>
            {moveButton(solution, 'up', index === 0)}
            {moveButton(solution, 'down', index === items.length - 1)}
          </li>
        ))}
      </ol>
      <p role="status" className="sr-only">{announcement}</p>
    </div>
  );
}

/**
 * Lựa chọn thật nằm ở component cha. Preset đã bấm chỉ còn sáng khi tập đang chọn
 * vẫn đúng với nó; cha đổi từ bên ngoài (hoặc eligible đổi) thì hiện "Tùy chỉnh".
 */
function usePreset(eligible: SolutionDTO[], ids: readonly string[], onChange: (ids: string[]) => void) {
  const [picked, setPicked] = React.useState<PresetKey>('custom');
  const [pickedTier, setPickedTier] = React.useState<ScaleTier | null>(null);
  const apply = (filter: PresetFilter) => onChange(idsForPreset(eligible, filter));
  const choosePreset = (next: PresetKey) => {
    setPicked(next);
    setPickedTier(null);
    if (next !== 'custom' && next !== 'scale') apply(next);
  };
  const chooseTier = (next: ScaleTier) => {
    setPickedTier(next);
    apply(next);
  };
  const changeManually = (next: string[]) => {
    setPicked('custom');
    onChange(next);
  };
  const filter = picked === 'scale' ? pickedTier : picked === 'custom' ? null : picked;
  const expected = filter === null ? null : idsForPreset(eligible, filter);
  const isStale = expected !== null && !sameSelection(ids, expected);
  const preset: PresetKey = isStale ? 'custom' : picked;
  const hasNoMatch = !isStale && expected?.length === 0;
  return { preset, tier: pickedTier, hasNoMatch, choosePreset, chooseTier, changeManually };
}

export function PortfolioSelection(props: {
  eligible: SolutionDTO[];
  domains: TagOption[];
  selectedIds: readonly string[]; // theo thứ tự in; id không còn trong eligible thì bỏ qua
  onChange: (ids: string[]) => void;
}): React.JSX.Element {
  const { eligible, domains, selectedIds, onChange } = props;
  const ids = visibleSelection(selectedIds, eligible);
  const { preset, tier, hasNoMatch, choosePreset, chooseTier, changeManually } = usePreset(eligible, ids, onChange);
  // Đang tải (eligible rỗng) mà bấm preset hay "Chọn tất cả" sẽ xoá mất lựa chọn của cha.
  const isEmpty = eligible.length === 0;
  const byId = new Map(eligible.map((solution) => [solution.id, solution]));
  const chosen = ids.flatMap((id) => byId.get(id) ?? []);
  const selectAll = () => changeManually([...new Set([...ids, ...idsForPreset(eligible, 'all')])]);
  return (
    <div className="flex flex-col gap-3 rounded-[var(--radius-lg)] border border-line bg-surface p-[1.125rem] shadow-sm print:hidden">
      <ToggleGroup legend="Mẫu có sẵn" options={PORTFOLIO_PRESETS} pressed={preset} disabled={isEmpty} onPress={choosePreset} />
      {preset === 'scale' ? (
        <ToggleGroup legend="Quy mô" options={SCALE_OPTIONS} pressed={tier} disabled={isEmpty} onPress={chooseTier} />
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" onClick={selectAll} disabled={isEmpty}>Chọn tất cả</Button>
        <Button variant="outline" onClick={() => changeManually([])} disabled={ids.length === 0}>Bỏ chọn tất cả</Button>
        <div aria-live="polite" className="text-sm text-ink-muted">
          <p className="tabular-nums">Đã chọn {ids.length}/{eligible.length}</p>
          {hasNoMatch ? <p>Không có giải pháp đủ điều kiện khớp mẫu này.</p> : null}
        </div>
      </div>
      <SelectionChecklist eligible={eligible} domains={domains} ids={ids} onToggle={(id) => changeManually(toggleSelected(ids, id))} />
      <OrderList items={chosen} onChange={onChange} />
    </div>
  );
}
