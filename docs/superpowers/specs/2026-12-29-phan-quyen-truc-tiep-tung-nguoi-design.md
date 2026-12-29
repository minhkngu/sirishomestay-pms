# Thiết kế Phân quyền trực tiếp theo từng nhân viên (Bảng phân quyền & Nút Sửa người dùng)

**Ngày lập:** 29/12/2026  
**Trạng thái:** Đã làm (29/12/2026), test đã qua  
**Mục tiêu:** Cho phép Admin **chỉnh trực tiếp ma trận phân quyền 3 tầng (Bảng · Dòng · Cột) cho từng nhân viên** ngay tại cả 2 nơi:
1. Tab **`Phân quyền`** (`/users?tab=permissions`) ở chế độ **`Theo nhân viên`** (cả `Chi tiết` lẫn bấm từ `Ma trận`).
2. Ngay trong nút **`Sửa`** của từng tài khoản ở tab **`Tài khoản`** (`/users`).

---

## 1. Nguyên tắc dữ liệu & Ưu tiên quyền (Vai trò làm nền · Chỉnh riêng ghi đè theo bảng)

- **Vai trò vẫn giữ vai trò nền tảng** (`role_table_permissions` + `role_field_permissions`): tạo nhân viên mới chọn vai trò (vd. *Lễ tân*, *Kế toán*) là ăn sẵn toàn bộ quyền; chỉnh vai trò vẫn tự cập nhật cho mọi người chưa chỉnh riêng.
- **Thêm 2 bảng chỉnh riêng theo người dùng** (1 migration gọn, cấu trúc giống hệt 2 bảng của vai trò):
  - `user_table_permissions`: `(id, user_id FK user_profiles ON DELETE CASCADE, table_key, table_access, can_add, can_delete, edit_row_scope, view_row_scope, include_internal, updated_at)`, unique `(user_id, table_key)`, bật `.enableRLS()`.
  - `user_field_permissions`: `(id, user_id FK user_profiles ON DELETE CASCADE, table_key, field_key, field_access, updated_at)`, unique `(user_id, table_key, field_key)`, bật `.enableRLS()`.
  - Đăng ký cả 2 bảng vào `TableRegistry.devTables` của mục `users` (giữ invariant khớp 1–1 schema ↔ `TableRegistry`).
- **Quy tắc tính quyền hiệu lực (`loadAccessContext` & `effectiveCodes`):**
  - Với mỗi `tableKey`:
    - Nếu `(userId, tableKey)` **có dòng trong `user_table_permissions`** → **quy tắc riêng này thay thế hoàn toàn** quy tắc từ các Vai trò của người đó cho đúng `tableKey` đó. Nhờ vậy Admin vừa **cấp thêm quyền**, vừa **thu hẹp / tắt hẳn** 1 bảng hoặc 1 cột cho riêng nhân viên đó (điều mà kiểu "cộng thêm" không làm được!).
    - Nếu **chưa có dòng chỉnh riêng** cho `tableKey` → giữ nguyên hợp quyền từ các Vai trò của họ (`user_roles`).
  - Trong **Soi quyền** (`permissionSources`): quyền đến từ bảng chỉnh riêng ghi nguồn rõ là **`Chỉnh riêng`** (phân biệt với `Vai trò: Lễ tân`).
  - **Tài khoản Quản trị viên (`isAdmin = true`):** luôn toàn quyền, không chỉnh đè (hiện thông báo rõ giống vai trò hệ thống).
  - Bấm **`Đặt lại theo vai trò`** trên 1 bảng: xoá dòng `(userId, tableKey)` ở `user_table_permissions` + `user_field_permissions` → bảng đó lập tức quay về thừa kế theo Vai trò của người đó.

---

## 2. Thiết kế giao diện (Dùng chung 1 bộ component chỉnh quyền)

### 2.1. Ngay trong nút **`Sửa`** của từng người dùng (`/users` → tab `Tài khoản`)
Mở popup Sửa người dùng rộng vừa đủ (`max-w-5xl`, trượt từ đáy trên điện thoại) với **2 tab rõ ràng** ngay đầu popup:
```text
┌──────────────────────────────────────────────────────────────────────┐
│ Sửa tài khoản · Nguyễn Thị Lan                                   [✕] │
│ [ Thông tin & Cơ sở ]   [ Phân quyền riêng (2 bảng chỉnh riêng) ]    │
├────────────────────────┬─────────────────────────────────────────────┤
│ (Cột trái: 28 bảng)    │ Đề nghị chi                    [Chỉnh riêng]│
│  Hôm nay               │ Quyền bảng: [ Được sửa ▾ ]                  │
│   Công việc  [Sửa]     │ Quyền dòng: [☑ Thêm] [☐ Xoá] ...            │
│  Tài chính             │ Quyền cột:                                  │
│ ▸ Đề nghị chi [Sửa] ●  │  • Xác nhận đã chi & chứng từ  [Được sửa ▾] │
│   Quỹ kế toán [Xem]    │  • Phiếu nội bộ                [Ẩn ▾]       │
│  ...                   │                                             │
│                        │ [Lưu] [Lưu & Xem thử] [Đặt lại theo vai trò]│
└────────────────────────┴─────────────────────────────────────────────┘
```
- **Tab 1 (`Thông tin & Cơ sở`):** giữ nguyên `UserForm` (Họ tên, Vai trò, Cơ sở, Đổi mật khẩu, Telegram, Trạng thái hoạt động).
- **Tab 2 (`Phân quyền riêng`):** dùng chung component **`UserPermissionPanel`** — cột trái chọn bảng (mỗi bảng hiện chip mức quyền hiện tại + chấm nhỏ nếu đang `Chỉnh riêng`), cột phải hiện `TableRuleForm` chỉnh trực tiếp từng mức bảng / dòng / cột, có sẵn nút **`Lưu`**, **`Lưu & Xem thử`** (bật Sandbox đúng tài khoản này), và **`Đặt lại theo vai trò`**.
- **Tạo tài khoản mới:** vẫn chỉ hiện Tab 1 (chọn Vai trò + Cơ sở); lưu xong có thể mở Sửa để tinh chỉnh riêng nếu cần.

### 2.2. Tại tab **`Phân quyền`** (`/users?tab=permissions`)
- **Chế độ `Theo vai trò`:** chỉnh Vai trò như cũ (**xoá luôn nút `+ Vai trò mới`** bị trùng với tab `Vai trò`).
- **Chế độ `Theo nhân viên`:**
  - Ở kiểu xem **`Ma trận`**: mỗi ô thể hiện mức quyền hiệu lực thật (đã tính cả `Chỉnh riêng`), ô nào đang chỉnh riêng có dấu chấm/viền nhận diện. Bấm vào bất kỳ ô `(nhân viên, bảng)` nào → nhảy thẳng sang `Chi tiết` mở đúng form chỉnh cho `(nhân viên, bảng)` đó!
  - Ở kiểu xem **`Chi tiết`**: thay khung chỉ-đọc `<Detail />` hiện tại bằng **`TableRuleForm`** cho phép chỉnh trực tiếp ngay cho nhân viên đang chọn (trừ Admin), kèm badge `Chỉnh riêng` và nút **`Đặt lại theo vai trò`**.
  - Hỗ trợ query URL `?tab=permissions&mode=user&user=<userId>` để link thẳng tới quyền của một người dùng.

---

## 3. Phạm vi file thay đổi (gọn, không đập phá code cũ)

- **DB & Migration:** `src/db/schema/users.ts`, `src/db/index.ts`, `src/core/table-registry.ts`, `src/modules/platform/domain/dev-tables.ts` + 1 migration tạo `user_table_permissions` & `user_field_permissions`.
- **Lõi tính quyền:**
  - `src/domain/table-rules.ts`: thêm hàm biên dịch chuẩn cho tập `(roleSources, userOverrides)` — bảng nào có trong `userOverrides` thì thay thế bảng đó trong `roleSources`, giữ nguyên mọi luật `compileRole`, `allRowCodes`, `deniedActions`.
  - `src/modules/platform/server/load-context.ts` & `src/modules/platform/server/effective-codes.ts`: đọc thêm `user_table_permissions` + `user_field_permissions` trong cùng `Promise.all` (thêm 2 query cực nhẹ đã có index `user_id`), nạp vào nguồn quyền hiệu lực.
- **Server module `users`:**
  - `src/modules/users/server/table-permissions/service.ts` & `actions.ts`: thêm `listUserTableRules`, `saveUserTableRule`, `resetUserTableRule` (kèm audit log đầy đủ).
  - `src/modules/users/server/users/queries.ts`: tính `permissions` hiệu lực của từng `UserRow` bao gồm cả `userOverrides` (để cột Quyền trong bảng Tài khoản & `EffectiveAccessCard` luôn hiển thị đúng quyền thật).
- **UI module `users`:**
  - `src/modules/users/ui/table-rule-form.tsx`: tổng quát hoá hỗ trợ cả `roleId` lẫn `userId` + nút `Đặt lại theo vai trò`.
  - `src/modules/users/ui/advanced-permissions.tsx`: mở quyền chỉnh ở `mode === 'user'`, đánh dấu ô `Chỉnh riêng` trên Ma trận & danh sách bảng, bỏ nút `+ Vai trò mới` trùng.
  - `src/modules/users/ui/user-table.tsx` & `src/app/(app)/users/page.tsx`: thêm tab `Phân quyền riêng` trong popup Sửa từng người dùng (tải lazy hoặc truyền `userRules` khi Admin mở `/users`).

---

## 4. Điểm cần kiểm thử
- Nhân viên có vai trò *Lễ tân* (có quyền sửa `Đề nghị chi`), Admin chỉnh riêng bảng `Đề nghị chi` thành `Chỉ xem` hoặc bật thêm cột `Xác nhận đã chi` cho riêng nhân viên đó:
  - Quyền hiệu lực của nhân viên đó đổi ngay (cả `can`, `canView`, `denied`, `allRows`, `effectiveCodes`).
  - Các nhân viên khác cùng vai trò *Lễ tân* **không bị ảnh hưởng**.
  - Bấm `Đặt lại theo vai trò` → quyền của nhân viên đó lập tức quay về đúng như vai trò *Lễ tân*.
- Chỉnh ở nút `Sửa` trong tab Tài khoản và chỉnh ở tab `Phân quyền → Theo nhân viên` đồng bộ dữ liệu 100% (cùng 1 bảng DB & 1 server action).
- Tài khoản Admin không bị chỉnh đè; người không phải Admin không gọi được action lưu/đặt lại quyền riêng.

## 5. Khác với bản thiết kế khi làm

- Form chỉnh riêng mở ra với quy tắc gộp từ các vai trò của người đó (`mergeRules`), để bấm Lưu ngay không nới cũng không bóp quyền đang có.
- Xem thử (Sandbox) trước đây bỏ mất cột bị chặn và phạm vi "Tất cả dòng"; nay giữ theo tài khoản đích, để "Lưu & Xem thử" đúng với quyền vừa chỉnh.
- Cấp quyền quản trị cho một người thì quy tắc riêng của họ bị xoá (quản trị viên không giữ quyền riêng).
- Sau khi xem thử, nút Sửa không chia tab nữa: thông tin ở trên, phần **Quyền theo bảng** ở dưới, cùng một màn (thay cho §2.1).
- Cả màn chỉ có **một nút Lưu** ở thanh dính đáy: thông tin và quyền các bảng đã đổi được ghi trong cùng một giao dịch. Bảng đổi mà chưa lưu hiện nhãn **Chưa lưu** và được liệt kê cạnh nút; đóng popup là bỏ. **Đặt lại theo vai trò** cũng chỉ có hiệu lực khi bấm Lưu. Nút **Lưu & Xem thử** không còn ở màn này (dùng **Bật thử như người này**). Tab Phân quyền vẫn lưu từng bảng như cũ.
- **Vai trò** là ô chọn thả xuống (chọn được nhiều), không còn dãy ô đánh dấu.
- Sửa lỗi có từ trước: mở tài khoản quản trị viên thì ô vai trò trống, bấm Lưu làm mất quyền quản trị; nay chọn sẵn vai trò Admin.
- Trang sửa mở bằng link trực tiếp (`/users/<id>`) dùng cùng một màn đó.
- Migration `0148_quyen_rieng_tung_nguoi.sql` chỉ thêm hai bảng, đã áp lên DB thử. Bản chạy thật cần `npm run db:migrate` trước khi đưa mã lên.
