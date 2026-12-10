# CR-038 · Tách bước và căn văn bản trên trang Chi tiết giải pháp

**Phiên bản** 9.1.0 → 9.2.0 (MINOR). **Trạng thái** Đã triển khai, phạm vi kiểm thử 46.

## Thay đổi R-25

Mục **Giải pháp** hiển thị từng bước nhận diện được trên một dòng riêng và giữ nguyên nhãn, số bước. Các dấu `Bước 1:`, `1)` và `1.` có thể bắt đầu một dòng nguồn hoặc nằm trong một chuỗi bước rõ ràng cùng dòng. Khi nội dung bước xuống hàng, dòng sau thẳng với đầu nội dung của bước. Giữa các bước có khoảng cách đều. Văn bản thường, ngắt dòng gốc và chuỗi số không phải dấu bước rõ ràng được giữ nguyên khi hiển thị. Dữ liệu `operationDetails` từ Sheet tiếp tục tuân theo R-15.

Trên toàn trang **Chi tiết giải pháp**, văn bản căn đầu dòng và giữ lề của khối khi xuống hàng. Áp dụng cho tiêu đề dài, tóm tắt và thông tin đầu trang, các mục nội dung, nhãn và ghi chú đánh giá. Giãn dòng và khoảng cách nhất quán giữa nội dung cùng vai trò, có phân cấp cho tiêu đề và giữ cách trình bày riêng của biểu mẫu, số liệu. Văn bản của từng mục danh sách canh theo đầu nội dung khi xuống hàng.

## Phạm vi kiểm tra

- Kiểm tra bước đã xuống dòng, chuỗi bước cùng dòng, nhãn `Bước 1:`, `1)` và `1.`, số nhảy từ 1 tới 3, văn bản tiếp nối cùng bước và nội dung tiếng Việt có dấu.
- Kiểm tra văn xuôi nhiều dòng, số phiên bản và số thập phân trong câu không bị tách thành bước. Kiểm tra giữ nguyên nội dung gốc, dấu câu và thứ tự.
- Với dữ liệu đủ dài, kiểm tra lề, xuống hàng, giãn dòng và chiều rộng tại 375, 768 và 1280 px. Bao phủ tiêu đề/tóm tắt, thông tin đầu trang, nội dung, chỉ số và đánh giá.
- Kiểm tra lại mở ảnh, liên kết nguồn, lưu đánh giá và điều hướng Bài trước/Bài tiếp trên trang Chi tiết.
