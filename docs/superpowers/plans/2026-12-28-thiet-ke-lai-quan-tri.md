# Kế hoạch thiết kế lại nhóm Quản trị (Logic sắp xếp & Kiến trúc code)

**Ngày chốt:** 28/12/2026  
**Mục tiêu:** Gom nhóm **Quản trị** trên thanh bên từ **7 mục rời rạc** xuống còn **4 không gian rõ vai trò** (dùng lại cơ chế `SPACES` + `SpaceTabs`, giữ nguyên 100% đường dẫn cũ), tách gọn file `settings-tabs.tsx` dài 471 dòng và **giảm ~70–80% truy vấn DB/CPU** khi mở Cài đặt nhờ chỉ tải dữ liệu của đúng tab đang xem.

---

## 1. Cấu trúc mới của nhóm Quản trị (7 mục → 4 mục gọn)

| # | Mục Menu (Thanh bên) | Các Tab con (`SpaceTabs` / tab nội bộ) | Quyền mở mục & tab con |
|---|---|---|---|
| **1** | **Người dùng & Quyền** (`/users`) | `Tài khoản` (`/users`) · `Vai trò` (`/users?tab=roles`) · **`Phân quyền`** (`/users?tab=permissions`, giữ tương thích `?tab=advanced-permissions`) | Mở khi có `users`; tab `Phân quyền` chỉ Admin (bỏ chữ `(dev)`). |
| **2** | **Quy trình & Telegram** (`/workflows`) | `Quy trình duyệt` (`/workflows`) · **`Telegram & Thông báo`** (`/workflows/telegram`, chuyển hướng từ `/settings?tab=telegram` & `?tab=approval`) | `Quy trình duyệt` chỉ Admin; `Telegram & Thông báo` cho Admin hoặc `settings` (tuỳ phân quyền hiện hành). |
| **3** | **Cài đặt hệ thống** (`/settings`) | **4 tab sạch (lazy-load theo tab):**<br>• `Chung & Ngân hàng` (`/settings`)<br>• `Danh mục vận hành` (`/settings?tab=catalog`: Phí, Đồng hồ, Tiện ích, Loại tài sản, Nhóm quỹ)<br>• `Nhân sự` (`/settings?tab=hr`: Ca, Chấm công GPS, Ngày lễ, Quy chuẩn vi phạm)<br>• **`Mẫu giấy tờ`** (`/templates`) | Mở khi có `settings` hoặc `templates` (người chỉ có `templates` vào `/settings` tự chuyển về `/templates`, giống cách `Tài sản`/`Mẫu sản phẩm`). |
| **4** | **Dữ liệu & Giám sát** (`/audit`) | `Nhật ký` (`/audit`) · `Nhập Excel` (`/import`) · **`Bảng dữ liệu (DEV)`** (`/dev/tables` — chỉ Admin) | Mở khi có `audit`, `import` hoặc Admin (người chỉ có `import` vào `/audit` tự chuyển về `/import`). |

---

## 2. Cải tiến kiến trúc Code & Hiệu năng

### 2.1. Tách tải dữ liệu theo đúng tab đang xem ở `/settings` (giảm 19 query → 2–4 query/lượt)
Hiện [src/app/(app)/settings/page.tsx](file:///Users/minhkhoa/Library/Siris%20App/siris-pms/src/app/(app)/settings/page.tsx) chạy 19 câu truy vấn DB cùng lúc dù người dùng chỉ xem 1 tab. Chuyển thành:
- Đọc `searchParams.tab` ngay trên Server Component `SettingsPage`:
  - `general` (mặc định): chỉ tải `getSettings(db)` (1 query!).
  - `catalog`: chỉ tải `facilities`, `feeUnits`, `feeTypes`, `feeTypePrices`, `feeDefaults`, `amenities`, `meterTypes`, `assetCategories`, `cashCategories` (dọn gọn theo 5 thẻ danh mục).
  - `hr`: chỉ tải `shiftTemplates`, `checkinSettings`, `holidays`, `violationRules`.
  - Link cũ `?tab=bank`, `?tab=fees`, `?tab=meter-types`, `?tab=amenities`, `?tab=asset-categories`, `?tab=short-term-cash` tự ánh xạ về đúng tab mới (`general` hoặc `catalog` kèm `#anchor` cuộn tới đúng thẻ).
  - Link cũ `?tab=telegram` hoặc `?tab=approval` tự `redirect('/workflows/telegram')`.
- **Bỏ hẳn màn `Mục lục` (`settings-index.tsx`)** vì 4 tab đã đủ rõ ràng để nhìn phát thấy ngay.

### 2.2. Tách nhỏ `settings-tabs.tsx` (471 dòng) thành các component theo miền
- `src/app/(app)/settings/general-bank-section.tsx` — Cảnh báo Visa/HĐ, tính lẻ ngày, hạn thanh toán (kèm `DueRulePreview`), giữ ảnh bàn giao, và Tài khoản ngân hàng nhận tiền.
- `src/app/(app)/settings/catalog-section.tsx` — 5 khối danh mục vận hành (Phí & đơn giá · Loại đồng hồ · Tiện ích phòng · Loại tài sản · Nhóm thu chi quỹ tiền mặt) có thanh chọn nhanh ở đầu.
- `src/app/(app)/settings/hr-section.tsx` — 4 mục con Nhân sự (Ca làm việc · Chấm công GPS · Ngày lễ · Quy chuẩn vi phạm); **bỏ `CorrectionNoticeEditor` bị trùng** (đưa mẫu tin về chung `Telegram & Thông báo`).
- `src/app/(app)/workflows/telegram/page.tsx` — Gom tập trung toàn bộ cấu hình Telegram: Nhóm kết nối · Quy tắc gửi tự động & lịch · Chia sẻ bản ghi · Mẫu tin duyệt (Đề nghị chi & Sửa công).

### 2.3. Làm mượt không gian `Người dùng & Quyền` (`/users`)
- Đổi tên tab `Bảng quyền (dev)` → **`Phân quyền`** (hỗ trợ cả `?tab=permissions` và `?tab=advanced-permissions`).
- Trong tab `Vai trò` ([role-table.tsx](file:///Users/minhkhoa/Library/Siris%20App/siris-pms/src/modules/users/ui/role-table.tsx)): thêm nút/link **`Chỉnh quyền`** trên mỗi dòng vai trò mở thẳng `/users?tab=permissions&role=<roleId>` (chọn sẵn đúng vai trò đó trong `AdvancedPermissions`).
- Chuyển `AdvancedPermissions` nhận `initialRoleId` từ `searchParams.role`.

### 2.4. Mở rộng nhẹ `SPACES` trong `nav-routes.ts` & `nav.ts`
- Mở rộng kiểu `SpaceTab` trong [nav-routes.ts](file:///Users/minhkhoa/Library/Siris%20App/siris-pms/src/components/app-shell/nav-routes.ts) thành `{ href: string; label: string; requires?: UsePermission; adminOnly?: boolean }`.
- Thêm 3 không gian quản trị vào `SPACES`:
  1. `Quy trình & Telegram`: `/workflows` (`adminOnly: true`), `/workflows/telegram` (`requires: 'settings'`).
  2. `Cài đặt hệ thống`: `/settings` (`requires: 'settings'`), `/templates` (`requires: 'templates'`).
  3. `Dữ liệu & Giám sát`: `/audit` (`requires: 'audit'`), `/import` (`requires: 'import'`), `/dev/tables` (`adminOnly: true`).
- Cập nhật `spaceTabHrefs` trong [nav.ts](file:///Users/minhkhoa/Library/Siris%20App/siris-pms/src/components/app-shell/nav.ts) để lọc chuẩn cả `requires` và `adminOnly`; cập nhật `SpaceTabs` không gắn `?month=` cho các không gian Quản trị.
- Giữ nguyên toàn bộ `TABLE_DEFS` keys (`users`, `workflows`, `settings`, `templates`, `import`, `audit`, `dev_tables`) để **không ảnh hưởng bảng phân quyền hay dữ liệu DB**!

---

## 3. Lộ trình triển khai (4 Bước gọn)

- [x] **Bước 1 · Điều hướng & Không gian Quản trị (`nav.ts`, `nav-routes.ts`, `space-tabs.tsx`):**
  - Gom 7 mục menu `admin` về 4 mục, thêm 3 `SPACES` quản trị kèm `requires`/`adminOnly`, xử lý redirect khi chỉ có quyền tab phụ (`/settings → /templates`, `/audit → /import`).
  - Cập nhật `tests/unit/components/nav.test.ts` và `tests/fixtures/baseline-access.md`.
- [x] **Bước 2 · Làm gọn `/users` (`Tài khoản · Vai trò · Phân quyền`):**
  - Bỏ chữ `(dev)` ở tab Phân quyền, thêm `?role=` nối trực tiếp từ từng dòng `RoleTable` sang `AdvancedPermissions`.
- [x] **Bước 3 · Dời Telegram về `/workflows/telegram` & Tách lazy-load `/settings`:**
  - Tạo `/workflows/telegram/page.tsx` gom toàn bộ Telegram + mẫu tin duyệt.
  - Tách `settings/page.tsx` theo `tab` (`general` | `catalog` | `hr`) để chỉ chạy 1–5 query thay vì 19 query; chia nhỏ `settings-tabs.tsx` thành 3 file gọn và xoá `settings-index.tsx`.
  - Redirect toàn bộ link cũ `?tab=telegram`, `?tab=approval`, `?tab=bank`, `?tab=fees`… sang đúng đích mới.
- [x] **Bước 4 · Kiểm tra quyền từng vai trò & Nghiệm thu:**
  - Kiểm Admin (thấy đủ 4 mục + đủ tab), người chỉ có `templates` (vào được Mẫu giấy tờ, không thấy Cài đặt), người chỉ có `import` (vào được Nhập Excel, không thấy Nhật ký hay DEV), người có `settings` (không thấy Quy trình duyệt hay DEV).
  - Kiểm `typecheck`, `lint`, `tests/unit/components/nav.test.ts` và `tests/integration/baseline-access.test.ts`.

## 4. Kết quả thực hiện (28/12/2026)

Đã xong cả bốn bước. Chỗ khác với kế hoạch:

- `tests/fixtures/baseline-access.md` không đổi: quyền giữ nguyên, việc gom mục nằm ở `menuHrefsFor`.
- Số truy vấn riêng của trang Cài đặt: `Chung & Ngân hàng` 1, `Danh mục vận hành` 9 (dự kiến 1–5), `Nhân sự` 4; trước là 19 cho mọi lượt mở.
- Người chỉ xem Cài đặt không thấy mục con "Duyệt đề nghị chi" ở trang Telegram.
- Chưa kiểm trên trình duyệt bằng tài khoản ít quyền; phần lọc menu và tab được kiểm bằng unit test.

