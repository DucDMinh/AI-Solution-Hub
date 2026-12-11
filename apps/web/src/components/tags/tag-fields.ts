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
