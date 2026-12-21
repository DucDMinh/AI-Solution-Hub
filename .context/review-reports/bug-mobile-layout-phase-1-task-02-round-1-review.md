Agent: reviewer

# Review: bug-mobile-layout phase-1 task-02 round-1 (CR-075, phân trang)

- Review level: NORMAL
- Reason: sửa CSS/bố cục của 1 component presentational, không đụng auth/API/schema/shared state; có 1 nơi dùng duy nhất.
- Blast radius: `LibraryPagination` chỉ được dùng ở `library/library-screen.tsx:266` (Home/Thư viện). Không nơi nào khác import. Props/API không đổi.

## Verify commands + result
- Reviewer không chạy vitest/tsc/eslint (primary chạy). Dựa vào task file: vitest library 26 file PASS, tsc exit 0, eslint exit 0 (chưa được reviewer tự kiểm).
- Đối chiếu code bằng Read/Grep: Tailwind v4 (`@import 'tailwindcss'` trong globals.css, không tùy biến breakpoint) -> `sm` = 640px; `contents`, `col-span-3`, `col-start-3`, `row-start-1`, `grid-cols-[auto_1fr_auto]`, `justify-self-center`, `min-h-11` đều là utility hợp lệ.
- `Button` dùng `cn(...)` nên `className="col-start-3 row-start-1"` được gộp đúng; `min-h-11` luôn có từ base class.

## Phân tích CSS
- Dưới sm: nav `grid grid-cols-[auto_1fr_auto]`; wrapper `contents` nên `<p>` và ô "Số bài/trang" thành grid item trực tiếp. Sau đặt tường minh cột 3 hàng 1; Trước auto -> (1,1); p auto -> (1,2) (cột 3 đã bị Sau chiếm); ô số bài `col-span-3` không vừa hàng 1 -> hàng 2. Đúng ý, khớp số đo builder.
- Từ sm: `sm:flex` ghi đè `grid` (media query sinh sau trong CSS), `sm:flex-wrap sm:justify-between`, `items-center gap-3` giữ nguyên; wrapper `sm:flex sm:flex-wrap sm:items-center sm:gap-3` ghi đè `contents`. Các class grid (`col-span-3`, `col-start-3`, `row-start-1`, `justify-self-center`, `grid-cols-*`) bị bỏ qua trong flex. `justify-center sm:justify-start` -> desktop = flex-start như cũ. Tương đương class cũ; khớp số đo 1280/1024/640 của builder.
- Chiều rộng cột giữa ở 320px: ~112px, đủ cho "Trang 10/12" (không tràn); ở 375-428 thoải mái.
- aria: nav aria-label "Phân trang", p `aria-live="polite"`, aria-label "Trang trước"/"Trang sau", hit target 44px (`min-h-11`) đều giữ. Wrapper `display: contents` chỉ là div không role nên không dính lỗi a11y của contents (nút/bảng/list).

## Skill gates
- aislop / oxlint / ocr: skip (primary phụ trách lint; không chạy được shell phụ trong review này).
- AI-readable: OK (comment giải thích ý đồ ngắn, file 56 dòng, hàm < 50 dòng, 0 indicator).
- Responsive Checklist Gate (diff đụng UI), xác minh bằng CSS math + số đo builder, không mở browser:
  - Layout không h-scroll: OK (builder đo 428/375/390/640/1024/1280 không h-scroll; grid `auto 1fr auto` không tràn).
  - Mobile-first: OK (grid mặc định, `sm:` khôi phục).
  - Typography/spacing: N/A (không đổi; `text-sm` cũ).
  - Media: N/A.
  - Touch target >= 44px: OK (Button `min-h-11`; ô số bài `min-h-11`).
  - Viewport/a11y (100vh, reduced-motion): N/A.
- ai-friendly-web / blitzstrike: N/A (không public page, không auth/input).

## Findings

[MINOR] library-pagination.tsx:35-53 — thứ tự Tab lệch thứ tự nhìn thấy dưới sm.
DOM: Trước, [Trang, Số bài/trang combobox], Sau. Dưới sm hình ảnh là hàng 1 `Trước | Trang | Sau`, hàng 2 `Số bài/trang`. Tab đi Trước -> combobox (hàng dưới) -> Sau (hàng trên). Đây là WCAG 2.4.3/1.3.2 lệch nhẹ (focus nhảy xuống rồi lên). Desktop không đổi nên không phải hồi quy; chỉ là kết quả của việc giữ DOM cũ + `row-start-1` cho Sau. Đề xuất (nếu muốn xử lý): đặt DOM Trước, Trang, Sau, rồi ô Số bài/trang; dùng `sm:order-*` hoặc dựng lại wrapper để từ sm vẫn ra bố cục cũ. Rủi ro đổi bố cục desktop nên có thể hoãn sang task riêng; nếu hoãn thì ghi vào Residual risk.

[MINOR] library-pagination.test.tsx:42-57 — các assertion class chuỗi yếu, chỉ giữ chỗ chống xóa nhầm.
- `toContain('sm:flex')` khớp cả `sm:flex-wrap` nên không chứng minh nav có `sm:flex`.
- Không có test cho wrapper `contents` / `sm:flex` (chính phần dễ hỏng nhất: nếu bị gỡ `contents`, p và ô số bài rơi vào cột 2 và bố cục hỏng, test vẫn xanh).
- jsdom không có layout nên không bắt được lỗi bố cục thật; đây là giới hạn thừa nhận được, bù bằng số đo browser của builder.
Đề xuất: thêm assertion `nav.firstElementChild.nextElementSibling.className` chứa `contents` và `sm:flex`, và tách token chính xác (`className.split(/\s+/)`) thay vì substring.

[MINOR] test 'Trước đứng đầu và Sau đứng cuối...' (dòng 34-40) có giá trị bắt hồi quy cấu trúc DOM/a11y tốt; các test hành vi (disable, onChange, onPageSizeChange, total=0) trùng behavior cũ, hợp lý. Không còn issue.

Không có CRITICAL/MAJOR.

## Ghi chú không-gây-FAIL
- Cây có thay đổi chưa commit của task 3 (search-box) được bỏ qua theo yêu cầu.
- Task file mục "Verification summary" còn trống, primary điền sau.

## Residual risk
- Reviewer chưa tự chạy vitest/tsc/eslint (shell bị giới hạn, primary chạy); bố cục dựa vào CSS math + số đo của builder, chưa mở browser theo yêu cầu.
- Thứ tự Tab lệch nhẹ dưới sm (xem MINOR 1).

## Verdict
PASS (round 1): không còn CRITICAL/MAJOR; bug repro status PASS có số đo trước/sau cụ thể (428/375/390) và desktop 1280/1024/640 không đổi. Nên sửa hai MINOR nếu rẻ (test chặt hơn là rẻ; Tab order cân nhắc).
