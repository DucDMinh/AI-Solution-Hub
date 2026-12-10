import { MANAGED_TAG_GROUP_KEYS } from '@aih/contracts';

export const MANAGED_TAG_GROUPS: ReadonlySet<string> = new Set(MANAGED_TAG_GROUP_KEYS);

const GROUP_LABELS = new Map<string, string>([
  ['device_tag', 'Từ Sheet'],
  ['custom_tag', 'Tùy chỉnh'],
  ['domain', 'Lĩnh vực'],
  ['tech_type', 'Công nghệ'],
  ['scale_tier', 'Quy mô'],
]);

export function groupLabel(group: string): string {
  return GROUP_LABELS.get(group) ?? group;
}

export const TAG_SELECT_CLASS = 'min-h-11 w-full min-w-0 rounded-[var(--radius-md)] border border-input bg-surface px-3 py-2 text-sm';
