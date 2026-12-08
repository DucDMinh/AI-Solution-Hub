# Spec Update — 2026-12-08 layer-1-decisions (CR-001)

**spec_version:** 1.0.1 → 1.0.2 (PATCH)
**Trigger:** feature-update (MODIFY, trong lúc initial build; Layer 1 chưa bắt đầu)
**Loại:** PATCH — làm rõ requirement sẵn có, không thêm/bỏ requirement.

## Requirements

- LÀM RÕ R-17 / R-18 / R-21: `domain` lưu mã slug; label lấy từ `tag_definitions` nhóm `domain`; giá trị Sheet theo slug / label / alias ánh xạ về slug (§13 mục 10).
- LÀM RÕ R-21 / R-37: `GET /api/tags` trả cả tag chỉ có trong dữ liệu, kèm số lượng (§13 mục 11).
- KHÔNG ĐỔI, chỉ sửa tài liệu/kế hoạch cho khớp: R-20 (nhóm new/archive, tối đa 3 metrics), R-24 (header, video nhúng, lightbox), §13 mục 3 (đổi mật khẩu thu hồi mọi phiên).

## Kế hoạch

- Mới: task 1.10. Layer 1 đổi thành wave A-E. Mock adapter bị bỏ. Playwright vào task 1.10.

## Chưa được user duyệt riêng (không ghi vào SPECIFICATIONS)

- Domain lạ từ Sheet: không loại dòng, slug hoá, sync tạo definition nhóm `domain`.
- Tag không có definition: nhóm `device_tag` (tag Sheet) / `custom_tag`; `displayLabel` = slug, không màu.

## Ảnh hưởng

- Module: data seed, sheet sync, tags API, solutions list/detail, auth (chỉ tài liệu).
- Trạng thái: **chưa implement** (code vẫn ở HEAD `40d21ee`).
