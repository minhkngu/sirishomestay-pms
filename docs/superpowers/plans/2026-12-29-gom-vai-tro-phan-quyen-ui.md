# Gom & Thiết kế lại Giao diện `Vai trò & Phân quyền` Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Gom 2 tab rời rạc **`Vai trò`** và **`Phân quyền`** trên `/users` thành **1 tab duy nhất `Vai trò & Phân quyền`**, đồng thời thiết kế lại toàn bộ giao diện quản lý vai trò & phân quyền 3 tầng (cả chế độ Chi tiết lẫn Ma trận, Desktop & Mobile) theo chuẩn `design-taste-frontend` (`framed-sheet`, seed `1275466644`).

**Architecture:** Chuyển toàn bộ thao tác CRUD vai trò (*Thêm · Đổi tên · Xoá*) từ `RoleTable` (xoá hẳn file thừa) vào thanh điều khiển hợp nhất của `AdvancedPermissions`; gom cột danh sách bảng và khu vực chỉnh quyền vào **1 mặt phẳng 2 cột liên thông** (không bọc nhiều lớp card rời rạc); thay các dropdown phải bấm 2 lần ở Quyền bảng & Quyền cột bằng thanh chọn trực tiếp 1 chạm; loại bỏ toàn bộ màu chói trái hệ thống (`indigo`, `orange`, nhiều nút xanh đặc cạnh nhau).

**Tech Stack:** Next.js 16 (App Router), React 19, Tailwind CSS v4, shadcn/Base UI (`Select`, `Checkbox`, `Button`, `FormDialog`, `ConfirmDialog`), Phosphor Icons (`@phosphor-icons/react/ssr`), Vitest.

**Design Direction (`design-taste-frontend` · `framed-sheet` · seed `1275466644`):**
- **Câu hỏi duy nhất của màn hình:** *"Vai trò này hoặc nhân viên này đang mở được bảng nào, sửa được cột nào — và thay đổi ngay tại đây."*
- **Diện mạo riêng (Face):** Giữ nguyên bảng màu thương hiệu Siris (`--background: #ebf0ed`, `--card: #ffffff`, `--primary: #0f7652`) và phông `Manrope` (`tabular-nums`); **ngân sách màu < 3%** — toàn bộ chrome điều khiển (tab chọn chế độ, hàng bảng đang chọn, tiêu đề nhóm) dùng trung tính xám/trắng; chỉ dùng xanh thương hiệu cho nút hành động chính, chấm `Chỉnh riêng` và mức quyền đang bật. **Cấm tuyệt đối** màu `indigo`, `violet`, `orange` chói, gradient, shadow trên card phẳng và các câu hướng dẫn kiểu "giao diện này dùng để…".
- **Phần tử đặc trưng (Signature Element):** Khung chỉnh quyền 3 tầng phẳng 1 chạm (cột trái 28 bảng có bộ đếm thực `X/28 bảng được mở` + ô tìm nhanh → cột phải chọn mức Bảng & Cột bằng segmented 1 chạm + chỉ báo `Chỉnh riêng` + xem thử Sandbox ngay).

## Global Constraints

- Giữ nguyên 100% URL tương thích ngược: `/users?tab=roles` và `/users?tab=advanced-permissions` đều mở thẳng tab **`Vai trò & Phân quyền`** (giữ nguyên các tham số `?role=`, `?mode=user`, `?user=`).
- Người chỉ có quyền `users:view` (không phải Admin) vẫn mở được tab **`Vai trò & Phân quyền`** ở chế độ **chỉ xem** (ẩn toàn bộ nút Thêm / Đổi tên / Xoá vai trò và nút Lưu quy tắc — không bị mất quyền xem danh sách vai trò như trước).
- Không thay đổi DB schema hay hợp đồng server action (`createRoleAction`, `updateRoleAction`, `deleteRoleAction`, `saveRoleTableRuleAction`, `saveUserTableRuleAction`, `resetUserTableRuleAction`).
- Mọi chữ số đếm (số thành viên, `X/28 bảng`) phải tính trực tiếp từ dữ liệu thật và dùng `tabular-nums`.
- Toàn bộ giao diện viết bằng tiếng Việt gọn rõ; tuân thủ `docs/front-end-design.md` (1 chiều cao control `h-9` trên thanh lọc, mobile `390px` không tràn ngang, mục chạm `≥ 44px`).

## Review Focus

1. **Người dùng không phải Admin có quyền `users:view` mở `/users?tab=permissions` hoặc `/users?tab=roles`:** phải thấy danh sách vai trò & quyền ở chế độ chỉ-xem (không bị `404`, không thấy nút Thêm/Đổi tên/Xoá vai trò, không gọi được form lưu).
2. **Vai trò hệ thống (`Quản trị viên`, `isSystem = true`) & Tài khoản Admin (`isAdmin = true`):** ẩn nút Đổi tên / Xoá vai trò và hiển thị chế độ chỉ-xem gọn gàng (không báo lỗi khi bấm chuyển sang vai trò hệ thống).
3. **Xoá vai trò đang có người dùng:** hộp thoại xác nhận nêu rõ số thành viên đang mang vai trò; sau khi xoá thành công vai trò đang chọn, tự chuyển lựa chọn về vai trò hợp lệ đầu tiên thay vì rơi vào trạng thái rỗng/crash.
4. **Dùng chung `TableRuleForm` và `TableNav` trong popup `Sửa tài khoản → Phân quyền riêng` (`user-table.tsx` / `user-permission-panel.tsx`):** nâng cấp giao diện segmented 1 chạm và màu mức quyền không làm vỡ chế độ `draft` (lưu gom ở cuối popup Sửa tài khoản).
5. **Màn hình điện thoại `390px`:** 28 bảng ở cột trái phải gập thành 1 ô chọn `Select` trên cùng (không chiếm nửa màn hình đẩy form chỉnh xuống dưới), các segmented 3–4 mức không bị vỡ dòng hay tràn ngang.

---

### Task 1: Chuẩn hoá hệ màu mức quyền, `Segmented` trung tính & `TableNav` có tìm nhanh (`table-nav.tsx`)

**Files:**
- Modify: `src/modules/users/ui/table-nav.tsx`
- Modify: `src/modules/users/ui/role-dialog.tsx`
- Test: `tests/unit/users-advanced-permissions.test.ts`

**Interfaces:**
- Produces (exported from `src/modules/users/ui/table-nav.tsx`):
  - `LevelMark({ level, label })`: **loại bỏ hoàn toàn `text-orange-700` và `text-indigo-700`**; dùng thang màu nhất quán `framed-sheet` + thương hiệu Siris:
    - `none` / `hidden`: `text-muted-foreground`
    - `view`: chip nhạt trung tính `border border-border/80 bg-muted/60 text-foreground/80` (hoặc chữ `text-foreground/75 font-medium`)
    - `edit`: chip nhạt thương hiệu `border border-primary/25 bg-primary/10 text-primary font-medium`
    - `manage`: chip đậm mực `border border-foreground/15 bg-foreground text-background font-medium` (hiếm, nổi rõ mà không vi phạm bảng màu!)
  - `Segmented<T>({ label, value, options, onChange, size? })`: đổi nền rãnh sang `bg-muted/80 p-0.5 rounded-lg border border-border/60`, mục đang chọn dùng **`bg-card text-foreground font-semibold shadow-xs`** (KHÔNG tô xanh đặc `bg-primary` lên chrome lọc!).
  - `TableNav({ tableKey, onPick, levelOf, isOwn, className })`:
    - Thêm dòng tóm tắt định lượng ở đầu: **`{openCount}/{TABLES.length} bảng được mở`** (`tabular-nums`, tính từ `levels`).
    - Thêm **ô tìm nhanh bảng** (`h-8 text-[13px]`, tìm không dấu theo tên bảng/nhóm) khi dùng trên desktop.
    - Hàng đang chọn dùng **`bg-muted font-semibold text-foreground`** (bỏ vạch xanh trái `shadow-[inset_3px_0_0_var(--primary)]` và bỏ nền xanh chói `bg-primary/15`).
    - Dưới `lg` (mobile): cung cấp thêm (hoặc tích hợp) 1 **`<Select>` chọn bảng** gọn `h-10` để không bắt người dùng cuộn qua 28 dòng danh sách trên điện thoại.
- `RoleDialog` (`src/modules/users/ui/role-dialog.tsx`):
  - Đổi `size="xl"` → `size="sm"` (vì form chỉ có 1 ô tên vai trò).
  - Bỏ câu cũ *"ở Người dùng → Phân quyền nâng cao"*.
  - Thêm callback tuỳ chọn `onCreated?: (roleId: string) => void` (nếu `createRoleAction` trả về `id` thì tự chọn ngay vai trò vừa tạo!).

- [ ] **Step 1: Kiểm tra giá trị trả về của `createRoleAction` trong `src/modules/users/server/roles/actions.ts`**

Nếu `createRoleAction` đã trả `{ id }` thì dùng trực tiếp; nếu chưa, trả `{ id }` để tạo xong vai trò tự động chọn ngay vai trò mới trên thanh chọn.

- [ ] **Step 2: Cập nhật `src/modules/users/ui/table-nav.tsx` theo đúng bảng màu `framed-sheet` & thêm tìm nhanh + bộ đếm + chế độ mobile**

Thực hiện đúng các quy chuẩn trong Interfaces ở trên (không dùng `indigo`, `orange`, không tô `bg-primary` cho `Segmented`).

- [ ] **Step 3: Làm gọn `src/modules/users/ui/role-dialog.tsx` (`size="sm"`, bỏ dòng chữ đường dẫn cũ, gọi `onCreated`)**

- [ ] **Step 4: Chạy `npm run typecheck` và unit test users**

Run: `npm run typecheck && npx vitest run tests/unit/users-advanced-permissions.test.ts`
Expected: PASS.

---

### Task 2: Nâng cấp `TableRuleForm` — Chọn 1 chạm cho Quyền bảng & Quyền cột (giữ nguyên tương thích chế độ `draft`)

**Files:**
- Modify: `src/modules/users/ui/table-rule-form.tsx`
- Modify: `src/modules/users/ui/user-permission-panel.tsx`

**Interfaces:**
- Consumes: `Segmented`, `LevelMark` từ `./table-nav`, `ENFORCED_RULES` từ `@/domain/table-rules`
- Produces:
  - `TableRuleForm`: giữ nguyên toàn bộ props (`owner`, `table`, `initial`, `saved`, `previewUserId`, `draft`) để hoạt động trơn tru ở cả tab `Vai trò & Phân quyền` lẫn popup `Sửa tài khoản → Phân quyền riêng`.
  - **Thiết kế lại bố cục form theo `app-screens.md` §8.2 (1px rules, 0 văn bản hướng dẫn thừa, 1 chạm đổi mức):**
    - Bỏ đoạn văn dài 3 dòng mở đầu; thay bằng **1 dòng ngữ cảnh siêu gọn** (vd. `Chỉnh riêng · thay cho vai trò` kèm nút chữ `Đặt lại theo vai trò` ở góc phải, hoặc `Đang kế thừa từ vai trò`).
    - **Khối 1 — Quyền bảng:** 4 mức (`Không truy cập · Chỉ xem · Được sửa · Quản trị`) hiển thị bằng **`Segmented` 1 chạm** trên desktop (tự chuyển thành `OptionSelect` trên mobile dưới `sm` để không chật).
    - **Khối 2 — Quyền dòng** *(chỉ hiện khi bảng có ít nhất 1 chốt dòng hiệu lực, ngăn bằng `border-t border-border/60 pt-4`)*: các checkbox (`Thêm dòng mới`, `Xoá dòng`, `Gồm dòng nội bộ`) + 2 dropdown phạm vi (`Dòng được sửa`, `Dòng được xem`, cùng chiều cao `h-9`).
    - **Khối 3 — Quyền cột chức năng** *(chỉ hiện khi `enforced.fields.length > 0`, ngăn bằng `border-t border-border/60 pt-4`)*: mỗi cột là 1 hàng sạch `border-b border-border/50 py-2.5` (nhãn trái, `Segmented` 3 mức gọn `Ẩn · Xem · Sửa` hoặc 2 mức `Xem · Sửa` cho cột `editOnly` bên phải — 1 click đổi ngay; tự chuyển `OptionSelect` dưới `sm`).
    - **Thanh chốt dưới cùng** *(khi không ở chế độ `draft`)*: ngăn bằng `border-t border-border/60 pt-4`, hiện 1 nút chính **`Lưu quy tắc`** + nút phụ **`Lưu & Xem thử`** (nếu có `previewUserId`) + trạng thái `Đã lưu` / lỗi ngay cùng hàng.

- [ ] **Step 1: Tái cấu trúc `src/modules/users/ui/table-rule-form.tsx` theo thiết kế 3 khối 1 chạm ở trên**

Đảm bảo cả chế độ lưu trực tiếp (`owner`) lẫn chế độ gom nháp (`draft` trong `UserForm` popup) hoạt động chính xác 100%, không mất bất kỳ logic `normalizeRule` hay `ENFORCED_RULES` nào.

- [ ] **Step 2: Đồng bộ `UserRuleSection` trong `src/modules/users/ui/user-permission-panel.tsx`**

Gọn lại phần đầu mục (`Tên bảng` + chip `Chỉnh riêng` nếu `isOwn` + nút `Đặt lại theo vai trò` gọn góc phải), bỏ khung lặp thừa.

- [ ] **Step 3: Chạy `npm run typecheck` và test quyền bảng**

Run: `npm run typecheck && npx vitest run tests/integration/role-table-permissions.test.ts`
Expected: PASS.

---

### Task 3: Gom tab `Vai trò` vào `Vai trò & Phân quyền` (`users/page.tsx` + `advanced-permissions.tsx`, xoá `role-table.tsx`)

**Files:**
- Modify: `src/app/(app)/users/page.tsx`
- Modify: `src/modules/users/ui/advanced-permissions.tsx`
- Modify: `src/modules/users/ui.ts` (bỏ export `RoleTable`)
- Delete: `src/modules/users/ui/role-table.tsx`
- Modify: `tests/unit/components/nav.test.ts` (nếu có nhắc tab `roles`)
- Test: `tests/integration/users.test.ts` & `tests/integration/roles.test.ts`

**Interfaces:**
- Consumes: `RoleDialog`, `deleteRoleAction`, `TableNav`, `TableRuleForm`, `UserRuleSection`, `ConfirmDialog`
- Produces:
  - **`src/app/(app)/users/page.tsx`:**
    - `SectionHead` chỉ còn đúng **2 tab**:
      1. **`Tài khoản`** (`/users`)
      2. **`Vai trò & Phân quyền`** (`/users?tab=permissions`)
    - Hỗ trợ đầy đủ link cũ: `tab === 'roles' || tab === 'permissions' || tab === 'advanced-permissions'` đều mở tab **`Vai trò & Phân quyền`** (với người không phải Admin có quyền `users:view`, vẫn mở được ở chế độ chỉ-xem `canEdit={false}`!).
    - Chỉ tải `rules`, `userRules`, `workflows` khi `ctx.isAdmin`; người `users:view` xem quyền hiệu lực suy từ `roles` & `users` không bị lỗi `NotFoundError`.
  - **`src/modules/users/ui/advanced-permissions.tsx`:**
    - Thêm prop `canEdit: boolean` (Admin = `true`, `users:view` = `false`).
    - **1 thanh điều khiển hợp nhất trên 1 hàng (`flex flex-wrap items-center gap-2`, mọi control cao `36px`):**
      - Trái: `Segmented` **`Theo vai trò | Theo nhân viên`** + `Select` chọn vai trò *(hiện kèm số thành viên: `Lễ tân · 4 người`)* hoặc nhân viên *(hiện kèm số cơ sở)*.
      - Giữa (theo ngữ cảnh đối tượng):
        - Khi `mode === 'role' && canEdit`: nút chính **`Thêm vai trò`** (`size="sm"`) + với vai trò thường (`!role.isSystem`): 2 nút phụ gọn **`Đổi tên`** và **`Xoá`** (`ConfirmDialog` nêu rõ số thành viên đang gán; xoá xong chuyển `roleId` sang vai trò kế tiếp).
        - Khi `mode === 'user'`: tóm tắt vai trò + số bảng chỉnh riêng (nếu > 0) + nút outline **`Xem thử`** (Sandbox).
      - Phải (`ml-auto`): `Segmented` **`Chi tiết | Ma trận`**.
    - **Mặt phẳng làm việc thống nhất (Chế độ `Chi tiết`):**
      - 1 khung trắng lớn duy nhất `rounded-2xl border border-border/80 bg-card overflow-hidden` chia 2 cột trên desktop `lg:grid-cols-[16.5rem_minmax(0,1fr)]` bằng **1 đường kẻ dọc `lg:border-r border-border/70`** (không 2 card rời rạc + không viền dày!).
      - Cột trái: `TableNav` phẳng (không viền card lồng trong card!), sticky trong khung.
      - Cột phải: form chỉnh quyền 3 tầng (khi `canEdit` & không phải Admin/hệ thống) hoặc `<Detail />` chỉ-xem gọn gàng; bên dưới cùng (khi có `workflows` và bảng có `workflowPoints`) hiện `TableWorkflows` ngăn bằng đường kẻ ngang sạch.
    - **Chế độ `Ma trận`:**
      - Giữ 1 khung phẳng duy nhất, thêm hàng phân nhóm mục menu (`Hôm nay`, `Phòng`, `Khách thuê`, `Vận hành`, `Tài chính`, `Nhân sự`, `Quản trị`) mảnh 12px `text-muted-foreground` trên nền `bg-muted/35`, bỏ hoàn toàn viền nặng, hover ô hiện ring nhẹ 1px, bấm ô mở thẳng bảng đó ở `Chi tiết`.

- [ ] **Step 1: Cập nhật `src/app/(app)/users/page.tsx` về đúng 2 tab & hỗ trợ `canEdit={ctx.isAdmin}` cho cả link cũ `?tab=roles`**

- [ ] **Step 2: Thiết kế lại `src/modules/users/ui/advanced-permissions.tsx` hợp nhất CRUD vai trò + khung 2 cột phẳng `framed-sheet` + Ma trận phân nhóm**

- [ ] **Step 3: Xoá `src/modules/users/ui/role-table.tsx` và gỡ export khỏi `src/modules/users/ui.ts` (kiểm grep không còn import nào trỏ tới `RoleTable`)**

Run: `grep -rn "RoleTable\|role-table" src/ tests/`
Expected: 0 kết quả trong `src/` (cập nhật test nếu có).

- [ ] **Step 4: Chạy `typecheck`, `lint`, `format:check` và toàn bộ test của module `users`**

Run: `npm run typecheck && npm run lint && npm run format:check && npx vitest run tests/integration/users.test.ts tests/integration/roles.test.ts tests/integration/role-table-permissions.test.ts tests/unit/users-advanced-permissions.test.ts tests/unit/components/nav.test.ts`
Expected: PASS 100%.

---

### Task 4: Kiểm định thị giác thực tế trên trình duyệt theo `design-taste-frontend` (1440px · 768px · 390px)

**Files:**
- Modify: `docs/architecture.md` (cập nhật mục `/users` từ 3 tab → 2 tab `Tài khoản · Vai trò & Phân quyền`)

- [ ] **Step 1: Kiểm tra trực tiếp trên trình duyệt (Desktop 1440px, Tablet 768px, Mobile 390px)**

Mở `/users`, `/users?tab=permissions`, `/users?tab=roles` (redirect/tương thích), chế độ `Theo vai trò`, chế độ `Theo nhân viên`, chế độ `Ma trận`, và popup `Sửa tài khoản → Phân quyền riêng`:
- Kiểm tra không còn màu `indigo`/`orange` chói, chỉ tối đa 1 nút primary xanh đặc trên màn hình.
- Kiểm tra nút `Thêm vai trò`, `Đổi tên`, `Xoá` hoạt động mượt ngay trong tab `Vai trò & Phân quyền`.
- Kiểm tra bấm 1 chạm đổi Quyền bảng & Quyền cột lưu thành công, badge `Chỉnh riêng` & nút `Đặt lại theo vai trò` hiển thị rõ.
- Kiểm tra tại 390px: không tràn ngang, chọn bảng gập thành 1 `Select` gọn ở đầu, form chỉnh nằm ngay màn hình đầu tiên.

- [ ] **Step 2: Chạy `npm run build` xác nhận bản build production sạch**

Run: `npm run build`
Expected: PASS.
