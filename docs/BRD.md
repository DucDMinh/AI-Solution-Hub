# BUSINESS REQUIREMENTS DOCUMENT (BRD)

# AI Solutions Hub

  -----------------------------------------------------------------------
  Thuộc tính                          Giá trị
  ----------------------------------- -----------------------------------
  Tên dự án                           AI Solutions Hub

  Phiên bản tài liệu                  1.1

  Ngày lập                            07/12/2026

  Trạng thái                          Baseline yêu cầu nghiệp vụ đã được
                                      xác nhận (cập nhật đồng bộ SPEC)

  Tài liệu đầu vào                    `SPECIFICATIONS.md`, `BRD.md` và
                                      các quyết định làm rõ của Product
                                      Owner

  Product Owner                       Người yêu cầu dự án

  Nền tảng triển khai dự kiến         Vercel (Next.js Web App), Supabase
                                      (PostgreSQL & Storage), Worker /
                                      Background Service riêng (Cron,
                                      Sync, PDF Render, Backup/Restore)
  -----------------------------------------------------------------------

> **Mục đích tài liệu:** Mô tả yêu cầu nghiệp vụ, phạm vi, quy tắc, chức
> năng, tiêu chí nghiệm thu, yêu cầu phi chức năng và lộ trình triển khai
> AI Solutions Hub. Tài liệu này là cơ sở để thiết kế UX/UI, kiến trúc
> kỹ thuật, database, API, lập trình và kiểm thử.
>
> **Nguyên tắc diễn giải:** Các yêu cầu được xác nhận trực tiếp được xem
> là baseline. Các chi tiết kỹ thuật cần thiết để hiện thực hóa nhưng
> chưa có quyết định cụ thể được ghi rõ là đề xuất/giả định triển khai,
> không tự biến thành KPI hoặc cam kết SLA.

------------------------------------------------------------------------

# 1. TỔNG QUAN DỰ ÁN (PROJECT OVERVIEW)

## 1.1. Bối cảnh nghiệp vụ

AI Solutions Hub là hệ thống web nội bộ nhằm tập hợp và quản lý các giải
pháp AI đã được triển khai thực tế trong ba nhóm lĩnh vực trọng tâm:

-   Du lịch và lưu trú (Tourism & Hospitality).
-   F&B và nhà hàng (Food & Beverage).
-   Bảo tàng, di tích và đền chùa (Museums / Heritage / Temples).

Giải pháp có thể bao gồm phần cứng, phần mềm hoặc kết hợp cả hai. Hệ
thống tiếp nhận dữ liệu giải pháp từ Google Sheet, đồng bộ về cơ sở dữ
liệu riêng (và đồng bộ hai chiều đối với trường `status`), cung cấp công
cụ tìm kiếm, lọc, xem chi tiết và đánh giá khả năng áp dụng tại Việt
Nam. Những giải pháp được đánh giá khả thi có thể được tập hợp thành
Portfolio phục vụ mục đích tham khảo và làm việc nội bộ công ty.

## 1.2. Vấn đề cần giải quyết (Problem Statement)

Thông tin về các giải pháp AI thực tế có thể nằm rải rác ở nhiều nguồn,
có cấu trúc và mức độ chi tiết khác nhau. Nếu chỉ quản lý trên bảng
tính, việc tìm kiếm theo nhiều tiêu chí, theo dõi đánh giá nội bộ, so
sánh giải pháp và tạo tài liệu tổng hợp sẽ thiếu thuận tiện.

Hệ thống cần giải quyết các vấn đề nghiệp vụ sau:

1.  Tập trung dữ liệu giải pháp AI vào một nơi có cấu trúc thống nhất.
2.  Tự động cập nhật dữ liệu từ Google Sheet để giảm thao tác nhập liệu
    lặp lại, đồng thời đồng bộ hai chiều trạng thái `status` an toàn.
3.  Tìm kiếm và lọc giải pháp theo lĩnh vực, công nghệ, tag, trạng thái,
    khả năng áp dụng, shortlist và quy mô đầu tư.
4.  Xem đầy đủ thông tin triển khai thực tế, hình ảnh, video và nguồn
    tham khảo qua đường dẫn định danh riêng.
5.  Ghi nhận đánh giá khả thi và ghi chú nội bộ mà không bị mất khi đồng
    bộ dữ liệu nguồn.
6.  So sánh các giải pháp và xuất các giải pháp khả thi thành tài liệu
    Portfolio.
7.  Duy trì khả năng mở rộng danh mục tag, thông báo và các tiện ích
    quản trị trong các giai đoạn sau.

## 1.3. Mục tiêu nghiệp vụ (Business Objectives)

-   Xây dựng một kho dữ liệu tập trung về các giải pháp AI đã được triển
    khai thực tế.
-   Hỗ trợ đánh giá khả năng áp dụng các giải pháp vào bối cảnh Việt
    Nam.
-   Giảm công việc cập nhật dữ liệu thủ công thông qua cơ chế đồng bộ tự
    động.
-   Giúp người dùng tra cứu, phân loại và so sánh giải pháp nhanh chóng.
-   Tạo Portfolio thống nhất từ các giải pháp đã được đánh giá khả thi.
-   Bảo toàn các đánh giá và dữ liệu nội bộ khi nội dung Google Sheet
    thay đổi.

## 1.4. Chỉ số thành công (Success Metrics)

Product Owner không yêu cầu KPI định lượng ở thời điểm hiện tại. Không
đặt các mục tiêu như số lượng người dùng, thời gian phản hồi, số lượng
giải pháp hoặc tỷ lệ uptime làm điều kiện nghiệm thu nếu chưa được xác
nhận riêng.

Thành công của sản phẩm được đánh giá định tính thông qua việc:

-   Dữ liệu từ Google Sheet và `status` hai chiều được đồng bộ đúng quy
    tắc.
-   Người dùng có thể tra cứu, lọc và xem chi tiết các giải pháp.
-   Đánh giá nội bộ được lưu bền vững.
-   Chỉ giải pháp đủ điều kiện mới được đưa vào Portfolio mới.
-   Các định dạng xuất đáp ứng được nhu cầu sử dụng nội bộ.
-   Các tính năng được triển khai theo đúng phạm vi và thứ tự ưu tiên đã
    thống nhất.

## 1.5. Đối tượng sử dụng và phạm vi sử dụng

-   Sản phẩm phục vụ **nội bộ công ty**.
-   Giai đoạn hiện tại chỉ có **một người dùng duy nhất**.
-   Người dùng duy nhất có toàn quyền sử dụng các chức năng nghiệp vụ.
-   Không có đăng ký tài khoản, tạo nhiều người dùng, phân vai trò hoặc
    phân quyền theo vai trò trong phạm vi hiện tại.
-   Đăng nhập là bắt buộc trước khi sử dụng hệ thống.
-   Có thể xem xét chuyển sang Supabase Auth nếu cần mở rộng mô hình tài
    khoản trong tương lai; không triển khai mô hình đa tài khoản trong
    phiên bản hiện tại.

------------------------------------------------------------------------

# 2. CÁC BÊN LIÊN QUAN (STAKEHOLDERS)

  -----------------------------------------------------------------------
  Bên liên quan           Vai trò                 Trách nhiệm
  ----------------------- ----------------------- -----------------------
  Product Owner / Người   Chủ sở hữu yêu cầu      Xác nhận phạm vi, quy
  yêu cầu                 nghiệp vụ               tắc nghiệp vụ, ưu tiên
                                                  và nghiệm thu

  Người dùng hệ thống     Một người dùng nội bộ   Đăng nhập, tra cứu,
                                                  đánh giá, quản lý tag
                                                  và tạo Portfolio

  Nhà phát triển          Đội ngũ triển khai      Phân tích, thiết kế,
                                                  phát triển, kiểm thử,
                                                  triển khai và bàn giao

  Google Sheet / Task tạo Nguồn dữ liệu bên ngoài Cung cấp danh sách giải
  dữ liệu                                         pháp AI và nhận cập
                                                  nhật `status` từ App

  Supabase / PostgreSQL   Hạ tầng dữ liệu dự kiến Lưu dữ liệu nghiệp vụ,
                                                  hàng đợi Outbox và file
                                                  Portfolio

  Telegram và Email       Kênh thông báo          Nhận thông báo tổng hợp
                                                  lúc 08:15 khi có giải
                                                  pháp AI mới
  -----------------------------------------------------------------------

------------------------------------------------------------------------

# 3. PHẠM VI DỰ ÁN (PROJECT SCOPE)

## 3.1. Trong phạm vi (In Scope)

### Nhóm chức năng cốt lõi

1.  Đăng nhập bắt buộc bằng một tài khoản cố định, đăng xuất và đổi mật
    khẩu.
2.  Kết nối Google Sheets API bằng Service Account (quyền Editor).
3.  Đồng bộ tự động ba lần mỗi ngày (08:15, 14:15, 20:15 UTC+7) và đồng
    bộ thủ công (`Sync Now`).
4.  Đồng bộ `status` hai chiều theo mô hình Transactional Outbox + Last
    Write Wins (LWW) và lưu lịch sử thay đổi `status`.
5.  Bảo toàn dữ liệu đánh giá nội bộ khi đồng bộ.
6.  Xử lý bản ghi không hợp lệ và ghi nhận lỗi.
7.  Lưu trữ, hiển thị danh sách giải pháp AI (List/Grid View).
8.  Tìm kiếm toàn văn và lọc đa chiều (AND giữa các nhóm, OR trong cùng
    nhóm).
9.  Hiển thị trang chi tiết giải pháp (`/solutions/:id`), ảnh, video,
    nguồn tham khảo và điều hướng Bài trước / Bài tiếp.
10. Đánh giá khả thi, ghi chú nội bộ (lưu qua nút Lưu đánh giá) và đánh
    dấu shortlist.
11. So sánh 2--3 giải pháp (Compare Mode) và xuất PDF/Excel.
12. Tạo, cấu hình, lưu và xuất Portfolio từ các giải pháp khả thi dưới
    dạng PDF, HTML độc lập và Markdown.
13. Quản lý tag và danh mục động (Tag Manager).
14. Gửi thông báo tổng hợp qua Telegram và Email lúc 08:15 sáng khi có
    giải pháp mới.
15. Các tiện ích mở rộng ở giai đoạn cuối: lịch sử đánh giá, nhật ký
    đồng bộ chi tiết, kiểm tra URL nguồn, xuất danh sách giải pháp
    Excel, dashboard, backup/restore toàn bộ dữ liệu cùng tệp do hệ
    thống quản lý, và Gemini tìm kiếm trực tiếp (tùy chọn).

### Hạ tầng và công nghệ dự kiến

-   **Vercel:** Next.js Web App (Giao diện và API người dùng).
-   **Supabase:** PostgreSQL (Database) và Supabase Storage (lưu file
    Portfolio và tệp hệ thống quản lý).
-   **Worker / Background Service riêng:** Chạy Cron (`08:15`, `14:15`,
    `20:15` UTC+7), Sync Now, xử lý hàng đợi Outbox, render PDF
    (Playwright hoặc tương đương), Backup và Restore.
-   Phát triển ban đầu trên localhost, triển khai lên hạ tầng mục tiêu ở
    giai đoạn deploy.

## 3.2. Ngoài phạm vi hiện tại (Out of Scope)

-   Đăng ký tài khoản mới.
-   Quản lý nhiều người dùng.
-   Phân quyền theo vai trò (RBAC).
-   Cổng truy cập công khai dành cho khách hàng hoặc đối tác.
-   Quy trình phê duyệt nhiều cấp cho đánh giá khả thi.
-   Quản lý phiên bản Portfolio riêng biệt (V2, V3 cho cùng một
    Portfolio).
-   Tự động xóa giải pháp hoặc nguồn tham khảo chỉ vì URL không truy cập
    được.
-   Gửi thông báo cho mọi thay đổi nhỏ, mọi lần đồng bộ thành công/thất
    bại, bản ghi khôi phục (`restored_rows`), hoặc gửi thông báo ở đợt
    14:15, 20:15 và Sync Now.
-   Gemini tìm kiếm trực tiếp từ giao diện web trong các giai đoạn trước
    giai đoạn cuối.
-   KPI định lượng hoặc SLA chưa được Product Owner xác nhận.

## 3.3. Nguyên tắc ưu tiên phạm vi

-   Hoàn thiện các chức năng đã có trong SPEC trước.
-   Các tính năng bổ sung được đưa vào **giai đoạn cuối**, không làm
    chậm các chức năng cốt lõi.
-   Không mở rộng thành hệ thống đa người dùng trong phiên bản hiện tại.
-   Các mục chưa có thông số định lượng không được tự suy diễn thành cam
    kết nghiệm thu.

------------------------------------------------------------------------

# 4. MÔ HÌNH NGƯỜI DÙNG VÀ XÁC THỰC

## 4.1. Mô hình tài khoản

-   Hệ thống có một tài khoản đăng nhập cố định.
-   Không có màn hình đăng ký.
-   Không có chức năng tạo, sửa, xóa hoặc mời thêm người dùng.
-   Tài khoản duy nhất có toàn quyền sử dụng nghiệp vụ.
-   Đăng nhập là điều kiện bắt buộc để truy cập các trang và chức năng
    của ứng dụng.

## 4.2. Yêu cầu đăng nhập

**FR-AUTH-001 --- Đăng nhập**

Hệ thống phải cung cấp màn hình đăng nhập bằng username và password cố
định.

**Tiêu chí nghiệm thu:** - Người dùng nhập đúng thông tin đăng nhập thì
được tạo phiên đăng nhập hợp lệ. - Thông tin không hợp lệ thì không được
truy cập ứng dụng. - Không có chức năng tự đăng ký tài khoản.

**FR-AUTH-002 --- Bảo vệ API**

Các API cần xác thực phải từ chối yêu cầu chưa đăng nhập. Không xây dựng
phân quyền theo vai trò.

**Tiêu chí nghiệm thu:** - Request chưa xác thực không thể thực hiện
thao tác ghi/sửa/xóa hoặc thao tác nghiệp vụ được bảo vệ. - Người dùng
đã đăng nhập có quyền thực hiện các thao tác nghiệp vụ trong phạm vi hệ
thống.

**FR-AUTH-003 --- Đăng xuất**

Người dùng có thể đăng xuất và phiên hiện tại phải bị vô hiệu hóa.

**FR-AUTH-004 --- Đổi mật khẩu (Phase 1)**

Người dùng có thể thay đổi mật khẩu tài khoản duy nhất ngay từ Phase 1.

**FR-AUTH-005 --- Lưu trữ mật khẩu**

Mật khẩu phải được lưu dưới dạng hash an toàn, không lưu plaintext.

**FR-AUTH-006 --- Không khóa đăng nhập**

Không triển khai cơ chế khóa tài khoản tự động do nhập sai mật khẩu
nhiều lần theo yêu cầu của Product Owner.

## 4.3. Khả năng mở rộng tương lai

Có thể xem xét chuyển sang Supabase Auth khi dự án cần nhiều tài khoản
hoặc phân quyền. Đây không phải yêu cầu triển khai trong phiên bản hiện
tại.

------------------------------------------------------------------------

# 5. NGUỒN DỮ LIỆU VÀ QUY TẮC ĐỒNG BỘ

## 5.1. Nguồn dữ liệu chính và phương thức kết nối

-   Spreadsheet: `AI Solutions Hub - Database`.
-   Tab dữ liệu: `Solutions`.
-   Phạm vi cột: `A:W`, gồm 23 trường chuẩn.
-   **Phương thức kết nối:** Sử dụng **Google Sheets API kết hợp Service
    Account** được cấp quyền **Editor** trên Spreadsheet. Không sử dụng
    link CSV công khai làm phương thức kết nối chính.
-   App/Worker chỉ được phép ghi đè lên cột `E` (`status`), cột `V`
    (`statusUpdatedAt`) và cột `W` (`statusUpdatedBy`); tuyệt đối không
    ghi đè các cột nội dung khác của Sheet.
-   Trên Google Sheet cần cài đặt **Google Apps Script (`onEdit`)** để
    tự động cập nhật cột `V` (`statusUpdatedAt`) và ghi giá trị `sheet`
    vào cột `W` (`statusUpdatedBy`) mỗi khi cột `E` được sửa trực tiếp
    trên Sheet.

## 5.2. Danh sách trường Google Sheet

  ---------------------------------------------------------------------------------------------------------------
  Cột            Tên trường nguồn     Kiểu / định dạng     Bắt buộc       Ý nghĩa
  -------------- -------------------- -------------------- -------------- ---------------------------------------
  A              `id`                 String / slug        Có             Khóa định danh duy nhất, không dấu

  B              `title`              String               Có             Tên giải pháp

  C              `domain`             String / tag động    Có             Lĩnh vực triển khai

  D              `techType`           String               Có             `hybrid` hoặc `software`

  E              `status`             Enum                 Có             `new` hoặc `archive` (đồng bộ 2 chiều)

  F              `addedDate`          `YYYY-MM-DD`         Có             Ngày được thêm vào Sheet

  G              `deployYear`         String               Không          Năm hoặc giai đoạn triển khai

  H              `location`           String               Có             Địa điểm / đơn vị triển khai

  I              `summary`            String               Có             Tóm tắt ngắn

  J              `hardware`           String               Có với         Mô tả phần cứng (được phép rỗng với
                                                           `hybrid`       `software`)

  K              `software`           String               Có             Mô tả phần mềm / AI

  L              `reason`             String               Có             Lý do áp dụng

  M              `impact`             String               Có             Hiệu quả thực tế

  N              `metrics`            String               Không          Chỉ số, phân tách bằng `|`

  O              `sources`            String               Không          Nguồn theo mẫu
                                                                          `Tên nguồn::URL || Tên nguồn 2::URL2`

  P              `operationDetails`   String               Có             Quy trình vận hành từng bước

  Q              `imageUrl`           URL / nhiều URL      Không          Ảnh minh họa, nhiều URL phân tách bằng
                                                                          `|`

  R              `videoUrl`           URL / nhiều URL      Không          Video demo, nhiều URL phân tách bằng
                                                                          `|`

  S              `tags`               String / nhiều tag   Không          Tag công nghệ, phân tách bằng `|`

  T              `scaleTier`          Enum                 Không          `small`, `medium`, `large`

  U              `updatedAt`          `YYYY-MM-DD HH:mm`   Có             Thời điểm Task cập nhật dữ liệu

  V              `statusUpdatedAt`    ISO Timestamp /      Không (tự sinh Thời điểm cập nhật `status` gần nhất
                                      `YYYY-MM-DD HH:mm:ss` bởi App/Script)

  W              `statusUpdatedBy`    Enum (`app`\|`sheet`) Không (tự sinh Nguồn cập nhật `status` gần nhất
                                                           bởi App/Script)
  ---------------------------------------------------------------------------------------------------------------

## 5.3. Lịch đồng bộ tự động

Worker chạy đồng bộ ba lần mỗi ngày, theo giờ Việt Nam (UTC+7):

  Lịch Task tạo/cập nhật Sheet   Lịch Worker đồng bộ
  ------------------------------ ----------------------
  Khoảng 08:00                   08:15
  Khoảng 14:00                   14:15
  Khoảng 20:00                   20:15

-   Múi giờ áp dụng: `Asia/Ho_Chi_Minh`.
-   Thời điểm chạy Worker cách lịch Task khoảng 15 phút.
-   Người dùng có thể chủ động bấm **Cập nhật ngay (Sync Now)**.
-   Không cho phép hai tiến trình đồng bộ chạy đồng thời. Nếu đang có
    một tiến trình, yêu cầu đồng bộ mới phải được từ chối hoặc thông báo
    đang chạy; không khởi chạy tiến trình thứ hai.

## 5.4. Quy tắc UPSERT, đồng bộ hai chiều và bảo toàn dữ liệu

**BR-SYNC-001 --- Khóa định danh**

`id` từ Google Sheet là khóa định danh giải pháp. Đồng bộ sử dụng `id`
để xác định bản ghi cần thêm mới, cập nhật hoặc khôi phục.

**BR-SYNC-002 --- UPSERT không phá hủy**

-   Bản ghi chưa tồn tại: thêm mới (`new_added`).
-   Bản ghi đã tồn tại và đang hoạt động: cập nhật các trường thuộc
    nguồn Google Sheet (`updated_rows`).
-   Không tạo bản ghi trùng nếu `id` giống nhau.

**BR-SYNC-003 --- Bảo vệ trường nội bộ**

Đồng bộ từ Google Sheet tuyệt đối không ghi đè các trường:

-   `feasibility`
-   `internal_note`
-   `is_shortlisted`
-   `custom_tags`

Các trường này thuộc dữ liệu nội bộ của ứng dụng.

**BR-SYNC-004 --- Đồng bộ `status` hai chiều (Transactional Outbox + LWW)**

Cả App và Google Sheet đều được phép cập nhật `status` (`new` |
`archive`).

-   **Sửa trên App:** Lưu `status`, `status_updated_at`,
    `status_updated_by = 'app'`, tăng `status_version` (Optimistic
    Locking) và ghi một sự kiện vào bảng hàng đợi Outbox trong cùng một
    database transaction. Worker đẩy cập nhật lên cột `E`, `V`, `W` của
    Google Sheet ngay lập tức. Nếu Google Sheets API lỗi, thay đổi vẫn
    được giữ trong DB và Worker tự động retry từ Outbox.
-   **Sửa trên Sheet:** App cập nhật ở lần đồng bộ tiếp theo.
-   **Xử lý xung đột (Last Write Wins):** So sánh `statusUpdatedAt`
    (cột `V` trên Sheet) với `status_updated_at` trong DB. Giá trị có
    thời gian mới hơn sẽ thắng. Nếu DB đang có sự kiện Outbox chờ retry
    mà chưa kịp đẩy lên Sheet, Cron kéo dữ liệu không được ghi đè ngược
    lại giá trị mới hơn đang chờ trong DB.
-   **Chống vòng lặp:** Chỉ đẩy Outbox khi thao tác xuất phát từ App
    (`status_updated_by = 'app'`).
-   **Lịch sử thay đổi `status`:** Mọi thay đổi `status` (từ App hoặc
    Sheet) đều phải lưu lại giá trị cũ, giá trị mới, thời gian và nguồn
    thay đổi ngay từ Phase 1.

**BR-SYNC-005 --- Xử lý bản ghi bị xóa khỏi Sheet (`is_archived`)**

-   Nếu một giải pháp đã có trong database nhưng không còn xuất hiện
    trong tập dữ liệu Google Sheet hợp lệ, hệ thống đặt
    `is_archived = TRUE` (lưu trữ kỹ thuật) và ẩn khỏi danh sách chính.
    Không xóa vật lý bản ghi và không xóa đánh giá nội bộ.
-   Khóa thao tác đổi `status` trên App đối với các bản ghi có
    `is_archived = TRUE`. Nếu có sự kiện Outbox đang chờ retry cho bản
    ghi này, Worker chuyển sự kiện sang trạng thái `cancelled` /
    `skipped` khi không tìm thấy `id` trên Sheet.
-   Nếu giải pháp đã bị `is_archived = TRUE` sau đó xuất hiện trở lại
    trong Sheet: đặt `is_archived = FALSE`, khôi phục bản ghi theo dữ
    liệu Sheet mới nhất, đếm vào `restored_rows` (không tính là
    `new_added` và không kích hoạt thông báo). Các trường nội bộ được
    bảo toàn.

**BR-SYNC-006 --- Bản ghi không hợp lệ**

-   Bản ghi thiếu trường bắt buộc (lưu ý `hardware` chỉ bắt buộc với
    `hybrid`, được phép rỗng với `software`) hoặc sai định dạng không
    được đưa vào dữ liệu hoạt động.
-   Các bản ghi hợp lệ khác vẫn được đồng bộ.
-   Bản ghi không hợp lệ phải được ghi nhận để kiểm tra.
-   Một bản ghi lỗi không được làm hỏng toàn bộ lần đồng bộ nếu các bản
    ghi khác vẫn xử lý được.

**BR-SYNC-007 --- Đồng bộ đồng thời**

Chỉ cho phép một tiến trình đồng bộ hoạt động tại một thời điểm, bao gồm
cả cron và thao tác thủ công.

## 5.5. Hiển thị trạng thái đồng bộ

Header ứng dụng hiển thị: - Thời điểm đồng bộ gần nhất theo định dạng
`DD/MM/YYYY HH:mm`. - Số giải pháp mới được thêm ở lần đồng bộ. - Trạng
thái tiến trình: thành công, thất bại hoặc đang chạy.

Bấm vào khu vực thời gian đồng bộ mở lịch sử đồng bộ. Trong các giai
đoạn cốt lõi, lịch sử tối thiểu hiển thị 10 lần chạy gần nhất theo SPEC;
chức năng nhật ký chi tiết mở rộng được xếp ở giai đoạn cuối.

## 5.6. Đồng bộ thủ công

**FR-SYNC-001 --- Sync Now**

Người dùng có thể bấm nút `Cập nhật ngay`.

**Tiêu chí nghiệm thu:** - Gửi yêu cầu đồng bộ tới Worker/backend. - Hiển
thị trạng thái đang chạy. - Ngăn chạy song song với một tiến trình sync
khác. - Khi hoàn tất, cập nhật thời gian đồng bộ, số bản ghi mới và
trạng thái. - Làm mới danh sách giải pháp theo dữ liệu vừa đồng bộ. -
Nếu lỗi, hiển thị trạng thái lỗi và thông tin phù hợp cho người dùng.

------------------------------------------------------------------------

# 6. MÔ HÌNH DỮ LIỆU NGHIỆP VỤ

## 6.1. Nguyên tắc thiết kế

Database sử dụng PostgreSQL (Supabase). Cấu trúc dưới đây là mô hình
nghiệp vụ logic đã chuẩn hóa từ SPEC và các quyết định bổ sung.

## 6.2. Bảng `ai_solutions`

Lưu thông tin giải pháp AI và đánh giá nội bộ.

  -----------------------------------------------------------------------
  Trường                  Kiểu dữ liệu đề xuất    Nguồn / quy tắc
  ----------------------- ----------------------- -----------------------
  `id`                    VARCHAR(120), PK        Google Sheet

  `title`                 VARCHAR(255)            Google Sheet

  `domain`                VARCHAR(64)             Google Sheet

  `tech_type`             VARCHAR(32)             Từ `techType`

  `status`                VARCHAR(16)             Đồng bộ 2 chiều: `new`
                                                  / `archive`

  `status_updated_at`     TIMESTAMP               Thời điểm cập nhật
                                                  `status` gần nhất

  `status_updated_by`     VARCHAR(16)             `app` hoặc `sheet`

  `status_version`        INT, DEFAULT 1          Optimistic Locking cho
                                                  đồng bộ 2 chiều

  `added_date`            DATE                    Google Sheet

  `deploy_year`           VARCHAR(32), nullable   Google Sheet

  `location`              VARCHAR(255)            Google Sheet

  `summary`               TEXT                    Google Sheet

  `hardware`              TEXT, nullable          Google Sheet (rỗng với
                                                  `software`)

  `software`              TEXT                    Google Sheet

  `reason`                TEXT                    Google Sheet

  `impact`                TEXT                    Google Sheet

  `metrics_json`          JSONB                   Parse từ `metrics`

  `sources_json`          JSONB                   Parse từ `sources`

  `operation_details`     TEXT                    Từ `operationDetails`

  `images_json`           JSONB                   Parse từ `imageUrl`

  `videos_json`           JSONB                   Parse từ `videoUrl`

  `tags_json`             JSONB                   Danh sách `slug` tag
                                                  đồng bộ từ Sheet

  `scale_tier`            VARCHAR(16)             `small` / `medium` /
                                                  `large`

  `sheet_updated_at`      TIMESTAMP hoặc VARCHAR  Từ `updatedAt` (cột U)

  `feasibility`           VARCHAR(20)             Nội bộ: `pending` /
                                                  `feasible` /
                                                  `not_feasible`

  `internal_note`         TEXT                    Nội bộ

  `is_shortlisted`        BOOLEAN, DEFAULT FALSE  Nội bộ

  `custom_tags`           JSONB                   Danh sách `slug` tag do
                                                  người dùng tạo

  `evaluated_at`          TIMESTAMP, nullable     Thời điểm cập nhật đánh
                                                  giá

  `synced_at`             TIMESTAMP               Thời điểm đồng bộ gần
                                                  nhất

  `notified_at`           TIMESTAMP, nullable     Thời điểm đã gửi thông
                                                  báo bài mới (08:15)

  `is_archived`           BOOLEAN, DEFAULT FALSE  Lưu trữ kỹ thuật khi
                                                  mất khỏi Sheet
  -----------------------------------------------------------------------

## 6.3. Phân biệt `tags` và `custom_tags`

-   `tags_json` và `custom_tags` trên `ai_solutions` đều lưu trữ dưới
    dạng mảng **`slug`**.
-   `tag_definitions` quản lý `slug` và `display_label` để hiển thị lên
    giao diện.
-   Hai loại tag được quản lý độc lập và đều tham gia lọc, tìm kiếm.
-   Việc đổi tên hiển thị (`display_label`) không làm thay đổi `slug`.
-   **Gộp tag:** Chỉ cho phép gộp tag trong cùng một nhóm (tag Sheet gộp
    với tag Sheet, tag tùy chỉnh gộp với tag tùy chỉnh). Hệ thống lưu
    ánh xạ alias từ slug cũ sang slug chuẩn mới để khi Sheet tiếp tục gửi
    tên tag cũ, hệ thống tự động ánh xạ về slug chuẩn, không tạo tag
    trùng trở lại.
-   **Ẩn tag:** Chỉ ảnh hưởng đến giao diện lựa chọn bộ lọc; không xóa
    tag khỏi dữ liệu giải pháp.

## 6.4. Bảng `tag_definitions`

Lưu danh mục tag, metadata hiển thị và ánh xạ alias.

Các trường nghiệp vụ: - `id`: khóa chính. - `group_key`: nhóm tag, ví dụ
`domain`, `tech_type`, `device_tag`, `scale_tier`, `custom_tag`. -
`slug`: mã định danh ổn định. - `display_label`: tên hiển thị. -
`color_hex`: màu badge. - `sort_order`: thứ tự hiển thị. - `is_active`:
trạng thái hiển thị/hoạt động. - `aliases`: JSONB lưu danh sách slug cũ
đã được gộp vào tag này.

Ràng buộc: cặp `group_key` + `slug` là duy nhất.

## 6.5. Bảng `sync_logs`

Lưu lịch sử các lần đồng bộ.

Các trường nghiệp vụ: - `id` - `trigger_type`: `cron` hoặc `manual` -
`started_at` - `finished_at` - `status`: `running`, `success`,
`failed` - `total_rows` - `new_added` - `updated_rows` -
`restored_rows` (số bản ghi khôi phục từ `is_archived = TRUE`) -
`error_message`

Giai đoạn cuối có thể bổ sung chi tiết lỗi theo từng dòng/bản ghi, số
bản ghi bị bỏ qua và báo cáo validation chi tiết.

## 6.6. Bảng `portfolio_exports`

Lưu đầy đủ cấu hình và metadata của các bản xuất Portfolio:

  -----------------------------------------------------------------------
  Trường                  Ý nghĩa
  ----------------------- -----------------------------------------------
  `id`                    Khóa chính

  `portfolio_title`       Tên Portfolio

  `creator_info`          Tên đơn vị / người lập

  `introduction`          Lời mở đầu ngắn

  `solution_ids`          Danh sách ID theo đúng thứ tự xuất (JSONB)

  `format`                `pdf` | `html` | `md`

  `include_images`        Có kèm hình ảnh hay không (BOOLEAN)

  `include_summary_table` Có kèm bảng tổng hợp hay không (BOOLEAN)

  `include_notes`         Có kèm ghi chú nội bộ hay không (BOOLEAN,
                          **DEFAULT FALSE**)

  `storage_path`          Đường dẫn file trên Supabase Storage

  `created_at`            Thời điểm xuất
  -----------------------------------------------------------------------

## 6.7. Bảng phục vụ đồng bộ hai chiều (Phase 1)

-   **`status_outbox`:** Hàng đợi Transactional Outbox lưu các sự kiện
    thay đổi `status` từ App (`solution_id`, `new_status`,
    `status_updated_at`, `status_version`, `retry_count`, `state`:
    `pending` | `completed` | `failed` | `cancelled`).
-   **`status_history`:** Lưu lịch sử thay đổi `status` (`solution_id`,
    `old_status`, `new_status`, `changed_at`, `source`: `app` |
    `sheet`).

## 6.8. Bảng bổ sung ở giai đoạn cuối

Có thể cần các bảng riêng cho: - Lịch sử thay đổi đánh giá
(`feasibility`, `internal_note`). - Kết quả kiểm tra URL nguồn. - Thông
tin dashboard hoặc dữ liệu tổng hợp (nếu không tính trực tiếp). - Lịch
sử backup và restore.

------------------------------------------------------------------------

# 7. YÊU CẦU CHỨC NĂNG (FUNCTIONAL REQUIREMENTS)

Mức ưu tiên: - **Must Have:** Bắt buộc để hoàn thành phạm vi giai đoạn
tương ứng. - **Should Have:** Cần triển khai trong roadmap đã thống
nhất. - **Later:** Thuộc giai đoạn cuối hoặc mở rộng sau.

## 7.1. Dashboard / Header và trạng thái hệ thống

**FR-UI-001 --- Header cập nhật**

Hiển thị thời gian đồng bộ gần nhất, số bài mới và trạng thái đồng bộ.

**FR-UI-002 --- Mở lịch sử đồng bộ nhanh**

Bấm thời gian cập nhật để mở popup lịch sử 10 lần chạy gần nhất (bao gồm
`new_added`, `updated_rows`, `restored_rows` và lỗi nếu có).

**FR-UI-003 --- Chế độ xem danh sách / lưới**

Người dùng có thể chuyển giữa List View và Grid View.

## 7.2. Tìm kiếm và bộ lọc đa chiều

**FR-FILTER-001 --- Lọc theo domain**

Hỗ trợ các lĩnh vực mặc định (`tourism`, `fnb`, `heritage`) và mở rộng
động.

**FR-FILTER-002 --- Lọc theo loại công nghệ**

`hybrid` (phần cứng + phần mềm) hoặc `software` (thuần phần mềm).

**FR-FILTER-003 --- Lọc theo tag công nghệ**

Lấy tag từ dữ liệu hiện có. Tag mới xuất hiện từ Sheet tự động nhận diện
động.

**FR-FILTER-004 --- Lọc theo status**

`new` (mới cập nhật) hoặc `archive` (cũ hơn / lưu trữ).

**FR-FILTER-005 --- Lọc theo feasibility**

`pending` (chưa đánh giá), `feasible` (khả thi), `not_feasible` (không
khả thi).

**FR-FILTER-006 --- Lọc theo scale tier**

`small`, `medium`, `large`.

**FR-FILTER-007 --- Lọc theo shortlist**

Hỗ trợ lọc: `Có shortlist` / `Chưa shortlist`.

**FR-FILTER-008 --- Kết hợp nhiều bộ lọc (Cố định)**

Quy tắc cố định: - **AND** giữa các nhóm điều kiện lọc khác nhau. -
**OR** giữa nhiều giá trị được chọn trong cùng một nhóm.

Không cung cấp nút chuyển chế độ AND/OR toàn cục trên giao diện và không
dùng tham số `tagMode` trong API.

**FR-FILTER-009 --- Tìm kiếm toàn văn**

Tìm theo: Tên giải pháp, Địa điểm, Phần cứng, Phần mềm, Hiệu quả, Ghi
chú nội bộ.

**FR-FILTER-010 --- Quản lý bộ lọc đang chọn**

Hiển thị các tag/điều kiện đã chọn, cho phép bỏ từng điều kiện và có nút
đặt lại toàn bộ bộ lọc.

## 7.3. Danh sách giải pháp

**FR-LIST-001 --- Phân nhóm mặc định**

Mặc định trang chủ hiển thị hai nhóm, chỉ gồm các bản ghi có
`is_archived = FALSE` và `is_read = FALSE`:
1. Mới cập nhật (`status = new`). 2. Cũ hơn / Lưu trữ
(`status = archive`).

**FR-LIST-002 --- Sắp xếp**

Hỗ trợ: Mới nhất, Cũ nhất, Khả thi trước.

**FR-LIST-003 --- Thông tin thẻ giải pháp**

Mỗi thẻ hiển thị: Ảnh thumbnail 16:9 (hoặc placeholder), Badge lĩnh vực,
loại công nghệ, `status`, `feasibility`, **biểu tượng đánh dấu
shortlist**, Tên giải pháp, Địa điểm, Tóm tắt, tối đa 3 chỉ số nổi bật.

**FR-LIST-004 --- Thao tác trên thẻ**

Ở chế độ lưới và danh sách, thẻ có ba nút **Thích**, **Danh sách rút gọn**
và **Đã đọc**, cùng liên kết **Chi tiết** (CR-044). Người dùng đánh giá trong
trang Chi tiết và chọn giải pháp làm hồ sơ trong Portfolio Builder.

**FR-LIST-005 --- Danh sách Đã thích**

Nút **Thích** bật hoặc tắt trạng thái dùng chung, được lưu sau khi tải
lại trang và bảo toàn qua đồng bộ. Mục **Đã thích** trong thanh điều hướng
hiển thị số lượng và mở danh sách giải pháp đã thích. Người dùng có thể
kết hợp điều kiện này với tìm kiếm và các bộ lọc đang dùng. Nếu bỏ Thích
khi đang xem danh sách này, thẻ rời danh sách ở lần tải kế tiếp.

**FR-LIST-006 --- Đánh dấu và xem lại bài đã đọc**

Nút **Đã đọc** bật hoặc tắt trạng thái đọc dùng chung, được lưu sau khi tải lại
và bảo toàn qua đồng bộ. Bài đã đọc rời trang chủ sau khi lưu thành công và xem
lại được trong mục **Đã đọc** của thanh điều hướng. Bấm lại trong mục đó trả bài
về trang chủ. Khi trang chủ hết bài vì đã đọc tất cả, người dùng có thể mở mục
**Đã đọc** từ thông báo danh sách trống. **Đã thích**, **Danh sách rút gọn**,
Portfolio và Phân tích vẫn gồm các bài đã đọc theo tiêu chí riêng của từng mục.
Việc mở Chi tiết không tự đánh dấu bài đã đọc.

## 7.4. Trang chi tiết giải pháp

**FR-DETAIL-001 --- Truy cập chi tiết qua URL riêng**

Sử dụng trang chi tiết có URL riêng `/solutions/:id` thay vì modal thuần
(để hỗ trợ mở từ Telegram/Email, chia sẻ link và tải lại trang).

**FR-DETAIL-002 --- Thông tin đầu trang**

Hiển thị: Tiêu đề, Địa điểm, Năm triển khai, Ngày cập nhật, Các tag liên
quan và nút bật/tắt trạng thái **shortlist**.

**FR-DETAIL-003 --- Gallery ảnh và video**

Hiển thị ảnh thực tế, lightbox phóng to, chuyển nhiều ảnh và nhúng video
demo (YouTube).

**FR-DETAIL-004 --- Nội dung chi tiết**

Hiển thị: Tóm tắt tổng quan, Phần cứng triển khai, Phần mềm và AI, Lý do
áp dụng, Hiệu quả thực tế & số liệu kiểm chứng, Quy trình vận hành chi
tiết (`operationDetails`), Nguồn tham khảo chính thức.

**FR-DETAIL-005 --- Nguồn tham khảo**

Mỗi nguồn có tên và URL; bấm mở nguồn trong tab mới.

**FR-DETAIL-006 --- Điều hướng và cập nhật status**

-   Có nút điều hướng **Bài trước / Bài tiếp** theo thứ tự danh sách
    hiện tại (có xét bộ lọc và sắp xếp đang áp dụng).
-   Có thao tác chuyển đổi `status` (`new` / `archive`) và đồng bộ hai
    chiều lên Google Sheet (bị khóa nếu `is_archived = TRUE`).

## 7.5. Đánh giá khả thi và ghi chú nội bộ

**FR-EVAL-001 --- Ba trạng thái đánh giá**

`feasible`, `not_feasible`, `pending`.

**FR-EVAL-002 --- Lý do bắt buộc khi không khả thi**

-   Khi chọn `not_feasible`, bắt buộc phải có `internal_note` không
    rỗng.
-   Nếu ghi chú hiện tại chỉ là nhận xét hoặc ước tính chi phí, người
    dùng phải xác nhận hoặc chỉnh sửa để ghi chú thể hiện lý do không khả
    thi.
-   Nếu chưa có lý do, không cho phép lưu trạng thái `not_feasible`.

**FR-EVAL-003 --- Ghi chú nội bộ**

Mỗi giải pháp có một trường `internal_note` duy nhất.

**FR-EVAL-004 --- Lưu đánh giá rõ ràng (Không dùng autosave)**

Bỏ cơ chế autosave đối với thao tác thay đổi đánh giá. Sử dụng nút **Lưu
đánh giá** rõ ràng; việc cập nhật trạng thái và ghi chú phải thành công
cùng nhau trong một lần lưu.

Bật **Danh sách rút gọn** đặt Khả thi ngay như quy định ở FR-EVAL-007.
Nếu người dùng chỉ sửa ghi chú trước khi bật Danh sách rút gọn, lần
**Lưu đánh giá** kế tiếp giữ trạng thái Khả thi vừa cập nhật.

**FR-EVAL-005 --- Không có quy trình phê duyệt**

Đánh giá được áp dụng trực tiếp.

**FR-EVAL-006 --- Bảo toàn đánh giá**

Các trường đánh giá không bị ghi đè trong quá trình đồng bộ Google
Sheet.

**FR-EVAL-007 --- Shortlist**

Hỗ trợ `is_shortlisted` (mặc định `FALSE`), thao tác bật/tắt trên danh
sách và trang chi tiết, bảo toàn khi sync.

Bật **Danh sách rút gọn** đặt `is_shortlisted = TRUE` và
`feasibility = feasible` trong một lần lưu, kể cả với giải pháp đang
Không khả thi. Ghi chú hiện có được giữ lại. Khi tắt, chỉ bỏ trạng
thái danh sách rút gọn. Các giải pháp đã có trong danh sách trước khi
áp dụng quy tắc này giữ nguyên đánh giá.

## 7.6. Compare Mode

**FR-COMP-001 --- Chọn số lượng giải pháp**

Cho phép chọn từ 2 đến 3 giải pháp để so sánh.

**FR-COMP-002 --- Bảng so sánh**

Hiển thị các giải pháp cạnh nhau theo: Tên giải pháp, Lĩnh vực, Phần
cứng, Phần mềm, Địa điểm, Hiệu quả, Quy mô đầu tư, Đánh giá khả thi.

**FR-COMP-003 --- Xuất bảng so sánh**

Cho phép xuất bảng so sánh thành PDF và Excel.

**FR-COMP-004 --- Không lưu lịch sử so sánh**

Không lưu lịch sử Compare Mode.

## 7.7. Portfolio Builder

**FR-PORT-001 --- Điều kiện đưa vào Portfolio**

Chỉ giải pháp có `feasibility = feasible` và `is_archived = FALSE` được
phép đưa vào Portfolio mới. Backend phải kiểm tra điều kiện này.

**FR-PORT-002 --- Chọn giải pháp**

Người dùng chọn giải pháp trong Portfolio Builder. Hỗ trợ chọn tất cả
hoặc bỏ chọn và không giới hạn số lượng. Khi bật Danh sách rút gọn cho
giải pháp có `is_archived = FALSE`, giải pháp đó đủ điều kiện theo
FR-PORT-001.

**FR-PORT-003 --- Sáu preset Portfolio**

1. Tất cả lĩnh vực. 2. Tourism & Hospitality. 3. F&B. 4. Museums /
Heritage / Temples. 5. Theo quy mô đầu tư (Small / Medium / Large). 6.
Tùy chỉnh.

**FR-PORT-004 --- Sắp xếp thứ tự**

Kéo thả hoặc dùng nút lên/xuống để thay đổi thứ tự giải pháp.

**FR-PORT-005 --- Thông tin Portfolio**

Nhập: Tên Portfolio, Tên đơn vị/người lập, Lời mở đầu ngắn.

**FR-PORT-006 --- Tùy chọn nội dung**

-   Kèm hình ảnh minh họa.
-   Kèm bảng tổng hợp so sánh nhanh ở đầu file.
-   Kèm ghi chú nội bộ (`internal_note`); **mặc định `FALSE`** ở cả
    database, API và giao diện.

**FR-PORT-007 --- Bố cục Portfolio**

1.  Trang bìa: tên Portfolio, đơn vị/người lập, lời mở đầu, ngày xuất,
    tổng số giải pháp, phân bổ theo lĩnh vực.
2.  Mục lục và bảng tổng hợp.
3.  Nội dung chi tiết từng giải pháp: hình ảnh (nếu bật), phần cứng,
    phần mềm, lý do, **Quy trình vận hành thực tế theo từng bước
    (`operationDetails`)**, hiệu quả, ghi chú nội bộ (nếu bật), link
    nguồn.

**FR-PORT-008 --- Định dạng xuất**

PDF, HTML độc lập, Markdown (`.md`).

**FR-PORT-009 --- Lưu file và metadata**

Lưu file trên Supabase Storage, đầy đủ 10 trường cấu hình trong
`portfolio_exports` (PostgreSQL). Cho phép xem lịch sử, tải lại và xóa
bản xuất (không xóa giải pháp gốc).

**FR-PORT-010 --- Tính bất biến của Portfolio đã xuất**

Bản Portfolio cũ giữ nguyên nội dung khi dữ liệu nguồn hoặc đánh giá
thay đổi về sau.

**FR-PORT-011 --- Thiết kế thương hiệu**

Thiết kế trung tính, rõ ràng, phù hợp mục đích nội bộ.

## 7.8. Tag Manager

**FR-TAG-001 đến FR-TAG-007**

-   Quản lý danh mục tag động qua `tag_definitions`.
-   Tạo tag tại trang quản trị hoặc ngay tại trang chi tiết giải pháp.
-   Đổi `display_label` không làm thay đổi `slug`.
-   Đổi màu badge, ẩn/hiện tag (ẩn tag chỉ ẩn khỏi UI chọn lọc); thứ tự thẻ do hệ thống sắp xếp, giao diện không cho chỉnh (CR-041).
-   Gộp tag trùng: **chỉ gộp trong cùng nhóm** (tag Sheet với tag Sheet,
    tag tùy chỉnh với tag tùy chỉnh) và lưu alias để ánh xạ các lần đồng
    bộ sau.

## 7.9. Thông báo tự động

**FR-NOTI-001 --- Thông báo tổng hợp lúc 08:15 sáng**

Chỉ gửi thông báo qua Telegram và Email **sau đợt Cron lúc 08:15 sáng**
(giờ Việt Nam) nếu có giải pháp mới thực sự được thêm vào và chưa từng
gửi thông báo (`notified_at IS NULL` và `is_archived = FALSE`).

Không gửi thông báo sau các đợt Cron `14:15`, `20:15` hoặc thao tác
`Sync Now` thủ công (các bài mới từ các đợt này sẽ được cộng dồn để
gửi tổng hợp vào 08:15 sáng hôm sau).

**FR-NOTI-002 --- Nội dung thông báo**

Tóm tắt danh sách giải pháp mới và cung cấp liên kết mở thẳng trang chi
tiết `/solutions/:id` trên web.

**FR-NOTI-003 --- Giới hạn sự kiện thông báo**

Không gửi thông báo cho bản ghi khôi phục (`restored_rows`), thay đổi
nội dung bài cũ, hoặc lỗi đồng bộ riêng lẻ.

## 7.10. Các tính năng giai đoạn cuối (Phase 4)

-   **Kiểm tra URL nguồn (`FR-SOURCE`):** Kiểm tra sau sync hoặc thủ
    công; chỉ cảnh báo, không tự xóa nguồn và không chặn sync.
-   **Xuất danh sách giải pháp Excel (`FR-EXCEL`):** Xuất theo bộ lọc
    đang xem.
-   **Dashboard phân tích (`FR-DASH`):** Hiển thị tổng giải pháp đang
    hoạt động (`is_archived = FALSE`), số giải pháp `status = archive`
    trong tập đang hoạt động, số giải pháp thiếu khỏi Sheet
    (`is_archived = TRUE`), phân bố domain, tech type, scale tier,
    feasibility, tổng số giải pháp shortlist và số Portfolio đã xuất.
-   **Lịch sử đánh giá (`FR-HIST`):** Lưu lịch sử thay đổi `feasibility`
    và `internal_note`.
-   **Nhật ký đồng bộ chi tiết (`FR-SYNCLOG`):** Chi tiết lỗi theo từng
    dòng.
-   **Backup và Restore (`FR-BACKUP`):** Worker tự động backup hằng ngày
    toàn bộ database và tệp trên Storage, giữ tối thiểu 30 ngày và có
    khả năng khôi phục.
-   **Gemini tìm kiếm trực tiếp:** Tùy chọn mở rộng khi có API key và
    được xác nhận.

------------------------------------------------------------------------

# 8. QUY TẮC NGHIỆP VỤ (BUSINESS RULES)

  -----------------------------------------------------------------------
  Mã                                  Quy tắc
  ----------------------------------- -----------------------------------
  BR-001                              Google Sheet là nguồn dữ liệu chuẩn
                                      cho các trường nội dung nguồn;
                                      riêng `status` được đồng bộ hai
                                      chiều.

  BR-002                              `id` là khóa định danh duy nhất của
                                      giải pháp.

  BR-003                              Đồng bộ dùng UPSERT; không tạo bản
                                      ghi trùng theo `id`.

  BR-004                              Sync không được ghi đè
                                      `feasibility`, `internal_note`,
                                      `is_shortlisted`, `custom_tags`.

  BR-005                              Nếu bản ghi biến mất khỏi Sheet,
                                      đặt `is_archived = TRUE` và ẩn khỏi
                                      danh sách chính, không xóa vật lý.

  BR-006                              Nếu bản ghi `is_archived = TRUE`
                                      xuất hiện lại trong Sheet, khôi
                                      phục (`is_archived = FALSE`), đếm
                                      vào `restored_rows` và không gửi
                                      thông báo.

  BR-007                              `hardware` bắt buộc với `hybrid`,
                                      được phép rỗng với `software`. Bản
                                      ghi lỗi bị bỏ qua và ghi log.

  BR-008                              Chỉ có một tiến trình sync chạy tại
                                      một thời điểm.

  BR-009                              Đồng bộ `status` hai chiều dùng
                                      Transactional Outbox + Last Write
                                      Wins theo `statusUpdatedAt`, có
                                      kiểm tra `status_version` và lưu
                                      lịch sử thay đổi.

  BR-010                              Khóa thao tác đổi `status` trên App
                                      đối với bản ghi `is_archived = TRUE`.

  BR-011                              Chọn `not_feasible` bắt buộc có lý
                                      do trong `internal_note`; bỏ
                                      autosave ở phần đánh giá.

  BR-012                              Mỗi giải pháp chỉ có một trường ghi
                                      chú nội bộ trong phạm vi cốt lõi.

  BR-013                              Không có quy trình phê duyệt đánh
                                      giá nhiều cấp.

  BR-014                              Chỉ `feasible` và `is_archived =
                                      FALSE` mới được đưa vào Portfolio
                                      mới.

  BR-015                              Portfolio đã xuất không thay đổi
                                      khi dữ liệu nguồn hoặc đánh giá
                                      giải pháp thay đổi về sau.

  BR-016                              Xóa file Portfolio không xóa giải
                                      pháp gốc.

  BR-017                              Portfolio không giới hạn số lượng
                                      giải pháp; `include_notes` mặc định
                                      `FALSE`.

  BR-018                              Compare Mode chỉ hỗ trợ 2--3 giải
                                      pháp; không lưu lịch sử.

  BR-019                              Filter cố định AND giữa các nhóm
                                      điều kiện và OR trong cùng nhóm.

  BR-020                              `tags_json` và `custom_tags` lưu
                                      `slug`, quản lý tách biệt; chỉ gộp
                                      tag trong cùng nhóm.

  BR-021                              Đổi tên hiển thị tag không làm đổi
                                      slug.

  BR-022                              Một người dùng duy nhất có toàn
                                      quyền; không có RBAC; không khóa
                                      đăng nhập.

  BR-023                              Chỉ gửi thông báo tổng hợp lúc
                                      08:15 sáng qua Telegram và Email
                                      cho các giải pháp mới chưa thông
                                      báo.

  BR-024                              Backup chạy hằng ngày, giữ tối
                                      thiểu 30 ngày, bao gồm toàn bộ dữ
                                      liệu và tệp.
  -----------------------------------------------------------------------

------------------------------------------------------------------------

# 9. API NGHIỆP VỤ DỰ KIẾN

  ---------------------------------------------------------------------------------
  Method                  Endpoint                          Mô tả
  ----------------------- --------------------------------- -----------------------
  GET                     `/api/solutions`                  Danh sách giải pháp; hỗ
                                                            trợ filter (AND/OR cố
                                                            định), search và sort

  GET                     `/api/solutions/:id`              Chi tiết giải pháp

  PATCH                   `/api/solutions/:id/evaluation`   Cập nhật `feasibility`,
                                                            `internal_note`,
                                                            `is_shortlisted`,
                                                            `status`

  GET                     `/api/tags`                       Danh sách tag động và
                                                            số lượng theo nhóm

  POST                    `/api/tags`                       Tạo tag

  PATCH                   `/api/tags` hoặc endpoint theo ID Sửa metadata tag / gộp
                                                            tag cùng nhóm

  POST                    `/api/sync`                       Chạy đồng bộ thủ công

  GET                     `/api/sync/status`                Trạng thái sync và 10
                                                            log gần nhất

  POST                    `/api/compare`                    Tạo dữ liệu so sánh cho
                                                            2--3 giải pháp

  POST                    `/api/compare/export`             Xuất bảng so sánh PDF
                                                            hoặc Excel

  POST                    `/api/portfolio/export`           Tạo và xuất Portfolio
                                                            (`include_notes` mặc
                                                            định `FALSE`)
  ---------------------------------------------------------------------------------

------------------------------------------------------------------------

# 10. LỘ TRÌNH TRIỂN KHAI (IMPLEMENTATION ROADMAP)

-   **Phase 1 --- Core / MVP:** Đăng nhập, đăng xuất, đổi mật khẩu, kết
    nối Google Sheets API (Service Account Editor), đồng bộ UPSERT &
    Outbox hai chiều `status` + lịch sử `status`, Cron (08:15, 14:15,
    20:15 UTC+7), Sync Now, danh sách List/Grid, bộ lọc đa chiều (gồm
    shortlist), tìm kiếm toàn văn, trang chi tiết `/solutions/:id`,
    ảnh/video, Bài trước / Bài tiếp, đánh giá khả thi (nút Lưu), ghi chú
    và shortlist.
-   **Phase 2 --- Portfolio & Compare:** Portfolio Builder, 6 preset,
    xuất PDF/HTML/MD (gồm `operationDetails`, `include_notes` mặc định
    `FALSE`), lưu file Supabase Storage và đầy đủ cấu hình trong
    `portfolio_exports`, Compare Mode 2--3 giải pháp, xuất PDF/Excel.
-   **Phase 3 --- Tag & Notification:** Tag Manager (tạo, sửa, màu,
    ẩn/hiện, gộp cùng nhóm + alias), thông báo tổng hợp Telegram & Email
    lúc 08:15 sáng cho giải pháp mới.
-   **Phase 4 --- Add-ons:** Lịch sử đánh giá, log đồng bộ chi tiết,
    kiểm tra URL nguồn, Dashboard phân tích, xuất danh sách Excel,
    backup/restore hằng ngày (giữ 30 ngày), Gemini tìm kiếm trực tiếp
    (tùy chọn).
