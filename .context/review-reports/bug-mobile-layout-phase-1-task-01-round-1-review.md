Agent: reviewer

# Review: bug-mobile-layout · phase-1 · task-01 · round 1 (CR-075 task 1/3)

- Review level: STRICT
- Reason: chạm shared layout (`SidebarContent`, `AppShell`) dùng cho mọi màn, focus management của `<dialog>` modal (a11y), thêm prop mới vào component dùng chung cho desktop và mobile.
- Blast radius: `apps/web/src/components/layout/{mobile-drawer,sidebar,app-shell}.tsx` + test mới. Grep toàn `apps/web/src`: `MobileDrawer`, `MobileDrawerCloseButton`, `SidebarContent`, `closeSlot` chỉ được dùng trong `app-shell.tsx`; không có consumer/test khác phụ thuộc cấu trúc cũ (hàng sticky chứa X). Desktop: không truyền `closeSlot`, markup hàng logo giữ nguyên (`{closeSlot}` là `undefined`).

## Verify commands + result
- Bash của reviewer bị hook từ chối cho `pnpm exec vitest ... | tail`, `pnpm exec tsc --noEmit`. Theo Tool Loop Guard: DỪNG, không đổi biến thể. Kết quả vitest/eslint/oxlint/tsc dưới đây là **số liệu Builder tự báo trong task file, reviewer KHÔNG tự kiểm lại được** (Blocked, ghi Residual risk).
  - Builder báo: vitest layout 282/282 pass; eslint exit 0; oxlint (4 file) exit 0; tsc --noEmit (apps/web) exit 0.
- Đã làm: đọc toàn bộ 3 file source + file test (Read), `git status`, `git diff --stat` (3 file, +23/-11), Grep blast radius.
- Responsive/UI gate (diff đụng UI): không dùng browser (pane đang bận theo yêu cầu). Xác minh bằng đọc code:
  - Layout: X là `ml-auto shrink-0` trong hàng `flex items-center gap-1`; cột `min-w-0` của logo co được; nút `size="icon"` cùng component với nút desktop (44x44 theo đo Builder) -> touch target OK. Không có `px` cố định mới, không `100vh` mới (dialog đã `h-dvh`). OK.
  - Số đo Builder (428/375/390: X top 22, logo y 16, không chồng, scrollH = clientH; desktop 1280/1024 không đổi) khớp với cấu trúc code. Không tái kiểm được. Chưa đo ngang (H-scroll) ở 428 (Builder tự ghi "chưa đo", suy từ cùng bố cục 208px).
  - Typography/media/prefers-reduced-motion: N/A (không đổi).

## Skill gates
- aislop: skip (không chạy được shell ngoài phạm vi cho phép; diff nhỏ, đọc tay không thấy narrative comment thừa, dead code, swallowed error).
- oxlint/anti-slop: Builder báo exit 0; reviewer không tự chạy (Bash bị chặn). Đọc tay: không `any`, không object-parameter mới đáng kể (`{ onClose }: { onClose: () => void }` props component React, bình thường).
- ocr: skip, không cấu hình/không chạy.
- AI-readable: OK. Tên rõ (`closeSlot`, `drawerClose`, `closeDrawer`, `MobileDrawerCloseButton`), comment giải thích WHY, file < 300 dòng, hàm < 50 dòng, không magic number.
- ai-friendly-web: N/A (màn nội bộ). blitzstrike: N/A (không auth/API).
- Surgical diff: OK. Mọi dòng trace về task. `closeDrawer` thay `() => setOpen(false)` nội tuyến trước đó cho `MobileDrawer.onClose` (tái dùng cho nút X) hợp lý.

## Phân tích logic (các yêu cầu giữ)
1. Modal + `showModal`: không đổi (`mobile-drawer.tsx:28-33`). Label `aria-label="Điều hướng"` giữ. OK.
2. Label nút X: "Đóng điều hướng", `aria-hidden` icon. OK.
3. Focus trap / focus ban đầu: `showModal` focus phần tử focusable đầu tiên theo DOM. X nằm trong hàng logo, **trước** `<nav>`, và ảnh/`<p>` không focusable -> X vẫn là phần tử focusable đầu tiên, giống trước sửa. Focus trap do browser lo (không đổi). OK.
4. Esc / scrim: `onCancel` -> `onClose`, `onClick` target===currentTarget. Không đổi. Nút X là target riêng (button), không kích hoạt nhánh scrim. OK.
5. Trả focus về nút mở: cleanup effect `trigger?.focus()` khi `open` -> false, kể cả khi đóng bằng X (state `open` đổi). Test 3 xác nhận. OK.
6. Không nút đóng thứ hai: drawer không truyền `onCloseNav` nên không render "Thanh điều hướng"; desktop không truyền `closeSlot` nên không có "Đóng điều hướng". Test 2 và 5 phủ. OK.
7. Click link đóng drawer vs click X: wrapper `div.contents` `onClick` chỉ `setOpen(false)` khi `target.closest('a')`; X là `<button>` ngoài thẻ `a` nên wrapper không xử lý, chỉ `onClick` của Button gọi `closeDrawer`. Bubble lên `dialog.onClick`: `target !== currentTarget` nên không gọi lần hai. Không có đóng kép; kể cả có, `setOpen(false)` idempotent. OK.
8. Suspense fallback có `closeSlot={drawerClose}` (`app-shell.tsx:117`) -> X không biến mất khi đang tải `useSearchParams`. OK. Cùng một element `drawerClose` dùng ở 2 nhánh nhưng chỉ một nhánh mount tại một thời điểm. OK.
9. `closeDrawer` đổi identity mỗi render: `MobileDrawer` effect chỉ phụ thuộc `[open, returnFocusRef]`, không bị chạy lại. OK.
10. `dialog` UA có `overflow:auto`; bỏ hàng sticky -> hết tràn 52px (Builder đo scrollH = clientH). Hợp lý.

## Chất lượng test (`mobile-drawer-close.test.tsx`, 5 test)
- Test 1 ("nút đóng là con trực tiếp của hàng logo") thực sự bắt lỗi: trước sửa X là con trực tiếp của hàng sticky ở dialog, `parentElement !== logoRow()` -> FAIL; sau sửa PASS. Selector `closest('div.flex')` từ ảnh NTA trả đúng hàng logo (div cha `min-w-0` không có class `flex`). Hợp lệ, dù phụ thuộc cấu trúc DOM/class (giòn nhẹ, chấp nhận được cho test hồi quy bố cục vì jsdom không đo được layout).
- Test 2, 5 là bảo vệ chống nút đóng thứ hai (mới, tuy khó fail trước sửa; ok là guard).
- Test 3, 4: đóng bằng X và Esc + trả focus (chạy qua effect thật; `showModal/close` được stub, nên không chứng minh focus trap thật, nhưng đó là hành vi browser không đổi).
- Test dùng `AppShell` thật, mock `next/navigation` tối thiểu, mock `fetch`; không false-confidence đáng kể.

## Findings

### BLOCKER
Không có.

### MAJOR
Không có.

### MINOR
1. [MINOR] `apps/web/src/components/layout/mobile-drawer.tsx:15-20` / task file "Residual risk 2": X không còn sticky. Khi nav cao hơn viewport (ví dụ điện thoại xoay ngang 667x375 hoặc màn rất thấp, nav cao khoảng 672px) X ở đầu hàng logo sẽ cuộn mất khi người dùng cuộn nav xuống; vẫn đóng được bằng Esc/scrim (scrim còn hiển thị bên phải do dialog rộng 208px, max 85vw) và cuộn lên lại. Là đánh đổi có chủ ý, đã ghi nhận; không chặn. Đề xuất (không bắt buộc): để X `sticky` trong hàng logo nếu sau này có phản hồi, hoặc ghi vào spec DESIGN.
2. [MINOR] Test chưa phủ: (a) click một link trong drawer vẫn đóng drawer (hành vi ở `app-shell.tsx:150` được yêu cầu giữ, không có test sau thay đổi); (b) nhánh Suspense fallback có X. Đề xuất: thêm 1 test bấm `a` trong dialog rồi expect dialog đóng; fallback khó test trong jsdom nên chấp nhận bỏ.
3. [MINOR] Focus ring iOS Safari (Builder đã ghi Residual risk, không kiểm được trên thiết bị thật). Hành vi `showModal` focus X không đổi so với trước sửa nên không phải hồi quy.

## Residual risk / Blocked
- Blocked: không tự chạy được vitest/eslint/oxlint/tsc (hook từ chối Bash của reviewer). Dựa vào báo cáo Builder (282/282, exit 0). Primary nên chạy lại `pnpm run test` (scope layout), `pnpm run lint`, `pnpm run typecheck` trước commit nếu muốn bằng chứng độc lập.
- Số đo trình duyệt (X top 22, logo y 16, scrollH) chưa tái kiểm; đã đối chiếu với code, nhất quán.
- Ghi chú phạm vi: working tree còn thay đổi khác cho task 2/3; chỉ xét `layout` drawer/sidebar/app-shell theo yêu cầu.

## Verdict: PASS (với điều kiện primary xác nhận lại verify commands vì reviewer không chạy được; không còn BLOCKER/MAJOR)
