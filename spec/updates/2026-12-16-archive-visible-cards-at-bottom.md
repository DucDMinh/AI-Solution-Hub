# Spec Update — CR-065

- Spec version 21.1.0 → 21.2.0 (MINOR). Feature update, sửa R-20.
- Khi người dùng cuộn xuống tới đáy trang danh sách ở tab Mới, ghi nhận các thẻ đang hiện trọn trong vùng nhìn thấy, kể cả cả hai thẻ ở hàng cuối. Giữ nguyên điều kiện đi hết qua mép trên với những thẻ đã lướt qua. Thẻ chỉ hiện một phần ở đáy không được ghi nhận theo ngoại lệ. Áp dụng cho Grid và List, không dùng bộ đếm thời gian, giữ vị trí thẻ khi cuộn.
- Tác động trực tiếp vào nhận biết thẻ ở Library. Tái sử dụng API đánh dấu, lưu trạng thái dùng chung và cập nhật danh sách theo CR-064.
