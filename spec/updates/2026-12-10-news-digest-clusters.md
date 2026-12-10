# Spec Update — CR-035 Tin tức: cụm tin, deal và link ngoài an toàn

- Ngày 2026-12-10 (user duyệt cùng ngày)
- Spec version 7.6.0 → 8.0.0 (MAJOR). Cơ sở: `docs/SPEC_VERSIONING.md` xếp MAJOR cho đổi ngữ nghĩa requirement đang có. R-43 đổi quy tắc lỗi từ tất cả-hoặc-không giữa hai nhóm sang từng phần, và tab mặc định đổi sang Cụm tin. Cùng quy ước với CR-013 (4.0.0) và CR-024 (5.0.0).
- Trigger `feature-update`
- Phân loại MODIFY + ADDITIVE
- Chi tiết CR: `spec/changes/2026-12-10-news-digest-clusters.md`

## Yêu cầu

- SỬA R-43: trang `/news` có ba tab theo thứ tự Cụm tin (mặc định), Model Ảnh, Chat & Sub. Nguồn thêm hai tab `Cum Tin Tong Hop` và `Deal Giam Gia Chi Tiet`. Cột `Nguồn` bấm được. Mỗi phần thay thế toàn bộ dữ liệu của mình trong một transaction. Tin tức có hai phần độc lập (cụm tin + deal, bảng giá); lỗi phần nào thì phần đó `failed`, phần kia vẫn cập nhật. Kết quả Tin tức là `failed` nếu bất kỳ phần nào lỗi.
- THÊM R-47 — Đồng bộ cụm tin và deal: cụm và deal đọc theo dòng tab; deal nối theo `Ma Cum Tin` không phân biệt hoa thường, dấu, khoảng trắng; deal có mã cụm không tồn tại bị bỏ và báo, không tính vào ngưỡng 30%; trùng mã cụm giữ dòng đầu và dòng sau tính là lỗi. Ngưỡng 30% theo từng tab, mẫu số là dòng dữ liệu (không trống, không `Tổng cộng`, không tính deal mồ côi). Lỗi báo tối đa 20 dòng mỗi phần kèm tên nhóm; thông báo lưu tối đa 1.000 ký tự. Tab chỉ còn header vẫn là `failed`, giữ dữ liệu cũ.
- THÊM R-48 — Giao diện Cụm tin: cụm mới nhất ở đầu, phân trang; hiển thị đủ trường cụm và deal; lọc Tất cả / Ảnh (API) / Chat & Sub. Số deal đã nhập là số deal thực nhập vào cụm. Cùng ngày thì cụm ở dòng dưới là mới hơn; deal theo thứ tự dòng. Trạng thái rỗng chỉ khi chưa từng đồng bộ được dữ liệu cụm (hoặc chưa cấu hình).
- THÊM R-49 — Link ngoài an toàn: áp dụng cho `Link Deal`, `Nguon` (lấy từ `HYPERLINK`, link của ô, rich-text hoặc URL viết thẳng) và URL viết thẳng trong bài tổng hợp; chỉ `http`/`https` thành link, mở tab mới với `rel="noopener noreferrer"`; nội dung Sheet hiển thị dạng chữ.
- SỬA R-08: nguồn Tin tức gồm bốn tab; vẫn chỉ đọc.
- SỬA R-37 (§10): thêm `GET /api/news/clusters`. R-43 API: `GET /api/news` thêm `sourceUrl`; `GET /api/news/clusters?page&pageSize` công khai, mặc định 5, tối đa 100, mới nhất trước.
- SỬA §13 mục 15: "tất cả-hoặc-không trong từng phần (xem mục CR-035)". Ngoài phạm vi: sắp xếp, tìm kiếm, lọc ở hai tab bảng giá; ghi ngược Sheet; thông báo Telegram/Email. Lọc theo nhóm ở tab Cụm tin thuộc phạm vi.
- THÊM §13 mục 28: CR-035 (2026-12-10, user duyệt).

## Ảnh hưởng

- Module: đồng bộ Google Sheets (Tin tức), API `/api/news`, màn `/news`, Header và thông báo kết quả đồng bộ.
- Không ảnh hưởng: Solutions đồng bộ (cô lập với Tin tức), guard 30% của Solutions (R-14), khóa đồng bộ (R-10), thông báo Telegram/Email (R-36).
- Thay đổi DB (additive, migration có version, không thuộc HIGH_RISK_MIGRATION): thêm bảng cụm tin, bảng deal (nối theo mã cụm) và cột `source_url` (nullable) cho dữ liệu bảng giá. Không đổi hay xoá cột hiện có.

## Kiểm thử (TC-01..TC-15, scope 39)

| ID | Ngữ cảnh | Kỳ vọng |
|---|---|---|
| TC-01 | Đồng bộ sheet hợp lệ | Đủ cụm và deal, đúng số deal theo cụm; không có dòng `Tổng cộng`/trống |
| TC-02 | Mở `/news` | Tab Cụm tin được chọn; cụm mới nhất ở đầu, mở sẵn |
| TC-03 | Bài tổng hợp nhiều dòng có URL | Giữ xuống dòng; URL bấm được, mở tab mới |
| TC-04 | Link deal là HYPERLINK hiển thị dạng chữ thường trên Sheet | Web vẫn có link đúng URL |
| TC-05 | `Nguon` ở hai tab giá | Nhãn bấm được; bảng giá còn lại không đổi |
| TC-06 | Lọc `Ảnh (API)`, `Chat & Sub`, `Tất cả` | Chỉ hiện deal đúng nhóm |
| TC-07 | Nhiều hơn 5 cụm | Xem được cụm cũ ở trang sau |
| TC-08 | Link `javascript:` hoặc chữ chứa HTML | Hiện dạng chữ, không thành link, không chạy mã |
| TC-09 | Header tab deal sai | Phần cụm tin giữ dữ liệu cũ; bảng giá cập nhật; Header báo Tin tức lỗi |
| TC-10 | Header tab giá sai | Bảng giá giữ dữ liệu cũ; cụm tin cập nhật |
| TC-11 | Deal có mã cụm không tồn tại | Không hiển thị; kết quả đồng bộ nêu dòng đó |
| TC-12 | Lỗi Tin tức | Solutions đồng bộ bình thường, không archive/rollback |
| TC-13 | Không cấu hình `GOOGLE_NEWS_SHEET_ID` | Bỏ qua Tin tức như trước |
| TC-14 | Chưa từng đồng bộ được dữ liệu cụm (hoặc chưa cấu hình) | Tab Cụm tin hiện trạng thái rỗng; hai tab giá bình thường. Sheet chỉ còn header sau khi đã có dữ liệu thì phần cụm tin `failed`, giữ dữ liệu cũ |
| TC-15 | 375 / 768 / 1280 px | Không tràn ngang |
