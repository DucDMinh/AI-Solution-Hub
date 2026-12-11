# Spec Update — CR-044 Thích giải pháp, danh sách "Đã thích", Đã đọc, thẻ chỉ còn ba nút

- Ngày 2026-12-11
- Spec version 10.2.0 → 11.0.0 (MAJOR — đổi hành vi Shortlist của R-27 và bỏ đánh giá nhanh CR-020 trên thẻ; user duyệt plan 2026-12-11)
- Trigger `feature-update`
- Phân loại **ADDITIVE + MODIFY + REMOVE**
- Trạng thái: **đã duyệt plan 2026-12-11; phase 1 đã implement và PASS** (commit e90bfc9, e8aca51, cf86c11).

## Yêu cầu (theo lời user)

- Mỗi thẻ giải pháp ở Library (lưới và danh sách) có đúng ba nút thao tác: **Thích**, **Danh sách rút gọn** và **Đã đọc**.
- Bấm "Đã đọc" đánh dấu bài đã đọc: bài ẩn khỏi trang chủ và xem ở mục sidebar "Đã đọc" (user chốt D8). Đây là bổ sung của user, thay yêu cầu "hai nút".
- Có danh sách các bài đã thích để xem lại (bấm Thích thì bài vào danh sách đó).
- Bấm Shortlist đưa vào danh sách rút gọn **và** đặt `feasibility=feasible`; badge trên thẻ đổi ngay.
- Thẻ không còn nút "Đánh giá" và nút "Hồ sơ giải pháp".
- **User xác nhận (2026-12-11), yêu cầu đã chốt:** đúng ba nút Thích (Like), Danh sách rút gọn (Shortlist), Đã đọc, cùng liên kết xem chi tiết hiện có (giữ nhãn **Chi tiết**); bỏ nút "Đánh giá".

## Mặc định đã duyệt cùng plan (2026-12-11)

- D1. Thích bật/tắt được (bấm lại thì bỏ), lưu trong DB (`is_liked`, mặc định false), dùng chung cho mọi người, không đếm lượt, không đổi trường khác.
- D2. Hình thức xem: mục "Đã thích" ở sidebar nhóm "Khám phá" (`/?liked=1`); mục "Đã đọc" (đã chốt ở D8) cùng nhóm, đường dẫn `/?read=1`; cả hai kèm số lượng.
- D3. Bỏ Shortlist chỉ bỏ Shortlist, giữ nguyên khả thi.
- D4. Shortlist bài đang "Không khả thi" chuyển thành "Khả thi", ghi chú giữ nguyên.
- D5. Nút Shortlist ở đầu trang Chi tiết cùng hành vi mới; trang Chi tiết không có nút Thích.
- D6. (đã sửa theo CR-045) Chỉ liên kết **Chi tiết** mở Chi tiết; đánh giá đầy đủ làm ở trang Chi tiết; Portfolio chọn ở `/portfolio`.
- D7. Cột mới `is_read` (mặc định false), bật/tắt được (bấm lại thì bài về trang chủ), sync không ghi đè, không đổi trường khác; không dùng `status` hay `is_archived`.
- D8. **ĐÃ CHỐT (user, 2026-12-11): "Ẩn, xem mục riêng".** Bài đã đọc ẩn khỏi trang chủ, xem ở mục sidebar "Đã đọc". Không đổi cách chia nhóm theo `status`.
- D9. Không tự đánh dấu đã đọc khi mở Chi tiết; trang Chi tiết không có nút này.
- D10. Không đổi dữ liệu của các bài đã shortlist từ trước (không backfill "Khả thi").
- D11. Thời điểm thẻ rời danh sách: bỏ Thích khi đang xem "Đã thích" thì rời ở **lần tải kế tiếp** (như lọc Shortlist hiện tại); bật/tắt Đã đọc thì rời **ngay** (danh sách tải lại nền). Hai hành vi khác nhau.
- D12. "Đã thích" và shortlist vẫn hiện bài đã đọc; tìm kiếm, số đếm, phân trang, Bài trước/Bài tiếp của trang chủ không gồm bài đã đọc; Portfolio và Phân tích không đổi.
- D13. Số đếm cạnh bộ lọc theo phạm vi màn đang xem: trang chủ = bài chưa đọc; "Đã đọc" = bài đã đọc; "Đã thích" và shortlist = mọi bài chưa archived, cả đã đọc lẫn chưa đọc.
- D14. Phân tích vẫn tính bài đã đọc, nên bấm một cột để về trang chủ có thể thấy ít bài hơn con số ở cột.
- D15. Mở Chi tiết một bài đã đọc bằng deep-link từ ngữ cảnh trang chủ: Bài trước/Bài tiếp bị vô hiệu.

## Ảnh hưởng

- **Req:** THÊM R-50, R-51. SỬA R-12, R-17, R-20, R-21, R-22, R-23, R-25, R-27, R-28, R-29, R-32, R-37. DEPRECATED CR-020 (R-28).
- **DB:** một migration `0007` thêm hai cột `ai_solutions.is_liked`, `is_read` (`boolean NOT NULL DEFAULT false`). Không phá huỷ dữ liệu. Deploy không tự chạy migration: phải áp lên DB trước khi push `staging`.
- **API:** `GET /api/solutions?liked=`; DTO thêm `isLiked`, `isRead`; `PATCH /api/solutions/:id/evaluation` nhận `is_liked`, `is_read`. Thêm `read=true|false` cho `GET /api/solutions` và `GET /api/tags` (chỉ đổi `count`); không truyền = không lọc, nên Portfolio, Phân tích, Quản lý thẻ không đổi.
- **UI:** thẻ Library, header Chi tiết, sidebar, chip điều kiện lọc; xoá dialog đánh giá nhanh.
- **Hệ quả:** shortlist làm bài đủ điều kiện Portfolio; ai mở web cũng đổi được trạng thái thích (cùng rủi ro công khai của CR-004).
- **Tài liệu intent** (`docs/BRD.md`: FR-LIST-004, FR-EVAL-007, FR-PORT-002, đánh giá bằng nút Lưu, thêm yêu cầu Thích và Đã đọc, FR-LIST-001): chỉ sửa sau khi user duyệt plan.
