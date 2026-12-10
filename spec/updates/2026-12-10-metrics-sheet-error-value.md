# Spec Update — 2026-12-10 metrics-sheet-error-value


- **Trigger** `bug-fix`
- **Work item** `bug/metrics-sheet-error-value`
- **Yêu cầu liên quan** R-15, R-17. Giữ nguyên phiên bản spec và contract API.

Google Sheets có thể trả về mã lỗi công thức như `#ERROR!` trong ô dữ liệu. Khi đồng bộ, bộ phân tích bỏ mục trùng hoàn toàn với mã lỗi trong danh sách chỉ số, ảnh, video và thẻ sau khi cắt khoảng trắng, không phân biệt chữ hoa và chữ thường. Ô chỉ số nguyên văn vẫn được lưu để đối chiếu.

API lọc cùng các mã lỗi khi trả dữ liệu cũ trong trường chỉ số, ảnh, video, thẻ và thẻ tùy chỉnh. Danh sách còn mục hợp lệ được trả dưới dạng chuỗi phân tách bằng `|`. Khi tất cả mục chỉ số đều là mã lỗi, API bỏ trường và giao diện ẩn danh sách Chỉ số.

Hồi quy cần kiểm tra cả ô có dữ liệu trộn, ô chỉ có mã lỗi, mục hợp lệ chứa mã lỗi như một phần văn bản và dữ liệu đã lưu trước khi sửa. Hợp đồng trường, bộ lọc và lược đồ cơ sở dữ liệu giữ nguyên.
