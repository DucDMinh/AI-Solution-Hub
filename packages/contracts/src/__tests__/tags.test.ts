import { describe, it, expect } from 'vitest';
import {
  KNOWN_TAG_GROUP_KEYS,
  TagGroupKeySchema,
  TagDefinitionSchema,
  TagItemSchema,
  TagGroupSchema,
  TagGroupsResponseSchema,
} from '../index';

const freeTagItem = {
  id: null,
  groupKey: 'device_tag',
  slug: 'kiosk',
  displayLabel: 'kiosk',
  colorHex: null,
  sortOrder: 1,
  isActive: true,
  aliases: [],
  count: 2,
};

describe('contracts tags', () => {
  it('KNOWN_TAG_GROUP_KEYS liệt kê đúng 5 nhóm đã biết', () => {
    expect([...KNOWN_TAG_GROUP_KEYS]).toEqual(['domain', 'tech_type', 'scale_tier', 'device_tag', 'custom_tag']);
  });

  it('TagGroupKeySchema nhận group_key tùy biến (cột varchar, không CHECK constraint) chứ không đóng enum', () => {
    for (const key of [...KNOWN_TAG_GROUP_KEYS, 'tech']) {
      expect(TagGroupKeySchema.parse(key)).toBe(key);
    }
  });

  it('TagGroupKeySchema từ chối group_key rỗng', () => {
    expect(TagGroupKeySchema.safeParse('').success).toBe(false);
  });

  it('TagDefinitionSchema parse dòng tag_definitions (snake_case, SPECIFICATIONS §13)', () => {
    const parsed = TagDefinitionSchema.parse({
      id: 1,
      group_key: 'domain',
      slug: 'tourism',
      display_label: 'Tourism',
      color_hex: '#2e7d32',
      sort_order: 1,
      is_active: true,
      aliases: ['du-lich'],
    });
    expect(parsed.slug).toBe('tourism');
    expect(parsed.aliases).toEqual(['du-lich']);
    expect(TagDefinitionSchema.parse({ ...parsed, color_hex: null }).color_hex).toBeNull();
  });

  it('TagItemSchema parse tag có definition (id number, count > 0)', () => {
    const parsed = TagItemSchema.parse({
      id: 1,
      groupKey: 'domain',
      slug: 'tourism',
      displayLabel: 'Tourism',
      colorHex: '#2e7d32',
      sortOrder: 1,
      isActive: true,
      aliases: ['du-lich'],
      count: 3,
    });
    expect(parsed.id).toBe(1);
    expect(parsed.count).toBe(3);
  });

  it('TagItemSchema parse tag chỉ có trong dữ liệu: id=null, colorHex=null, aliases=[]', () => {
    const parsed = TagItemSchema.parse(freeTagItem);
    expect(parsed.id).toBeNull();
    expect(parsed.colorHex).toBeNull();
    expect(parsed.aliases).toEqual([]);
    expect(parsed.count).toBe(2);
  });

  it('TagItemSchema từ chối count âm', () => {
    expect(TagItemSchema.safeParse({ ...freeTagItem, count: -1 }).success).toBe(false);
  });

  it('TagGroupSchema parse groupKey + tags', () => {
    const parsed = TagGroupSchema.parse({ groupKey: 'device_tag', tags: [freeTagItem] });
    expect(parsed.groupKey).toBe('device_tag');
    expect(parsed.tags).toHaveLength(1);
  });

  it('TagGroupsResponseSchema parse envelope { data: TagGroup[] }', () => {
    const parsed = TagGroupsResponseSchema.parse({
      data: [{ groupKey: 'custom_tag', tags: [{ ...freeTagItem, groupKey: 'custom_tag', slug: 'eco', count: 1 }] }],
    });
    expect(parsed.data[0].groupKey).toBe('custom_tag');
    expect(parsed.data[0].tags[0].count).toBe(1);
  });

  it('TagGroupsResponseSchema từ chối thiếu data', () => {
    expect(TagGroupsResponseSchema.safeParse({}).success).toBe(false);
  });

  it('TagGroupsResponseSchema parse đúng payload thật của GET /api/tags (nhóm tùy biến + tag có definition)', () => {
    // Payload lấy từ apps/api/src/__tests__/api-acceptance.test.ts (nhóm 'tech', alias, count 0).
    const parsed = TagGroupsResponseSchema.parse({
      data: [
        {
          groupKey: 'tech',
          tags: [
            {
              id: 1,
              groupKey: 'tech',
              slug: 'ai-chat',
              displayLabel: 'AI Chat',
              colorHex: '#123456',
              sortOrder: 1,
              isActive: true,
              aliases: ['chatbot'],
              count: 1,
            },
            {
              id: 2,
              groupKey: 'tech',
              slug: 'pos',
              displayLabel: 'POS',
              colorHex: null,
              sortOrder: 2,
              isActive: true,
              aliases: [],
              count: 0,
            },
          ],
        },
      ],
    });
    expect(parsed.data[0].groupKey).toBe('tech');
    expect(parsed.data[0].tags.map((tag) => tag.slug)).toEqual(['ai-chat', 'pos']);
  });
});
