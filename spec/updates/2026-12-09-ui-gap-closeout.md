# Spec Update — 2026-12-09 Hoàn thiện thanh đồng bộ, so sánh, bộ lọc và Portfolio

- **Spec version** 3.2.0 → 3.3.0 (MINOR)
- **Trigger** feature-update
- **Change** CR-012 (MODIFY), `spec/changes/2026-12-09-ui-gap-closeout.md`
- **Trạng thái** đã implement tại `f38aed3` (test scope 12 `implemented`); chưa kiểm bản in thật trên trình duyệt, chưa push/deploy

## Requirement mới hoặc bổ sung

| R | Nội dung |
|---|---|
| R-16 | THÊM nút "Cập nhật ngay" trên Header, chạy cùng luồng Sync Now, làm mới Header và dữ liệu màn đang xem |
| R-21 | THÊM số bài cạnh mỗi giá trị lọc. User duyệt: tổng trên `is_archived=FALSE`, không đổi theo tìm kiếm hay bộ lọc khác |
| R-23 | GHI NHẬN quyết định user: lựa chọn Portfolio được nhớ trên trình duyệt; bài không còn đủ điều kiện không vào bản xuất |

## Thực hiện requirement sẵn có (nội dung requirement không đổi)

| Mục CR | R | Hiện trạng code |
|---|---|---|
| 1 Thông tin đồng bộ và popup lịch sử trên Header | R-16 | Header chỉ có chấm màu và trạng thái |
| 3 Dòng Địa điểm ở So sánh | R-30 | Thiếu dòng |
| 4 Lọc nhiều giá trị công nghệ, trạng thái, khả thi, quy mô | R-21 | API và web chỉ nhận một giá trị |
| 6 Chọn Portfolio trên thẻ | R-23, R-32 | Chưa có nút |
| 7 Preset và sắp thứ tự | R-32 | Chỉ có chọn tất cả/bỏ chọn |
| 8 Cấu hình và bố cục Portfolio | R-33 | Thiếu bìa, bảng tổng hợp, tùy chọn, ảnh, `operationDetails`, nguồn |
| 9 Điều kiện vào Portfolio | R-23, R-32 | Code loại nhầm `status=archive`. Điều kiện đúng: `feasibility=feasible` và `is_archived=FALSE`; `status=archive` vẫn được chọn |

## Lỗi sẵn có sửa cùng đợt (user duyệt)

- Bản ghi chưa từng đánh giá (`feasibility` NULL) phải khớp lọc `pending` và đứng trước `not_feasible` khi sắp "Khả thi trước".
- Mở Chi tiết từ Shortlist (`shortlisted=1`) không được lỗi.

## Phần vẫn hoãn theo CR-002

Portfolio tiếp tục là bản in từ trình duyệt (`window.print()`). Không có export phía server, `portfolio_exports`, lịch sử export hay migration (R-19, R-34). Hệ quả cho hai câu trong requirement, giữ nguyên văn và không hạ cấp:

- R-32 "Backend phải kiểm tra": chưa có endpoint export. Trong đợt này, danh sách đủ điều kiện lấy từ `GET /api/solutions?feasibility=feasible` (API luôn loại `is_archived=TRUE`). Kiểm tra tại thời điểm export phía server vẫn hoãn.
- R-33 "`include_notes` mặc định false ở DB/API/UI": đợt này chỉ có UI. Phần DB/API vẫn hoãn.

## Ảnh hưởng

Header và hook tải dữ liệu dùng chung, màn Đồng bộ, Chi tiết, So sánh, bộ lọc Thư viện, contract và API `GET /api/solutions` (và previous/next của `GET /api/solutions/:id`), thẻ giải pháp, sidebar, màn Portfolio và bản in.
