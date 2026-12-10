# Spec Update — 2026-12-09 portfolio-print-redesign

**spec_version:** 7.2.0 → 7.3.0 (MINOR — đổi cách trình bày bản in của requirement hiện có)
**Trigger:** feature-update
**Requirements:** SỬA R-33 (bố cục bản in A4 Portfolio); THÊM §13 mục 24. R-34 không đổi.
**Change request:** CR-031.
**Design đã chốt:** `docs/design-preview/codex-portfolio-print.html` (+ bản PDF).
**Implementation:** chưa implement tại thời điểm phát hành (scope 30, `implementationStatus: pending`).

## Thay đổi

- **SỬA R-33 — bản in A4:** thay bản in Tailwind một cột bằng bố cục tờ A4 theo mẫu Codex: bìa hero full-bleed, mục lục giữ thứ tự chọn + STT 2 chữ số, bảng tổng hợp 7 cột, mỗi giải pháp một tờ chi tiết có masthead/footer riêng.
- **Khổ in:** `@page { size: A4; margin: 0 }` + mỗi tờ `210×297 mm` tự padding `14mm 15mm 13mm` (bìa tràn viền). Tờ cuối không `break-after`; tờ chi tiết dài được phép trải trang, tiêu đề mục `break-after: avoid`.
- **Preview trên màn:** giả lập tờ A4 (nền canvas xanh xám, tờ trắng có bóng, xếp dọc) để thấy đúng bản in.
- **Bảng màu:** xanh đậm `#10283f`, xanh `#174f9a`, nền rửa `#edf4fa`, xanh chanh `#dcf58d`, giấy trắng; `print-color-adjust: exact` để giữ nền khi in. Font sản phẩm **Be Vietnam Pro** (mock dùng Segoe UI).
- **Ảnh:** dùng ảnh thật (http/https) của giải pháp trong dải ảnh khi bật toggle; không có ảnh thì bỏ khối (mock dùng sơ đồ minh họa, app không có dữ liệu đó).
- **Giữ nguyên:** toggle Ảnh · Bảng tổng hợp · Ghi chú nội bộ (mặc định tắt), nội dung/trường dữ liệu, luồng `In / Lưu PDF` (chờ ảnh tối đa 8 giây, ẩn chrome ứng dụng, `beforeprint` cập nhật ngày xuất), không đổi API/DB/`portfolio_exports`.
- **§13 mục 24:** ghi quyết định của user (2026-12-09) chọn mẫu Codex thay 2 phương án A/B trước đó.

## Trước → sau (R-33)

| | Trước (7.2.0) | Sau (7.3.0) |
|---|---|---|
| Khổ giấy | Không đặt `@page`; chảy liên tục trên giấy | `@page` A4 lề 0, mỗi tờ A4 tự padding, `break-after: page` |
| Bìa | `<header>` chữ đơn giản | Hero xanh đậm full-bleed + 3 ô thông tin + thanh phân bổ lĩnh vực |
| Mục lục | Danh sách số thứ tự, không có lĩnh vực | Giữ thứ tự chọn, STT 2 chữ số + lĩnh vực |
| Bảng tổng hợp | Viền kín, header mặc định | Header nền đậm, kẻ ngang nhẹ, 7 cột, `thead` lặp |
| Chi tiết | Bài nối tiếp, không ngắt trang | Mỗi giải pháp một tờ: số lớn, dải thông tin, khối hiệu quả + chỉ số, dải ảnh |
| Đầu/chân trang | Không có | Mỗi tờ có masthead + footer |
| Preview màn | Canvas thường | Giả lập tờ A4 có bóng trên nền canvas |

## Ảnh hưởng

- **Modules:** `portfolio`, `print`.
- **Files dự kiến:** `apps/web/src/components/portfolio/portfolio-document.tsx` (bố cục tờ A4), `apps/web/src/components/portfolio/portfolio-screen.tsx` (canvas preview A4), `apps/web/src/app/globals.css` (lớp in `@page`, `.portfolio-sheet`), test `portfolio-document.test.tsx` / `portfolio-screen.test.tsx`.
- **Docs ở bước build:** `.context/design-spec.md` (screen Portfolio), `docs/DESIGN.md` (as-built ở close-out) — nếu đổi mô tả bản in.
- **Dependents:** `portfolio-settings.tsx` (toggle) không đổi hành vi; `imageUrls`/`parseSources`/`splitPipe` giữ nguyên; route `/portfolio` và dữ liệu fetch không đổi.
- **Regression:** in Ctrl+P từ màn Portfolio, ảnh lỗi/treo không chặn in, ngày xuất theo thời điểm in, toggle Ảnh/Bảng/Ghi chú, không in chrome ứng dụng, không tràn ngang preview trên mobile.
- **Không đổi:** API, DB/migration, contract, `portfolio_exports`, luồng export/lưu lịch sử.
