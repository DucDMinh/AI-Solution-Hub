# CR-061 — Shortlist đánh dấu Đã đọc, Đã đọc xếp theo mới đọc, thanh nút dính ở Chi tiết, tiêu đề thẻ là liên kết

**spec_version:** 20.0.0 → 21.0.0 (MAJOR) · **test scope:** 70 → 71 (planned) · **Trigger:** feature-update.

Change request: `spec/changes/2026-12-16-shortlist-marks-read-detail-sticky-actions.md`. User đã duyệt plan 2026-12-16 (chỉnh D6 so với đề xuất ban đầu); chưa implement.

**Requirements:**
- SỬA R-27: bật Shortlist gửi thêm `is_read=true` trong cùng request; bỏ Shortlist không bỏ Đã đọc; lần Lưu đánh giá ở Chi tiết (CR-056) đổi sang Khả thi cũng gửi `is_read=true`; đổi sang giá trị khác không bỏ Đã đọc.
- SỬA R-51: thêm `read_at`; mục Đã đọc xếp theo `read_at`; thay "trang Chi tiết không có nút này" (CR-044 D9), vẫn không tự đánh dấu đã đọc khi mở Chi tiết.
- SỬA R-50: Chi tiết có nút Thích.
- SỬA R-24: thanh nút dính ba nút ở góc phải; bỏ nút Shortlist riêng ở đầu trang.
- SỬA R-20: tiêu đề thẻ là liên kết Chi tiết (đảo CR-045 chỉ cho tiêu đề).
- SỬA R-12: đồng bộ không ghi đè `read_at`. THÊM §13 mục 38.

**Vì sao MAJOR:** đảo ba quy tắc đã duyệt trước đó (CR-044 D9 "Chi tiết không có Thích/Đã đọc", câu CR-045 "tiêu đề không bấm được", nút Shortlist ở đầu trang Chi tiết) và đổi nghĩa thao tác Shortlist (thêm tác dụng phụ Đã đọc). Cùng cách phân loại với CR-052 và CR-057.

**Mặc định (user đã duyệt cùng plan, D6 được chỉnh):**

| # | Mặc định | Phương án khác |
|---|---|---|
| D1 | Bỏ Shortlist chỉ bỏ shortlist, giữ Đã đọc | Bỏ luôn Đã đọc |
| D2 | Bỏ đánh dấu Đã đọc thì xoá `read_at` | Giữ `read_at` cũ |
| D3 | Bật Shortlist cho bài đã đọc sẵn giữ nguyên `read_at` (không nhảy lên đầu mục Đã đọc) | Cập nhật `read_at` = lúc bật Shortlist |
| D4 | Sắp xếp theo `read_at` là hành vi của mục Đã đọc (`read=true`): Mới nhất = đọc gần nhất, Cũ nhất = đọc lâu nhất, Khả thi trước = khả thi rồi đọc gần nhất; `read_at` rỗng xếp sau. Không thêm giá trị `sort`, không đổi URL | Thêm lựa chọn sắp xếp mới "Đọc gần nhất" |
| D5 | Bài đã đọc từ trước không backfill; `read_at` rỗng, xếp sau bài có `read_at` | Backfill `read_at` = `sheet_updated_at` hoặc lúc migration |
| D6 (user chỉnh) | Lần Lưu đánh giá ở Chi tiết **đổi sang Khả thi** (tự thêm Shortlist, CR-056) cũng đánh dấu đã đọc, `read_at` theo D3. Đổi sang Cần xem xét/Không khả thi bỏ Shortlist nhưng không bỏ Đã đọc; chỉ sửa ghi chú không gửi `is_read` | Không tự đánh dấu đã đọc (đề xuất ban đầu) |
| D7 | Giữ cả liên kết tiêu đề lẫn liên kết **Chi tiết** | Bỏ liên kết **Chi tiết** |
| D8 | Không trả `read_at` trong DTO (web không cần) | Thêm `readAt` vào DTO |
| D9 | Bật Shortlist ở Trang chủ làm bài rời Trang chủ ngay (hệ quả của R-51) | — (user đã nêu hệ quả này, cần xác nhận đúng ý) |
| D10 | Thanh nút Chi tiết: dính dưới topbar, góc phải; từ `md` trở lên có nhãn chữ, dưới `md` chỉ biểu tượng, hàng ngang 44 px không dùng vùng đáy màn hình (tránh đè thông báo `fixed right-4 bottom-4`) | Thanh dọc cố định giữa mép phải; hoặc thanh đáy trên mobile |

**Quy tắc bổ sung sau pre-plan validator (spec-validator vòng 1–2):**
- Thanh nút Chi tiết neo ngay dưới topbar kể cả khi topbar xuống dòng; từ `md` trở lên nằm trong cột riêng bên phải nên không chồng lên nội dung khi cuộn; dưới `md` là một dòng riêng, nền đặc, chỉ biểu tượng.
- Nút Đã đọc của một bài tạm vô hiệu khi Shortlist của bài đó đang chờ lưu.
- Câu cũ đã đồng bộ: R-27 (CR-044/056) không còn nói "nút Shortlist ở đầu trang"; "thao tác sau cùng thắng" đổi thành "lựa chọn tự chọn trong form được giữ tới khi Lưu và thắng nút Shortlist bấm trước đó"; R-20 (CR-037/045) có chú thích tiêu đề nay là liên kết; R-29 thêm `read_at`.

**Ảnh hưởng:** DB (cột `ai_solutions.read_at` nullable, migration 0010 chỉ thêm cột, không `DROP`, không backfill, không `HIGH_RISK_MIGRATION`), API (`PATCH /api/solutions/:id/evaluation` ghi `read_at`; sắp xếp danh sách và Bài trước/Bài tiếp khi `read=true`), web (thao tác Shortlist, thanh nút Chi tiết, tiêu đề thẻ, nhãn sắp xếp mục Đã đọc). Contract `EvaluationPatch` và `SolutionDTO` không đổi; không đổi cách API tính `is_read`.

**Rủi ro vận hành:** migration 0010 phải được áp lên DB staging trước khi push code (PATCH ghi `read_at`); áp lên production trước khi promote `main`. Áp trước code là an toàn vì chỉ thêm cột rỗng được.
