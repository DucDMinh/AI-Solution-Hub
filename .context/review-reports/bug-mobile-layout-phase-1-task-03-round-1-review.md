Agent: reviewer

# Review bug-mobile-layout · phase-1 · task-03 · round 1 (CR-075)

- Review level: NORMAL
- Reason: sửa class CSS trong 1 component UI, không đụng API/auth/schema/state; có test mới. Component dùng chung 2 nơi nhưng chỉ đổi class hiển thị.
- Blast radius: `SearchBox` được dùng ở `layout/topbar-search.tsx` và `library/library-toolbar.tsx` (grep). Không prop/export nào đổi. Chỉ ảnh hưởng giao diện dưới `lg`: nhãn kbd ẩn, đệm phải ô nhập về mặc định.

## Verify
- Không chạy vitest/tsc/eslint/oxlint/aislop/ocr (primary tự chạy; builder báo 380 test PASS). Không chạy app/browser theo yêu cầu. Chỉ đọc source và test.
- `git diff` bị hook từ chối (lỗi Bash của reviewer); đã đọc trực tiếp file thay thế, không retry.

## Kiểm tra theo yêu cầu
- Class Tailwind hợp lệ: `hidden ... lg:grid` (kbd), `lg:pr-20` (input). `hidden` rồi `lg:grid` là mẫu chuẩn; `place-items-center` chỉ có tác dụng khi grid, nên đúng.
- Đệm phải: `components/ui/input.tsx` có `px-[11px]` mặc định. `pl-9` ghi đè trái. `pr-20` cũ bị bỏ nên dưới lg còn pr 11px (khớp số đo builder: pr 11px). Từ lg `lg:pr-20` thắng (builder đo 80px ở 1024/1280). Input dùng `cn` để gộp className.
- Phím tắt Ctrl+K và `/`: hook `useSearchShortcut` không đổi (dòng 8-24). Chỉ gắn vào `ref` của input, không phụ thuộc kbd hay class. Trên màn nhỏ vẫn focus được (nhưng điện thoại không có Ctrl+K nên vô hại).
- kbd còn `aria-hidden="true"` (dòng 62), `pointer-events-none`.
- Usages: 2 chỗ gọi, đều chỉ truyền `value/onSearch/live`; không bị vỡ. Không test/file nào khác tham chiếu `pr-20` hay "Ctrl + K" (grep).
- Test `search-box.test.tsx`: 4 test. 2 test class (kbd `hidden` + `lg:grid` + không `grid` trần + aria-hidden; input không `pr-20` và có `lg:pr-20`) FAIL trên code cũ theo task file, PASS sau fix. 2 test phím tắt là regression guard. jsdom không tính CSS nên test chỉ khóa class, không đo bố cục; số đo bố cục là evidence Chromium của builder. Chấp nhận được cho bug thuần class.

## Responsive Checklist Gate (diff đụng UI)
- Layout, không scroll ngang: OK (ẩn kbd, không thêm phần tử; theo số đo builder 375/390/428 vùng chữ 296.2 / 311.4 / 349 so với placeholder 277.6).
- Typography / Spacing: OK (không đổi; dùng scale Tailwind).
- Media: N/A.
- Touch target: OK (input giữ `min-h-11`, 44px; kbd không tương tác).
- Viewport/A11y: OK (kbd aria-hidden, không `100vh`, không overflow hidden che lỗi).
- Chưa xác minh: iOS/Safari thật (font rộng hơn). Ở 375 còn dư 18.6px trong Chromium; task file đã ghi rõ residual risk.

## Skill gates
- aislop: skip, không chạy (không có quyền shell cho reviewer; đọc diff thủ công, không thấy narrative comment/dead code/fallback ẩn).
- oxlint / anti-slop: skip, không chạy; primary đã chạy eslint/tsc. Diff TS/JS không có pattern anti-slop (không reduce spread, không object-param mới).
- ocr: skip, không chạy.
- AI-readable: OK (file 67 dòng, hàm ngắn, comment giải thích WHY; không đổi luồng chính, không cần cập nhật README/ARCHITECTURE).
- ai-friendly-web: N/A (trang nội bộ).
- blitzstrike: N/A.

## Findings
- [MINOR] `search-box.test.tsx:13-27` — test class khóa chuỗi class chứ không đo kết quả hiển thị, nên đổi breakpoint hợp lệ khác (vd `xl:`) sẽ làm test đỏ dù không lỗi. Chấp nhận (jsdom không có layout); không bắt buộc sửa.
- [MINOR] Pre-existing, ngoài phạm vi: `/solutions` có hai SearchBox, một ô 0x0 ẩn (task file đã ghi). Không sửa trong task này.
- Không có CRITICAL hay MAJOR.

## Verdict: PASS
Không còn CRITICAL/MAJOR. Bug repro status PASS, evidence là số đo Chromium cộng test class trong task file. Việc vitest/tsc/eslint do primary chạy; tôi không chạy và không tự xác nhận.
