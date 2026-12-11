# Spec Update — CR-047 Tab Cụm tin: tách từng cụm và từng tin thành card theo ảnh mẫu

- Ngày 2026-12-11
- Spec version 11.0.0 → 11.1.0 (MINOR — MODIFY hành vi giao diện R-48 + ADDITIVE tham số `position` cho `GET /api/news/deals`; không bỏ requirement nào, hợp đồng cũ tương thích ngược vì `position` tùy chọn)
- Trigger `feature-update`
- Phân loại **MODIFY + ADDITIVE**
- Phiên bản trước là 11.0.0 của CR-044, tương ứng scope 55.

## Yêu cầu (user chốt 2026-12-11, kèm ảnh mẫu tab Cụm tin 2 cột)

- Tab **Cụm tin** (`/news`) bố cục hai cột trên desktop: cột trái "Danh sách cụm tin" kèm tổng số cụm, mỗi cụm một card (mã cụm · ngày, tiêu đề, badge số tin theo nhóm Ảnh (API) / Chat & Sub, badge **Mới** cho cụm mới nhất, card đang chọn nổi bật); cột phải là panel của cụm đang chọn.
- Panel: header mã · ngày · tiêu đề + tổng deal; hai khối tóm tắt **Ảnh (API)** / **Chat & Sub** kèm số deal từng nhóm; **Bài tổng hợp chi tiết giữ lại, đặt ngay dưới hai tóm tắt** (khác ảnh mẫu); bên dưới chia hai nhóm **Mô hình ảnh (API)** / **Mô hình Chat & gói thuê bao**, mỗi tin (deal) là card riêng (tên, nhà cung cấp, badge saving, giá gốc → giá sau giảm, tiết kiệm, điều kiện/hạn dùng, nút **Xem deal**).
- Nút **Xem deal** mở tab **Deal Giảm Giá Chi Tiết** và hiển thị đúng deal vừa bấm. Chọn tab Deal bằng tay trong lúc xem một deal sẽ bỏ vị trí và giữ mã cụm. Sau khi dùng **Xem tất cả deal**, **Xóa lọc** hoặc đổi bộ lọc tay, việc chuyển tab giữ bộ lọc hiện hành.
- Dưới `lg`, danh sách và panel xếp dọc. Badge mức tiết kiệm xuống dòng khi dữ liệu có chuỗi dài liền nhau và trang không cuộn ngang ở 375 px.
- Giữ nguyên: phân trang cụm 5/trang (Mới hơn/Cũ hơn), trạng thái loading / empty / error / beyond, chữ từ Sheet hiển thị dạng text (R-49), nguồn Sheet và đồng bộ.

## Định danh deal: mã cụm + `position` (đã kiểm chứng trong code/DB)

- Deal **không có mã riêng**. Trong đồng bộ, `position` của deal là vị trí dòng trên tab `Deal Giam Gia Chi Tiet` (`apps/api/src/modules/sync/news-sync.ts`, `news-digest-write.ts` ghi `deal.position`).
- DB có ràng buộc **UNIQUE toàn bảng** trên `position`: `news_deals_position_unique` (`packages/db/src/schema/news.ts:109`, đã có test ở `schema.test.ts:109`). Vì vậy lọc theo `position` một mình đã xác định đúng một deal; kết hợp thêm `clusterCode` chỉ là AND kiểm tra chéo.
- `NewsDealDTO`/`NewsDealDetailDTO` đã có `position` trong response (`packages/contracts/src/news.ts:64`) và `GET /api/news/clusters` đã trả `deals` kèm `position` theo cụm (`read-clusters.ts:43`) — panel hiển thị card tin **không cần gọi API mới**, chỉ dùng payload cụm đã tải.
- `GET /api/news/deals` lọc mã cụm, nhóm và vị trí ở CTE `matching_deals` trước khi đếm và phân trang. Ràng buộc `NewsDealsQuerySchema` kiểm tra trần int4 và loại trừ nhóm khi có vị trí.

## Ảnh hưởng

- **Req:** SỬA R-48 (accordion `details/summary` + nút cấp cụm "Xem deal chi tiết" → danh sách card + panel + card tin + nút "Xem deal" cấp từng tin); SỬA R-43 (API bullet của `GET /api/news/deals`); SỬA R-37 (ghi nhận thêm tham số `position`). R-47 (đồng bộ cụm/deal) và R-49 (link an toàn) không đổi — panel dùng lại đúng cơ chế linkify/text hiện tại.
- **API/contract:** `GET /api/news/deals?position=N` — `N` nguyên ≥1 và ≤2147483647 (trần int4, cùng lý do chặn OFFSET vượt bigint ở `NewsClustersQuerySchema`); vượt trần → `400 VALIDATION_ERROR`. Hợp lệ khi đi một mình hoặc cùng `clusterCode`; xung đột với `group` hoặc sai định dạng → 400 qua error handler chung. Không truyền → hành vi cũ nguyên vẹn. Response shape không đổi (đã có `position` và `clusterCode`).
- **DB/Sheet/sync:** không đổi. Không migration (`position` đã có cột + UNIQUE). Nguồn Sheet, guard đồng bộ R-43 giữ nguyên.
- **UI** — `news-clusters.tsx` quản lý bố cục và cụm đang chọn. `news-cluster-card.tsx` hiển thị danh sách, `news-cluster-panel.tsx` hiển thị nội dung và `news-deal-list.tsx` dùng chung card deal. `news-screen.tsx` quản lý vị trí deal và `news-deals.tsx` quản lý bộ lọc mã cụm, nhóm và phân trang.
- **Tài liệu triển khai** — `docs/API_SPEC.md` ghi nhận tham số `position`. `docs/DESIGN.md` mô tả bố cục Cụm tin, cách mở một deal và hành vi giữ bộ lọc khi đổi tab.

## Trạng thái phát hành

- Pha 1 đã triển khai. Reviewer STRICT PASS (API vòng 1, web vòng 3) và Spec Validator PASS vòng 2.
- Toàn bộ 932 kiểm thử trong 66 tệp PASS. Lint, typecheck và build production PASS. Chrome với API giả xác minh bố cục và badge dài ở 375, 768 và 1280 px, cùng luồng mở một deal và bỏ lọc.
- Bàn giao spec 11.1.0, scope 57 tại spec/test-scope/current.json.
