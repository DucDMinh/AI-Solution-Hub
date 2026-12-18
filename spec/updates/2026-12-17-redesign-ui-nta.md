# Spec Update — CR-068 (2026-12-17 redesign-ui-nta)

**Trạng thái:** ĐÃ CHỐT 2026-12-17 (user duyệt, Q1–Q7 đúng theo phương án đề xuất; chốt thêm D1 về mở trực tiếp `/solutions/[id]`). Đã phát hành: spec 23.0.0, scope 77 (`implementationStatus: planned`, chưa có code).

**spec_version:** 22.0.0 → 23.0.0 (MAJOR, đã chốt Q3) · **scopeVersion:** 77 (số kế tiếp sau 76 trên origin/staging; scope 76 đã archive vào `spec/test-scope/archive/test-scope-22.0.0-76.json`)

**Trigger:** feature-update (MODIFY, kèm phần thêm mới)

Nguồn: `spec/changes/2026-12-17-redesign-ui-nta.md`; mẫu `docs/design-preview/2026-12-17-redesign-nta-v2.html` (lịch sử: file đã xoá khỏi repo ở e1f8d17) ở chế độ "Xem bản chỉ dùng dữ liệu thật". Mã Q1–Q7 giữ để tham chiếu; quyết định đã chốt: Q1 Thư viện là `/solutions`; Q2 trích logo, banner, sóng từ bản xem trước; Q3 MAJOR 23.0.0; Q4 tiêu đề thẻ và "Xem chi tiết" mở xem nhanh; Q5 giữ thanh gọn dính; Q6 giữ tag bấm lọc; Q7 xem đầy đủ giữ màn nền.

**Điều chỉnh sau khi phát hành:** user chốt thêm các điểm thị giác và hành vi trong chat ngày 2026-12-18 (thanh lọc một hàng, bỏ pill tổng, thẻ tag, bảng xem đầy đủ 860px, thanh gọn không nền, nền mờ đóng cả xem nhanh) và xoá các file html khỏi repo. Xem `spec/updates/2026-12-18-redesign-ui-nta-adjustments.md` (spec 23.2.0, scope 85). Các mục bị đảo được ghi trực tiếp trong bảng SỬA bên dưới.

## THÊM

### R-53 — Ngôn ngữ thị giác NTA và khung ứng dụng
- Token màu theo khối `:root` của bản xem trước (nền lavender nhạt, sidebar navy, màu chính tím xanh); font Be Vietnam Pro; chỉ giao diện sáng.
- Sidebar: logo NTA chữ trắng không khẩu hiệu, dòng "AI Solutions Hub" (bỏ "Không gian nội bộ"), thêm mục **Home**, giữ số đếm và nút đóng/mở (R-46, CR-030).
- Logo, banner và hình sóng sidebar trích từ bản xem trước (đã chốt Q2).
- Topbar: ô tìm kiếm (phím `/` và Ctrl+K), trạng thái đồng bộ bên phải, không còn tiêu đề màn. Ở Home và Thư viện, gõ là lọc tại chỗ như trước; ở màn khác, Enter mở Thư viện với `?search=`.
- Không thêm lượt xem, đánh giá sao, "Đề xuất", phiên bản, phần trăm tăng trưởng, nhà cung cấp, website, "Sử dụng ngay", "Cần hỗ trợ?", "Tìm hiểu thêm", chuông, trợ giúp, avatar, thẻ quảng cáo (giữ CR-004, CR-006). Khối không có dữ liệu thì ẩn.
- Không đổi API, DB, contract. Bản in A4 của Hồ sơ giải pháp (CR-031) không đổi.

### R-54 — Home và Thư viện là hai màn
- `/` là **Home**: banner (một nút "Khám phá thư viện"), bốn số liệu, chip Lĩnh vực, bộ lọc, tab, danh sách, phân trang.
- `/solutions` là **Thư viện giải pháp** (đã chốt Q1): breadcrumb, tiêu đề, cùng bộ lọc và danh sách, không có banner và số liệu. Bỏ redirect `/solutions` → `/`.
- Bốn số liệu: Giải pháp AI (mọi bài `is_archived=FALSE`, gồm đã đọc, không đổi theo bộ lọc), Danh sách rút gọn, Đã thích, Đã đọc (cùng số với sidebar). Bấm một số liệu mở danh sách tương ứng trong Thư viện.
- Danh sách rút gọn, Đã thích, Đã đọc chỉ mở trong Thư viện (`/solutions?shortlisted=1|liked=1|read=1`).
- Link cũ `/?shortlisted=…`, `/?liked=…`, `/?read=…` (giá trị `1` hoặc `true`, kể cả kết hợp nhiều cờ) chuyển sang `/solutions` và giữ toàn bộ query.
- Tab Mới / Lưu trữ (CR-050), tự mở Lưu trữ (CR-066) và phân tab theo Sheet (CR-067) áp dụng ở cả Home và Thư viện không có cờ. Hai màn dùng chung bộ lọc đã nhớ, số bài/trang và kiểu hiển thị.
- Liên kết ở màn Phân tích mở Thư viện.

### R-55 — Xem nhanh và xem đầy đủ
- **Xem nhanh:** bảng bên phải; từ 1280px nằm cạnh danh sách, dưới mức đó phủ lên. Ảnh sát mép trên và hai bên, nút đóng nền tròn tối trên ảnh; Esc đóng. Home từ 1280px mở sẵn bài đầu danh sách; Thư viện chỉ mở khi người dùng chọn. Dạng danh sách dùng kiểu bảng của mẫu 3. Dữ liệu lấy từ `SolutionDTO` của trang đang xem, không thêm request.
- Tiêu đề thẻ và "Xem chi tiết" mở xem nhanh (đã chốt Q4); vẫn là liên kết thật tới `/solutions/[id]` (Ctrl/giữa chuột mở trang đầy đủ).
- **Xem đầy đủ:** bảng rộng bên phải, mép trên cách mép cửa sổ 14px (dưới 700px sát mép), URL `/solutions/[id]`, mở được trực tiếp và tải lại (R-24). Khi mở từ trong app, nền phía sau giữ màn đang mở (đã chốt Q7) và nút X, Esc, nền mờ hoặc Back đóng bảng về màn đó. Có đánh giá chưa lưu thì hỏi trước khi đóng bằng X, Esc, nền mờ.
- **Bốn tab:** Tổng quan (`summary`, `reason`, `impact`, `metrics`, thư viện ảnh và lightbox), Tính năng (`operationDetails`, `hardware`, `software`), Nguồn & video (`sources`, `videoUrl`), Đánh giá (khả thi, ghi chú, Lưu; đổi tab không mất nội dung đang nhập). Khối phụ: Nguồn, Công nghệ, Quy mô, Cập nhật, Danh mục. Giữ sửa thẻ, Đã đọc cạnh tim, bài trước/sau, nhãn "Thiếu khỏi Sheet".
- **Mở trực tiếp hoặc tải lại (đã chốt D1):** khi `/solutions/[id]` không được mở từ một màn trong app, nền là Thư viện `/solutions${query}` (`query` là ngữ cảnh đang có trên URL), bảng xem đầy đủ nằm trên. Nút X, Esc, nền mờ đóng bảng và chuyển tường minh sang `/solutions${query}` (không dùng lịch sử trình duyệt), kể cả sau khi dùng bài trước/sau. Back của trình duyệt trong trường hợp này rời app.

## SỬA

| Requirement | Đổi |
|---|---|
| R-20 | "Trang chủ" tách thành Home và Thư viện (R-54). Thẻ: ảnh bìa, nhãn Mới/Lưu trữ theo `status` của bài, tim trên ảnh, Lĩnh vực, Khả thi, địa điểm, ngày cập nhật, Danh sách rút gọn và Đã đọc ở chân thẻ; bỏ badge Công nghệ, tối đa 3 chỉ số và dòng phần cứng khỏi thẻ (chuyển sang xem nhanh) (đã chốt Q6 cho phần tag). |
| CR-022 (R-20) | Giữ thẻ thiết bị và thẻ tùy chỉnh bấm được để lọc trên thẻ, dù bản xem trước chế độ dữ liệu thật không vẽ (đã chốt Q6). |
| CR-032 (R-20) | Đảo: Home có lại bốn số liệu (số liệu khác bốn thẻ cũ). Pill tổng giữ đến 23.1.1; từ 23.2.0 pill bị bỏ, số tổng chỉ còn trong vùng aria-live ẩn (xem `spec/updates/2026-12-18-redesign-ui-nta-adjustments.md`). |
| CR-037, CR-045, CR-061 tiêu đề (R-20) | Đích của tiêu đề và "Chi tiết" khi bấm thường là xem nhanh; thân thẻ vẫn không bấm được (đã chốt Q4). |
| CR-061 thanh dính (R-24) | Khi ở đầu bảng: tim và Đã đọc cạnh tiêu đề, Danh sách rút gọn ở cụm nút bên phải. Khi cuộn qua tiêu đề: thanh gọn dính ở đỉnh bảng với đủ Thích, Danh sách rút gọn, Đã đọc (đã chốt Q5). |
| R-21 | Lĩnh vực chọn bằng chip (vẫn chọn nhiều, "Tất cả" bỏ chọn, giữ số đếm CR-055); các bộ lọc còn lại nằm sau nút phễu. Logic AND/OR không đổi. |
| CR-054 (R-22) | "Trang chủ" gồm Home và Thư viện không cờ, chung một bộ nhớ lọc. Nút "Đã chọn" ở Home mở `/solutions?shortlisted=1`; tắt ở đó về `/solutions`, nhãn "Về Thư viện". |
| R-51 (ẩn bài đã đọc) | "Trang chủ" trong quy tắc ẩn gồm Home và Thư viện không cờ. |
| CR-050 (R-20, link Phân tích) | Liên kết `/?status=new\|archive` ở màn Phân tích thành `/solutions?status=…`, vẫn mở đúng tab. |
| R-24, R-25 | Trang Chi tiết trình bày dạng bảng xem đầy đủ (R-55). "Về Thư viện" thành đóng bảng. |
| R-46 | Topbar không còn tiêu đề màn; quy tắc đóng/mở giữ nguyên. |
| R-50, R-51 | Đường dẫn `/?liked=1`, `/?read=1` thành `/solutions?liked=1`, `/solutions?read=1`. |
| §13 (dòng shortlist, PENDING-UI-01) | Đóng PENDING-UI-01: visual reference là bản xem trước v2 do user duyệt 2026-12-17. |

## Giữ nguyên
R-14, R-23, R-32..R-34 (gồm bản in A4 theo CR-031), R-52, CR-004, CR-006, CR-029/CR-042 (số bài/trang), CR-051, CR-057, CR-058 (màu thẻ), CR-066, CR-067.

## Ảnh hưởng
- Breaking về URL: ba danh sách đổi đường dẫn (có redirect); `/solutions` không còn về `/`. Đây là lý do của MAJOR.
- Module: chỉ `apps/web`; `skills/react-nodejs/design-tokens.md`, `.context/design-spec.md`, `docs/DESIGN.md`.
- API, DB, migration: không đổi.
- Tài nguyên logo, banner, sóng lấy từ bản xem trước (base64, độ phân giải thấp theo ghi chú của change): user đã chấp nhận.

## Điểm chưa chốt
- **Số "Giải pháp AI" và danh sách đích (chờ user xác nhận):** số đếm gồm cả bài đã đọc, còn `/solutions` không cờ ẩn bài đã đọc (R-51) và chia tab Mới/Lưu trữ, nên số trên Home có thể lớn hơn số bài thấy được sau khi bấm. Task đang lấy đích là `/solutions`; không chặn.
- **Xem nhanh khi bài đang mở rời danh sách (đã chốt 2026-12-17, user duyệt):** đóng bảng, không tự mở bài khác; lưu lỗi thì thẻ hiện lại nhưng bảng vẫn đóng. Đã ghi vào R-55 (23.1.0). Làm rõ ở 23.1.1 (user duyệt 2026-12-17): tải nền làm mất bài cũng đóng bảng; người dùng tự đổi trang hoặc bộ lọc thì Home mở bài đầu.
- **Mốc hai cột của tab Cụm tin (đã chốt 2026-12-17, user duyệt):** 1101px theo bản xem trước, thay cho `lg` của CR-047 (23.1.0).

## Kế hoạch
`tasks/feature-redesign-ui-nta/` (6 phase, 8 task).
