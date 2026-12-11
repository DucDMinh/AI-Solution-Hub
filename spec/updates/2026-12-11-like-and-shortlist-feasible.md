# Spec Update — CR-044 Thích giải pháp, danh sách "Đã thích", Đã đọc, thẻ chỉ còn ba nút

- Ngày 2026-12-11
- Spec version 10.2.0 → 11.0.0 (MAJOR đề xuất — đổi hành vi Shortlist của R-27 và bỏ đánh giá nhanh CR-020 trên thẻ; chờ user xác nhận)
- Trigger `feature-update`
- Phân loại **ADDITIVE + MODIFY + REMOVE**
- Trạng thái: **kế hoạch, chờ duyệt**. Chưa implement.

## Yêu cầu (theo lời user)

- Mỗi thẻ giải pháp ở Library (lưới và danh sách) có đúng ba nút thao tác: **Thích**, **Danh sách rút gọn** và **Đã đọc**.
- Bấm "Đã đọc" cho giải pháp vào lưu trữ và đánh dấu đã đọc; bấm lại thì bỏ (bổ sung của user, thay yêu cầu "hai nút").
- Bấm Thích đưa giải pháp vào danh sách đã thích, bấm lại thì bỏ ra; có chỗ xem danh sách đó.
- Bấm Shortlist đưa vào danh sách rút gọn **và** đặt `feasibility=feasible`; badge trên thẻ đổi ngay.
- Thẻ không còn nút "Đánh giá" và nút "Hồ sơ giải pháp".

## Mặc định đề xuất, chờ user xác nhận khi duyệt plan

- D1. Thích lưu trong DB (`is_liked`, mặc định false), dùng chung cho mọi người, không đếm lượt.
- D2. Xem danh sách: mục sidebar "Đã thích" kèm số lượng, mở `/?liked=1`.
- D3. Bỏ Shortlist chỉ bỏ Shortlist, giữ nguyên khả thi.
- D4. Shortlist bài đang "Không khả thi" chuyển thành "Khả thi", ghi chú giữ nguyên.
- D5. Nút Shortlist ở đầu trang Chi tiết cùng hành vi mới; trang Chi tiết không có nút Thích.
- D6. (đã sửa theo CR-045) Chỉ liên kết **Chi tiết** mở Chi tiết; đánh giá đầy đủ làm ở trang Chi tiết; Portfolio chọn ở `/portfolio`.
- D7. Cột mới `is_read` (mặc định false), sync không ghi đè; không dùng `status` hay `is_archived`.
- D8. **Chọn một:**
  - **A (đề xuất, đang viết trong spec):** bài đã đọc xuống nhóm Lưu trữ sẵn có (`status=archive` hoặc `is_read`); phân trang, lọc, badge và Phân tích theo cùng quy tắc. Đánh đổi: `GET /api/solutions?status=archive` sẽ trả cả bài có `status: "new"` trong DTO, tức bộ lọc không còn khớp trường nó lọc (đổi contract, cần đưa vào test-scope); phương án B không có điểm này.
  - **B (thay thế):** bài đã đọc bị ẩn khỏi trang chủ, xem ở mục sidebar "Đã đọc" (`/?read=1`); không đổi quy tắc nhóm/badge trạng thái. Chọn B thì sửa R-51, R-20, R-21 trước khi build.
- D9. Không tự đánh dấu đã đọc khi mở Chi tiết; trang Chi tiết không có nút này.
- D10. Không đổi dữ liệu của các bài đã shortlist từ trước (không backfill "Khả thi").
- D11. Bỏ Thích khi đang xem "Đã thích": thẻ rời danh sách ở lần tải kế tiếp.

## Ảnh hưởng

- **Req:** THÊM R-50, R-51. SỬA R-12, R-17, R-20, R-21, R-23, R-27, R-28, R-29, R-32, R-37. DEPRECATED CR-020 (R-28).
- **DB:** một migration `0007` thêm hai cột `ai_solutions.is_liked`, `is_read` (`boolean NOT NULL DEFAULT false`). Không phá huỷ dữ liệu. Deploy không tự chạy migration: phải áp lên DB trước khi push `staging`.
- **API:** `GET /api/solutions?liked=`; DTO thêm `isLiked`, `isRead`; `PATCH /api/solutions/:id/evaluation` nhận `is_liked`, `is_read`. Thứ tự và bộ lọc `status` của `GET /api/solutions` tính `is_read` (D8-A).
- **UI:** thẻ Library, header Chi tiết, sidebar, chip điều kiện lọc; xoá dialog đánh giá nhanh.
- **Hệ quả:** shortlist làm bài đủ điều kiện Portfolio; ai mở web cũng đổi được trạng thái thích (cùng rủi ro công khai của CR-004).
- **Tài liệu intent** (`docs/BRD.md`: FR-LIST-004, FR-EVAL-007, FR-PORT-002, đánh giá bằng nút Lưu, thêm yêu cầu Thích và Đã đọc, FR-LIST-001, FR-FILTER-004): chỉ sửa sau khi user duyệt plan.
