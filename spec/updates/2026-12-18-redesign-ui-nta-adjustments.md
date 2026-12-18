# Spec Update — CR-068 điều chỉnh (2026-12-18 redesign-ui-nta)

**spec_version:** 23.1.1 → 23.2.0 (MINOR) · **scopeVersion:** 85 (số kế tiếp sau 84; origin/staging đang ở 84 nên không trùng)

**Trigger:** feature-update (điều chỉnh do user chốt trực tiếp trong chat 2026-12-18; không đổi API/DB/contract/URL)

**Nguồn duyệt:** user chat ngày 2026-12-18. Đây là sự đồng ý của user cho việc đổi intent ở các mục dưới. Không có điều nào được suy ra từ code.

Liên quan: `spec/updates/2026-12-17-redesign-ui-nta.md` (đã ghi chú liên kết sang file này), `spec/changes/2026-12-17-redesign-ui-nta.md`, báo cáo `.context/review-reports/feature-redesign-ui-nta-phase-5-spec-validation.md` (MED-1 đến MED-4, LOW-3).

## SỬA

| Requirement | Đổi |
|---|---|
| **R-21 (CR-068, 23.2.0)** | Thanh lọc Thư viện nằm MỘT hàng: Sắp xếp ở đầu, chip Lĩnh vực, nút phễu, rồi nút chọn dạng lưới/danh sách đứng cuối. **Bỏ chip nhìn thấy "N giải pháp".** Số tổng chỉ còn trong vùng aria-live ẩn `data-testid=library-total`. |
| **CR-032 (R-20), CR-053 (R-21)** | Đảo phần HIỂN THỊ: pill tổng trên thanh lọc không còn. Phần tính số tổng (`pagination.total` theo bộ lọc, theo cả hai tab) giữ nguyên. |
| **R-20 (CR-068, 23.2.0)** | Thẻ tag trên thẻ giải pháp và trong xem nhanh: hover chỉ đổi nền pill, không vẽ khung thừa; các thẻ tag sát nhau hơn. Vùng bấm tối thiểu 44 px là lớp trong suốt phủ quanh pill, không làm pill to ra. Thẻ tag vẫn bấm được để lọc (CR-022). |
| **R-24 (CR-061 thanh dính, Q5)** | Thanh gọn dính ở đỉnh bảng xem đầy đủ chỉ còn BA nút nổi (Thích, Danh sách rút gọn, Đã đọc), không có nền và không có dải trắng. |
| **R-55 (xem đầy đủ)** | Bảng xem đầy đủ: neo mép phải, **rộng 860px tối đa 100%** (trước đó 775px), `top` 14px (dưới 700px `top` 0 và phủ kín), bo góc trên trái, nền `surface-soft`. |
| **R-55 (đóng bảng, nền mờ, xem nhanh)** | **X và Esc** chỉ đóng bảng xem đầy đủ; xem nhanh phía sau giữ nguyên. **Bấm nền mờ ngoài bảng xem đầy đủ** đóng cả bảng và xem nhanh phía sau, về đúng màn. Đây là thay đổi có chủ đích, thay quy tắc cũ "đóng bảng đầy đủ thì xem nhanh vẫn như trước" chỉ cho trường hợp bấm nền mờ. Có đánh giá chưa lưu và người dùng chọn không bỏ thì không đóng gì, kể cả xem nhanh. |
| **R-55 (điểm vào, xem nhanh)** | Không đổi: Esc đóng xem nhanh khi không có bảng xem đầy đủ mở. |

## Lịch sử file html (ghi chú, không đổi quyết định)

Các file html bản xem trước và sơ đồ đã bị user cho xoá khỏi repo (commit `e1f8d17`, `*.html` bị bỏ qua trong git). Các tham chiếu tới `docs/design-preview/*.html` trong `SPECIFICATIONS.md`, `spec/updates/2026-12-17-redesign-ui-nta.md` và `spec/changes/2026-12-17-redesign-ui-nta.md` chỉ còn là lịch sử, đã ghi chú tại chỗ. Spec hiện hành không còn tham chiếu `docs/diagrams/*.html`. Change doc và test-scope cũ trong `archive/` giữ nguyên làm lịch sử. Giá trị hiện hành nằm ở `skills/react-nodejs/design-tokens.md` và screen spec trong `.context/design-spec.md`. Nội dung quyết định (token, font, bố cục, mẫu in A4 CR-031) không bị xoá.

## Giữ nguyên

R-22, R-54 (URL Home và Thư viện), R-53 (token và khung), R-20 (CR-050 tab Mới/Lưu trữ, CR-066, CR-067), R-24 (URL, bốn tab, lightbox), R-25 (bài trước/sau), R-33 và CR-031 (bản in A4), CR-057, CR-051, CR-061 (ba nút Thích/Danh sách rút gọn/Đã đọc). API, DB, migration, contract không đổi.

## Ảnh hưởng

- Module: chỉ `apps/web` (`library-toolbar.tsx`, `library-filters.tsx`, `solution-card.tsx`, `detail/full-view-panel.tsx`, `detail/detail-action-bar.tsx`, `library/use-quick-view.ts`).
- Test liên quan: `library-tabs.test.tsx` (testid `library-total` nằm trong vùng sr-only, vẫn xanh); cần thêm kiểm tra trực quan cho thanh một hàng, nền mờ và độ rộng 860px ở Phase 6.
- Breaking về URL: không có điều chỉnh mới (MAJOR cũ ở 23.0.0 giữ nguyên).

## Điểm chưa chốt

- Không có điểm mở mới. Các điểm đã chốt 2026-12-17 (Q1–Q7, D1, mốc 1101px, xem nhanh khi bài rời danh sách) giữ nguyên.
- Số test (1519 pass, 29 skip, 1 đỏ sẵn) là số liệu session chính báo cáo; spec-publisher không chạy lại test. typecheck, lint, build chưa được xác nhận lại cho hai commit 9275d6d và 76382f9, cần kiểm ở Phase 6.

## Kế hoạch

`tasks/feature-redesign-ui-nta/` phase 6 (nghiệm thu trình duyệt). Scope 85 phát hành với `phase: "phase-6"`, `implementationStatus: "partial"`.

## Nguồn yêu cầu (user, chat 2026-12-18)

- Chip "N giải pháp": user tự yêu cầu bỏ: "phần filter này sửa lại cho đúng mẫu: bỏ cái "---Giải pháp đi" cho tất cả thành 1 hàng, phần chọn cách hiển thị theo bảng hay theo dòng cho xuống cuối" (kèm ảnh thanh lọc). User xác nhận lại đây là quyết định chính thức (2026-12-18, qua session điều phối).
- Tag: "bỏ phần viền thừa bên ngoài khi hover vào đi, cho các thẻ sát nhau lại 1 chút".
- Bảng xem đầy đủ: "sai mẫu rồi, sao lại để ở giữa" (neo mép phải), sau đó "dài ngang thêm 1 chút nữa" (860px).
- Thanh nút gọn: "bỏ cái thanh trắng thừa kia đi, để 3 nút thôi".
- Nền mờ: "từ "xem đầy đủ" mà bấm ra ngoài thì tắt "xem chi tiết" đi".
- File html: "xóa hết các file html đi, không push lên git nữa".
- Lề nội dung: "phần nội dung cho sát vào viền 1 tý, bên trái bằng ô tìm kiếm, bên phải bằng "24 mới"" (`<main>` còn `lg:px-5`).
