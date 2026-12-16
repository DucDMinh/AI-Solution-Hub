# Spec Update — CR-066

**Spec version** 21.2.0 → 21.3.0 (MINOR)

R-20 áp dụng tự chuyển từ Mới sang Lưu trữ trên Trang chủ nếu tổng Mới bằng 0 và Lưu trữ có kết quả. Hai truy vấn phải hoàn tất thành công với cùng bộ lọc. Khi cả hai tab rỗng, giữ trạng thái rỗng hiện có. Chuyển về trang 1, giữ điều kiện lọc và thiết lập hiển thị. Nếu người dùng chủ động quay lại Mới sau khi tự chuyển, tôn trọng lựa chọn đó với cùng bộ lọc trong lượt truy cập hiện tại.

Phạm vi triển khai gồm web Library và kiểm thử điều hướng. Không cần migration.
