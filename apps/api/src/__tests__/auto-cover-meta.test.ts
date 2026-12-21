// @vitest-environment node
// Trích ảnh từ metadata trang nguồn: og:image trước twitter:image, chịu mọi thứ tự thuộc tính.
import { describe, expect, it } from 'vitest';
import { extractCoverImageUrl } from '../modules/solutions/auto-cover/meta-image.ts';

const PAGE = 'https://source.test/articles/one';

describe('extractCoverImageUrl', () => {
  it('lấy og:image khi có', () => {
    const html = '<html><head><meta property="og:image" content="https://cdn.test/og.jpg"></head></html>';
    expect(extractCoverImageUrl(html, PAGE)).toBe('https://cdn.test/og.jpg');
  });

  it('og:image thiếu thì lấy twitter:image', () => {
    const html = '<meta name="twitter:image" content="https://cdn.test/tw.jpg">';
    expect(extractCoverImageUrl(html, PAGE)).toBe('https://cdn.test/tw.jpg');
  });

  it('cả hai loại thì og:image thắng', () => {
    const html = '<meta name="twitter:image" content="https://cdn.test/tw.jpg">'
      + '<meta property="og:image" content="https://cdn.test/og.jpg">';
    expect(extractCoverImageUrl(html, PAGE)).toBe('https://cdn.test/og.jpg');
  });

  it('thứ tự thuộc tính tuỳ ý, hoa thường và khoảng trắng thừa', () => {
    const html = '<META   content = "https://cdn.test/og.jpg"   PROPERTY = "OG:IMAGE"  >';
    expect(extractCoverImageUrl(html, PAGE)).toBe('https://cdn.test/og.jpg');
  });

  it('thẻ meta không khép kín, thuộc tính đơn giản không làm hỏng parser', () => {
    const html = '<meta charset="utf-8"><meta property="og:image" content="https://cdn.test/og.jpg"'
      + ' <meta name="description" content="mô tả <b>đậm</b>">';
    expect(extractCoverImageUrl(html, PAGE)).toBe('https://cdn.test/og.jpg');
  });

  it('giải mã HTML entities trong content', () => {
    const html = '<meta property="og:image" content="https://cdn.test/a.jpg?a=1&amp;b=2&#38;c=3">';
    expect(extractCoverImageUrl(html, PAGE)).toBe('https://cdn.test/a.jpg?a=1&b=2&c=3');
  });

  it('chuẩn hoá URL tương đối theo URL trang cuối', () => {
    expect(extractCoverImageUrl('<meta property="og:image" content="/img/og.jpg">', PAGE))
      .toBe('https://source.test/img/og.jpg');
    expect(extractCoverImageUrl('<meta property="og:image" content="images/og.jpg">', PAGE))
      .toBe('https://source.test/articles/images/og.jpg');
    expect(extractCoverImageUrl('<meta property="og:image" content="//cdn.test/og.jpg">', PAGE))
      .toBe('https://cdn.test/og.jpg');
  });

  it('bỏ qua giá trị không phải http/https rồi lấy giá trị hợp lệ kế tiếp', () => {
    const html = '<meta property="og:image" content="javascript:alert(1)">'
      + '<meta property="og:image" content="ftp://cdn.test/x.jpg">'
      + '<meta property="og:image" content="https://cdn.test/ok.jpg">';
    expect(extractCoverImageUrl(html, PAGE)).toBe('https://cdn.test/ok.jpg');
  });

  it('bỏ qua giá trị rỗng, chỉ whitespace, có credentials và meta sai tên', () => {
    const html = '<meta property="og:image" content="   ">'
      + '<meta property="og:image" content="https://user:pass@cdn.test/x.jpg">'
      + '<meta property="og:title" content="https://cdn.test/khong-phai-anh.jpg">';
    expect(extractCoverImageUrl(html, PAGE)).toBeNull();
  });

  it('bỏ qua URL ảnh là IP nội bộ/loopback/link-local, lấy giá trị công khai kế tiếp', () => {
    const html = '<meta property="og:image" content="http://169.254.169.254/latest/meta-data/">'
      + '<meta property="og:image" content="http://192.168.1.5/private.jpg">'
      + '<meta property="og:image" content="http://[::1]/loopback.jpg">'
      + '<meta property="og:image" content="https://93.184.216.34/public.jpg">';
    expect(extractCoverImageUrl(html, PAGE)).toBe('https://93.184.216.34/public.jpg');
  });

  it('trả null khi trang không có metadata ảnh', () => {
    expect(extractCoverImageUrl('<html><head><title>x</title></head></html>', PAGE)).toBeNull();
    expect(extractCoverImageUrl('', PAGE)).toBeNull();
  });

  it('meta dùng name cho og:image vẫn được chấp nhận như trình duyệt phổ biến', () => {
    const html = '<meta name="og:image" content="https://cdn.test/name-og.jpg">';
    expect(extractCoverImageUrl(html, PAGE)).toBe('https://cdn.test/name-og.jpg');
  });

  it('thẻ meta cụt ở cuối (chưa có ">") không khớp, không ra URL cụt', () => {
    const html = '<html><head><meta property="og:image" content="https://cdn.test/cut.jpg';
    expect(extractCoverImageUrl(html, PAGE)).toBeNull();
  });

  it('thẻ meta cụt đứng sau thẻ hợp lệ vẫn lấy thẻ hợp lệ', () => {
    const html = '<meta property="og:image" content="https://cdn.test/ok.jpg">'
      + '<meta property="og:image" content="https://cdn.test/cut.jpg';
    expect(extractCoverImageUrl(html, PAGE)).toBe('https://cdn.test/ok.jpg');
  });
});
