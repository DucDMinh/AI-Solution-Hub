import { describe, expect, it } from 'vitest';
import { ScheduleValidationError, buildCronExpression, parseCronExpression } from '../sync/schedule';

describe('buildCronExpression — giờ VN → cron UTC (CR-028)', () => {
  it('1 mốc: 08:15 VN → 01:15 UTC', () => {
    expect(buildCronExpression(['08:15'])).toBe('15 1 * * *');
  });

  it('3 mốc khớp lịch hiện tại của job sheet-sync-3x: 15 1,7,13 * * *', () => {
    expect(buildCronExpression(['08:15', '14:15', '20:15'])).toBe('15 1,7,13 * * *');
  });

  it('wrap 24h: 00:15 VN → 17:15 UTC hôm trước', () => {
    expect(buildCronExpression(['00:15'])).toBe('15 17 * * *');
  });

  it('wrap 24h: 06:15 VN → 23:15 UTC', () => {
    expect(buildCronExpression(['06:15'])).toBe('15 23 * * *');
  });

  it('round-trip: build rồi parse ra đúng giờ VN', () => {
    const times = ['00:15', '07:15', '13:15'];
    const parsed = parseCronExpression(buildCronExpression(times));
    expect(parsed).toEqual({ supported: true, times });
  });

  it('round-trip 2 lần cho biểu thức ổn định (parse → build → cùng biểu thức)', () => {
    const expression = buildCronExpression(['08:15', '14:15', '20:15']);
    const rebuilt = buildCronExpression(parseCronExpression(expression).times);
    expect(rebuilt).toBe(expression);
  });

  it('khác phút → lỗi nghiệp vụ', () => {
    expect(() => buildCronExpression(['10:00', '10:30'])).toThrow(ScheduleValidationError);
    expect(() => buildCronExpression(['10:00', '10:30'])).toThrow(/chung một phút/);
  });

  it('trùng mốc giờ → lỗi nghiệp vụ', () => {
    expect(() => buildCronExpression(['10:15', '10:15'])).toThrow(/Trùng mốc giờ/);
  });

  it('4 mốc → lỗi nghiệp vụ', () => {
    expect(() => buildCronExpression(['08:15', '14:15', '20:15', '21:15'])).toThrow(/1 đến 3 mốc/);
  });

  it('0 mốc (mảng rỗng) → lỗi nghiệp vụ', () => {
    expect(() => buildCronExpression([])).toThrow(/1 đến 3 mốc/);
  });

  it('không sắp tăng theo giờ → lỗi nghiệp vụ', () => {
    expect(() => buildCronExpression(['14:15', '08:15'])).toThrow(/sắp tăng/);
  });

  it('sai định dạng HH:mm → lỗi nghiệp vụ', () => {
    for (const bad of ['9:15', '24:00', '10:60', 'ab:cd', '08:15:00', '0815', '']) {
      expect(() => buildCronExpression([bad])).toThrow(ScheduleValidationError);
    }
  });
});

describe('parseCronExpression — cron UTC → giờ VN (chỉ nhận đúng dạng của mình)', () => {
  it('lịch hiện tại 15 1,7,13 * * * → giờ VN tăng dần', () => {
    expect(parseCronExpression('15 1,7,13 * * *')).toEqual({
      supported: true,
      times: ['08:15', '14:15', '20:15'],
    });
  });

  it('wrap 24h: 15 17 * * * → 00:15 VN', () => {
    expect(parseCronExpression('15 17 * * *')).toEqual({ supported: true, times: ['00:15'] });
  });

  it('UTC không tăng dần vẫn trả giờ VN sắp tăng (sort theo giờ VN)', () => {
    expect(parseCronExpression('15 17,0,6 * * *')).toEqual({
      supported: true,
      times: ['00:15', '07:15', '13:15'],
    });
  });

  it('dạng lạ → supported:false, không đoán', () => {
    const strange = [
      '*/15 * * * *', // step
      '0 1,2,3,4 * * *', // 4 giờ
      '15 24 * * *', // giờ 24
      '60 1 * * *', // phút 60
      '15 60 * * *', // giờ 60
      '15 1,7 * *', // thiếu trường
      '0 1 * * 0', // có thứ trong tuần
      '15 1,7,13 * * * *', // 6 trường
      ' 15 1 * * *', // khoảng trắng thừa
      '15 1,1 * * *', // giờ UTC trùng (VN trùng mốc) — không canonical, lưu lại sẽ 400
      '05 1,7 * * *', // phút có số 0 đứng đầu — không phải dạng app sinh
      '',
    ];
    for (const expression of strange) {
      expect(parseCronExpression(expression)).toEqual({ supported: false, times: [] });
    }
  });
});
