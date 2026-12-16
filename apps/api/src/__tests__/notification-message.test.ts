// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  buildNoticeMessages,
  TELEGRAM_MESSAGE_LIMIT,
  type NoticeItem,
} from '../modules/notifications/message.ts';

const WEB_BASE_URL = 'https://aihub.ntasolution.vn';

function noticeItem(deliveryId: number, overrides: Partial<NoticeItem> = {}): NoticeItem {
  return {
    deliveryId,
    solutionId: `sol-${deliveryId}`,
    title: `Giải pháp ${deliveryId}`,
    domainLabel: 'Tourism & Hospitality',
    ...overrides,
  };
}

describe('buildNoticeMessages', () => {
  it('một bài tạo đúng một tin có tên, lĩnh vực và link', () => {
    const messages = buildNoticeMessages([noticeItem(1)], WEB_BASE_URL);

    expect(messages).toHaveLength(1);
    expect(messages[0].text).toContain('Giải pháp 1');
    expect(messages[0].text).toContain('Lĩnh vực: Tourism & Hospitality');
    expect(messages[0].text).toContain(`${WEB_BASE_URL}/solutions/sol-1`);
    expect(messages[0].deliveryIds).toEqual([1]);
    expect(messages[0].solutionIds).toEqual(['sol-1']);
  });

  it('nhiều bài tách tin: mỗi bài đúng một lần, không tin nào quá 4096 ký tự', () => {
    const longTitle = 'A'.repeat(1500);
    const items = [1, 2, 3, 4, 5, 6].map((id) => noticeItem(id, { title: `${longTitle}${id}` }));

    const messages = buildNoticeMessages(items, WEB_BASE_URL);

    expect(messages.length).toBeGreaterThan(1);
    const allDeliveryIds = messages.flatMap((message) => message.deliveryIds).sort((a, b) => a - b);
    expect(allDeliveryIds).toEqual([1, 2, 3, 4, 5, 6]);
    for (const message of messages) {
      expect(message.text.length).toBeLessThanOrEqual(TELEGRAM_MESSAGE_LIMIT);
    }
  });

  it('giữ thứ tự bài như thứ tự đầu vào', () => {
    const messages = buildNoticeMessages([noticeItem(3), noticeItem(1), noticeItem(2)], WEB_BASE_URL);

    expect(messages[0].deliveryIds).toEqual([3, 1, 2]);
    expect(messages[0].text.indexOf('Giải pháp 3')).toBeLessThan(messages[0].text.indexOf('Giải pháp 1'));
  });

  it('tên cực dài bị cắt bớt nhưng vẫn giữ nguyên link và không tách bài', () => {
    const hugeTitle = '性'.repeat(5000);
    const messages = buildNoticeMessages([noticeItem(7, { title: hugeTitle })], WEB_BASE_URL);

    expect(messages).toHaveLength(1);
    expect(messages[0].deliveryIds).toEqual([7]);
    expect(messages[0].text.length).toBeLessThanOrEqual(TELEGRAM_MESSAGE_LIMIT);
    expect(messages[0].text).toContain('…');
    expect(messages[0].text).toContain(`${WEB_BASE_URL}/solutions/sol-7`);
  });

  it('id có ký tự đặc biệt được encode trong link', () => {
    const messages = buildNoticeMessages(
      [noticeItem(4, { solutionId: 'giải pháp/số 1?' })],
      WEB_BASE_URL,
    );

    expect(messages[0].text).toContain(
      `${WEB_BASE_URL}/solutions/${encodeURIComponent('giải pháp/số 1?')}`,
    );
  });

  it('không có bài thì không tạo tin nào', () => {
    expect(buildNoticeMessages([], WEB_BASE_URL)).toEqual([]);
  });

  it('G2: lĩnh vực rất dài vẫn giữ tin ≤ 4096 ký tự, link còn nguyên', () => {
    const longDomain = 'Lĩnh vực '.repeat(600);
    const longId = `sol-${'x'.repeat(110)}`;
    const messages = buildNoticeMessages(
      [noticeItem(8, { title: '性'.repeat(3000), domainLabel: longDomain, solutionId: longId })],
      WEB_BASE_URL,
    );

    expect(messages).toHaveLength(1);
    expect(messages[0].deliveryIds).toEqual([8]);
    expect(messages[0].text.length).toBeLessThanOrEqual(TELEGRAM_MESSAGE_LIMIT);
    expect(messages[0].text).toContain(`${WEB_BASE_URL}/solutions/${longId}`);
  });
});
