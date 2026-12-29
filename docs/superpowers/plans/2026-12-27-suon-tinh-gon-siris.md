# Kế hoạch xây dựng "Sườn Tinh Gọn" cho Siris PMS (Lean Lark Core)

**Ngày chốt:** 27/12/2026  
**Trạng thái:** xong Bước 1 và 2, chưa commit (27/12/2026).  
**Định hướng:** Phù hợp đúng quy mô công ty nhỏ — **gọn, nhanh, nhẹ CPU Vercel, dễ dùng ngay cho nhân viên, tuyệt đối không chắp vá và không vẽ thừa**. Xây dựng **1 bộ Sườn Tinh Gọn gồm 3 trụ cột** trước, sau đó chuyển toàn bộ các tính năng lên sườn này và **xoá sạch** các lớp code cũ đang chồng chéo.

---

## 1. Toàn cảnh Cái Sườn Tinh Gọn (3 Trụ cột — 0 chồng chéo)

```text
┌─────────────────────────────────────────────────────────────────────────────┐
│ TRỤ CỘT 1 · TABLE REGISTRY DUY NHẤT (src/core/table-registry.ts)            │
│ Khai báo 1 nơi cho 27 Menu: Tên, URL, Bảng DB vật lý, Cột chức năng,        │
│ và các Nút hành động có thể gắn duyệt.                                      │
└───────────────────────────────┬─────────────────────────────────────────────┘
                                │
        ┌───────────────────────┴───────────────────────┐
        ▼                                               ▼
┌───────────────────────────────────────┐ ┌───────────────────────────────────────┐
│ TRỤ CỘT 2 · PHÂN QUYỀN 3 TẦNG (WHO)   │ │ TRỤ CỘT 3 · WORKFLOW DUYỆT (WHEN)     │
│ role_table_permissions                │ │ workflow_rules + record_approvals     │
│ role_field_permissions                │ │                                       │
│                                       │ │ • Gắn tự do vào từng Menu & Nút       │
│ • Bảng: Không / Xem / Sửa / Quản trị  │ │ • 2 kiểu hiệu lực:                    │
│ • Dòng: Cơ sở / Tất cả / Của tôi      │ │   1) enter_table: Duyệt xong mới vào  │
│         + Thêm dòng / Xoá dòng        │ │   2) unlock_action: Duyệt xong mở nút │
│ • Cột & Nút: Ẩn / Chỉ xem / Được sửa  │ │ • Điều kiện gọn: Tiền + Cơ sở + Loại  │
│                                       │ │ • 1–3 bước duyệt nối tiếp theo Vai trò│
│ (Xoá hẳn lớp 68 mã quyền lẻ cũ &      │ │ • 1 bộ Telegram duy nhất (wf:a / wf:r)│
│  dẹp sạch mọi ô khoá xám "chưa dùng") │ │   tự đóng nút & nhắc người bước sau   │
└───────────────────────────────────────┘ └───────────────────────────────────────┘
```

### Những thứ CẮT BỎ để giữ hệ thống tinh gọn & nhẹ CPU
- **Không** làm trình tự sửa đè cột bất kỳ (`update_field`) hay bắt sự kiện mọi cột thay đổi (`on_field_change`) để bảo vệ tuyệt đối logic kế toán/sổ quỹ/lương.
- **Không** tạo bảng `workflow_runs` nặng nề (dùng chính `record_approvals` + `audit_logs` hiện có là đủ 100% Timeline lịch sử và truy lỗi).
- **Không** giữ song song cơ chế cũ: chuyển xong là **xoá sạch** 5 file `approval-feed.ts`, 4 bộ callback Telegram cũ (`pr:`, `ac:`, `ad:`, `po:`), `approval_rules` cố định 5 cổng, cài đặt người duyệt lẻ ở `/settings`, và lớp 68 mã quyền chuỗi cũ.

---

## 2. Thiết kế chi tiết 3 Trụ cột

### 2.1. Trụ cột 1 — `TableRegistry` (`src/core/table-registry.ts`)
Mỗi Menu chỉ khai báo **1 lần duy nhất** tại đây (thay cho 5 nơi rời rạc hiện tại là `nav.ts`, `advanced-permissions.ts`, `table-rules.ts`, `approval-rules.ts`, `dev-tables.ts`):

```ts
export type TableDef = {
  key: string                 // vd. 'payment_requests', 'purchases', 'invoices'
  label: string               // vd. 'Đề nghị chi'
  section: NavSection         // nhóm menu trong 8 nhóm
  href: string                // '/payments'
  devTables: string[]         // bảng vật lý cho /dev/tables
  rowModel: 'facility' | 'shared' | 'people' | 'own' | 'global'
  supportsDelete?: boolean
  supportsInternal?: boolean  // riêng Đề nghị chi
  /** Chỉ khai báo những Cột/Nút THỰC SỰ có kiểm quyền riêng trên code (0 ô xám giả). */
  fields: {
    key: string               // vd. 'bank_account', 'pay', 'collect', 'identity'
    label: string             // vd. 'Số tài khoản người nhận', 'Xác nhận đã chi'
    kind: 'data' | 'action'   // cột dữ liệu nhạy cảm hay nút thao tác
  }[]
  /** Các điểm trên Menu này cho phép Admin tự gắn Quy tắc Duyệt. */
  workflowPoints: {
    actionKey: string         // vd. 'create', 'pay', 'collect', 'spend', 'receive', 'terminate'
    label: string             // vd. 'Tạo lô mua', 'Xác nhận đã chi', 'Thu tiền'
    effect: 'enter_table' | 'unlock_action'
    hasAmount?: boolean       // có số tiền để lọc ngưỡng ≥ X ₫
    nextActorField?: string   // fieldKey của người làm bước sau (để báo Telegram khi duyệt xong)
  }[]
}
```

---

### 2.2. Trụ cột 2 — Phân quyền 3 tầng chạy thật 100% (`src/core/permissions.ts`)
- **Đọc thẳng** `role_table_permissions` + `role_field_permissions` vào `AccessContext` lúc đăng nhập (chỉ ~30 dòng cấu hình nhỏ, cực nhẹ CPU).
- **Quy tắc gộp nhiều Vai trò:** Nhân viên có nhiều vai trò thì lấy **mức cao nhất** trên từng Bảng, Phạm vi dòng và Cột/Nút.
- **4 hàm kiểm quyền duy nhất toàn dự án:**
  1. `canOpen(ctx, tableKey)` — ẩn/hiện Menu & chặn vào trang.
  2. `canEditTable(ctx, tableKey, facilityId?)` / `canDeleteRow(ctx, tableKey, facilityId?)` — kiểm quyền thêm/sửa/xoá theo phạm vi cơ sở (`facilities` hoặc `all_facilities`).
  3. `canSeeField(ctx, tableKey, fieldKey)` — ẩn/che các cột nhạy cảm (CCCD/Passport, STK ngân hàng, mức lương, số dư quỹ).
  4. `canRunAction(ctx, tableKey, actionKey, facilityId?)` — kiểm **AI có quyền bấm nút** (vd. Kế toán có quyền bấm `pay` trên `payment_requests`).
- **Liên kết chéo bảng (Bảng A link sang Bảng B không có quyền):**
  - Dữ liệu nền (`Cơ sở`, `Phòng`, tên `Nhân viên`): vẫn hiện tên/mã tối thiểu trong phạm vi cơ sở để chọn được, nhưng không mở được trang Bảng B.
  - Dữ liệu nhạy cảm/tuỳ chọn (`Khách hàng`, `Liên hệ`, `Tài sản`, `Ví`): tự ẩn bộ chọn hoặc che thông tin nhạy cảm.
  - Trên màn cấu hình Vai trò: tự hiện dòng nhắc nếu bật sửa bảng con mà tắt hoàn toàn bảng cha bắt buộc (vd. bật sửa `Hợp đồng` nhưng tắt `Khách hàng`).

---

### 2.3. Trụ cột 3 — Workflow Duyệt & Telegram (`src/core/workflows/`)

#### A. Chỉ 2 bảng DB gọn sạch
1. **`workflow_rules` (Quy tắc duyệt gắn vào Menu):**
   - `id` (`uuid PK`)
   - `table_key` (`text NOT NULL`) + `action_key` (`text NOT NULL`)
   - `effect_type` (`'enter_table' | 'unlock_action'`)
   - `step_order` (`int NOT NULL default 1` — hỗ trợ 1, 2 hoặc 3 bước duyệt nối tiếp)
   - `step_name` (`text NOT NULL` — vd. *"Quản lý duyệt"*, *"Giám đốc duyệt khoản lớn"*)
   - `enabled` (`boolean NOT NULL default true`)
   - **Bộ điều kiện gọn thực dụng (4 tiêu chí hay dùng nhất của công ty nhỏ):**
     - `min_amount` (`bigint NOT NULL default 0` — `0` = mọi mức tiền; `> 0` = chỉ duyệt khi `≥ min_amount`)
     - `facility_ids` (`uuid[] NOT NULL default '{}'` — rỗng = áp dụng mọi cơ sở; có chọn = chỉ áp dụng các toà đó)
     - `only_non_internal` (`boolean NOT NULL default false` — tuỳ chọn bỏ qua/chỉ áp cho phiếu nội bộ)
     - `bypass_for_approvers` (`boolean NOT NULL default false` — người tạo chính là người duyệt bước này thì tự qua)
   - **Ai duyệt:** `approver_role_ids` (`uuid[]`) + `approver_user_ids` (`uuid[]`) *(lọc tự động theo người có phạm vi phụ trách cơ sở của dòng đó nếu cần)*
   - **Telegram:**
     - `notify_approvers` (`boolean default true`) — gửi tin kèm nút `[✅ Duyệt] [❌ Từ chối] [Mở đơn]`
     - `notify_next_actor` (`boolean default false`) — khi xong bước cuối, tự nhắn báo người có quyền bấm nút bước sau (vd. nhắc Kế toán vào bấm Chi)
     - `telegram_group_id` (`uuid NULL`) + `telegram_template` (`text default ''` — để trống dùng mẫu chuẩn, hoặc tự gõ kèm `{{tieu_de}}`, `{{so_tien}}`, `{{co_so}}`, `{{nguoi_gui}}`)

2. **`record_approvals` (Kho dấu tick dùng chung cho MỌI Menu):**
   - `id` (`uuid PK`)
   - `table_key`, `action_key`, `effect_type`
   - `record_id` (`uuid NULL` — `NULL` khi `enter_table` chưa vào bảng; điền sau khi duyệt xong và ghi vào bảng)
   - `facility_id` (`uuid NULL`), `amount` (`bigint NULL`)
   - `rule_id` (`uuid FK`), `step_order` (`int`), `step_name` (`text`)
   - `title` (`text`), `code` (`text default ''`), `summary` (`jsonb` — cặp nhãn/giá trị để hiện ngay trên `/approvals` & Telegram không cần JOIN nhiều bảng)
   - `payload` (`jsonb NULL` — dữ liệu form đã kiểm hợp lệ chờ ghi vào bảng cho kiểu `enter_table`)
   - `status` (`'pending' | 'approved' | 'rejected' | 'cancelled'`)
   - `requester_id`, `created_at`, `decided_by`, `decided_at`, `reject_reason`
   - `telegram_messages` (`jsonb default '[]'`)

#### B. Luồng chạy của 2 kiểu hiệu lực
1. **Kiểu `enter_table` (*Duyệt xong mới vào bảng* — vd. Sửa chấm công, Ứng lương, Chi lẻ Quỹ tiền mặt ≥ X ₫, Tạo lô mua hàng, Điều chỉnh hoá đơn):**
   - Nhân viên gửi form → kiểm điều kiện `workflow_rules`:
     - Không khớp quy tắc nào → **ghi thẳng vào bảng đích ngay**.
     - Khớp quy tắc → lưu vào `record_approvals` (`status = 'pending'`, `payload`), **bảng đích chưa có dòng này**, gửi Telegram cho người duyệt Bước #1.
   - Người duyệt Bước #1 bấm `Duyệt`:
     - Nếu còn Bước #2 khớp điều kiện → đóng tin Bước #1, tạo dòng `pending` Bước #2 & nhắn người duyệt Bước #2.
     - Nếu hết bước → gọi **Handler chuẩn của module** ghi dòng thật vào bảng đích trong cùng transaction + lưu `record_id` + ghi `audit_logs` + báo Telegram cho người gửi.
2. **Kiểu `unlock_action` (*Duyệt xong mới hiện & mở khoá nút bước sau* — vd. Nút `Xác nhận đã chi` ở Đề nghị chi, `Thu tiền` ở Hoá đơn, `Chi tiền` / `Nhập kho` ở Mua hàng, `Thanh lý` ở Hợp đồng/Tài sản, `Chốt kỳ` ở Lương):**
   - Dòng tạo vào bảng bình thường; nếu khớp quy tắc của nút `action_key` thì sinh dòng `pending` Bước #1 trong `record_approvals`.
   - **Trên giao diện bảng/chi tiết:** Nút bước sau chỉ hiện khi `canRunAction(...) && gateState === 'unlocked'`. Khi còn `pending`, chỗ nút đó hiện nhãn rõ: `⏳ Chờ Quản lý duyệt` (bấm vào xem được ai đang giữ bước duyệt).
   - **Khi duyệt xong bước cuối:** `gateState` thành `'unlocked'` → **nút bước sau tự động hiện ra** cho người có quyền bấm + tự nhắn Telegram báo cho người đó (nếu bật `notify_next_actor`).

---

## 3. Ba màn hình giao diện trực quan (Nhân viên & Admin dùng được ngay)

1. **Tab `Quy trình (Workflow)` (`/workflows` — Admin):**
   - Hiển thị toàn bộ quy trình đang có theo từng Menu dưới dạng chuỗi mắt xích dễ hiểu:
     `[Đề nghị chi] Lập phiếu ──► [Bước 1: Quản lý · Mọi khoản] ──► [Bước 2: Giám đốc · ≥ 10tr] ──► Mở nút [Xác nhận đã chi] (Kế toán)`
   - Bấm **`[+ Thêm quy tắc duyệt]`**: Chọn Menu → Chọn *Vào bảng* hay *Mở khoá nút nào* → Chọn Điều kiện (Mức tiền, Cơ sở) → Chọn Vai trò/Người duyệt → Bật/tắt Telegram.
2. **Phân quyền nâng cao (`/users` — Admin):**
   - Chỉnh *Bảng · Dòng · Cột & Nút* sạch sẽ (0 ô xám giả); cuối mỗi Menu hiện luôn các bước duyệt đang gắn trên Menu đó để tiện đối chiếu.
   - Giữ sẵn `Lưu & Xem thử` + `Soi quyền` để Admin kiểm tra giao diện thật của nhân viên trước khi bàn giao.
3. **Hộp thư `Duyệt` (`/approvals` — Mọi nhân viên):**
   - Thuần duyệt, đọc từ **1 bảng `record_approvals` duy nhất**.
   - 5 góc nhìn rõ ràng (`Cần tôi duyệt` · `Bị từ chối` · `Tôi đã gửi` · `Đang chờ người khác` · `Lịch sử`), bấm dòng mở popup xem chi tiết + **Timeline tiến độ từng bước** + bấm `Duyệt / Từ chối / Rút đơn` tại chỗ.

---

## 4. Danh mục điểm gắn duyệt mở sẵn trên Sườn

| Menu (`table_key`) | Kiểu `Duyệt xong mới vào bảng` (`enter_table`) | Kiểu `Duyệt xong mở khoá nút` (`unlock_action`) |
|---|---|---|
| **Đề nghị chi** (`payment_requests`) | — *(phiếu vào bảng ở trạng thái chờ)* | Mở nút **`Xác nhận đã chi`** (`pay`) |
| **Mua hàng** (`purchases`) | **`Tạo lô mua mới`** (`create`) | Mở nút **`Đặt cọc / Chi tiền`** (`spend`) · **`Nhập kho`** (`receive`) |
| **Hoá đơn** (`invoices`) | **`Thêm khoản điều chỉnh / giảm giá`** (`adjust`) | Mở nút **`Gửi khách & Thu tiền`** (`collect`) |
| **Hợp đồng** (`contracts`) | — | Mở nút **`Thanh lý / Huỷ cọc`** (`terminate`) |
| **Tài sản** (`assets`) | — | Mở nút **`Thanh lý / Báo hỏng mất`** (`dispose`) |
| **Quỹ tiền mặt** (`operating_cash`) | **`Ghi khoản chi tiền mặt`** (`spend_cash`) | — |
| **Lịch & công** (`hr_timesheet`) | **`Áp đơn sửa công vào Bảng công`** (`correction`) | — |
| **Lương** (`hr_payroll`) | **`Tạo khoản Ứng lương`** (`create_advance`) | Mở nút **`Chi ứng`** (`pay_advance`) · **`Chốt kỳ lương`** (`finalize`) |

*(Cần thêm nút nào khác về sau chỉ khai báo thêm 1 dòng trong `TableRegistry` + đặt 1 dòng `assertWorkflowUnlocked` ở nút đó, không bao giờ phải sửa schema DB).*

---

## 5. Lộ trình thực hiện 5 Bước (Gọn, cuốn chiếu, xoá sạch code cũ)

- [x] **Bước 1 · Chốt nhánh sạch & Dựng `TableRegistry` + Schema 2 bảng (`workflow_rules`, `record_approvals`):**
  - Chốt điểm bắt đầu sạch (commit hoặc nhánh mới), tạo `src/core/table-registry.ts`, `src/db/schema/workflows.ts` và migration chuyển 1–1 cấu hình duyệt hiện có.
  - Viết logic thuần `src/core/workflow-rules.ts` (đánh giá điều kiện tiền/cơ sở/nội bộ, chuỗi bước 1→N, miễn duyệt) + unit test.
- [x] **Bước 2 · Dựng Lõi Thực thi (`enter_table` + `unlock_action`) + 1 Bộ Telegram `wf:` + Hộp thư `/approvals` mới:**
  - Viết `src/core/workflows/service.ts` & `telegram.ts` (1 prefix callback `wf:a:` / `wf:r:` duy nhất).
  - Chuyển trang `/approvals` đọc từ `record_approvals`, có Timeline bước duyệt trong popup.
- [x] **Bước 3 · Dựng Giao diện `/workflows` & Đồng bộ Phân quyền 3 tầng sạch:**
  - Tạo màn hình `/workflows` (sơ đồ chuỗi mắt xích + hộp thoại thêm/sửa/xoá bước duyệt) và nhúng khối xem/thêm nhanh ngay dưới mỗi Menu trong Phân quyền nâng cao.
  - Dọn sạch các ô khoá xám *"chưa áp dụng"* trong Phân quyền nâng cao, chuẩn hoá các hàm `canOpen / canEditTable / canSeeField / canRunAction`.
- [x] **Bước 4 · Cắm toàn bộ 8 Menu lên Sườn:**
  - Nhóm 1 (đang có duyệt sẵn): `Đề nghị chi`, `Sửa chấm công`, `Ứng lương`, `Hoá đơn`, `Mua hàng`.
  - Nhóm 2 (mở mới): `Hợp đồng` (Thanh lý), `Tài sản` (Thanh lý), `Quỹ tiền mặt` (Chi tiền mặt ≥ mức).
- [x] **Bước 5 · Dọn rác triệt để & Kiểm định toàn bộ:**
  - **Xoá sạch:** 5 file `approval-feed.ts` cũ, 4 bộ gửi/nhận nút Telegram cũ, bảng/file `approval_rules` tạm, cài đặt người duyệt lẻ ở `/settings`, các cột duyệt lẻ trên `purchases`, và thu hồi các mã `*_approve` cũ.
  - Cập nhật & chạy full bộ test tích hợp + `typecheck` + `lint` + `build` đảm bảo xanh 100% và nhẹ CPU Vercel.

---

## 6. Quyết định khi làm Bước 1

- Điểm gắn duyệt dùng mã mục menu (`purchasing`, không phải `purchases`).
- Quy tắc cũ chuyển sang: Đề nghị chi → `pay`; Sửa công → `correction`; Ứng lương → `create_advance`; Hoá đơn → `collect`; Mua hàng → `spend` và `receive`.
- Đơn không gắn cơ sở không khớp quy tắc giới hạn theo cơ sở. Không biết số tiền thì coi như đạt ngưỡng.
- Đơn đã rút không khoá nút.
- Menu và trang dữ liệu dev đã đọc từ registry. Bảng quyền còn khai riêng phạm vi dòng và cột, gộp ở Bước 3; test giữ hai bên khớp.
- Chưa commit điểm bắt đầu: cần người dùng cho phép.

## 7. Quyết định khi làm Bước 2

- Lõi thực thi và Telegram ở `modules/platform/server/workflows/`, không ở `src/core/workflows/`: chúng cần DB và Telegram, `src/core` chỉ chứa khai báo và luật thuần.
- Trang Duyệt đọc cả hai nguồn (mục riêng cũ và `record_approvals`) tới khi Bước 4 cắm xong từng menu, để không trống hộp thư.
- `record_approvals` thêm hai cột: `request_id` (gộp các bước của một lần gửi) và `internal` (đơn nội bộ).
- Đơn bị từ chối của sườn mới nằm ở `Lịch sử`; nút sửa và gửi lại làm khi cắm từng menu.
- Đơn nội bộ không đăng vào nhóm Telegram.

## 8. Quyết định khi làm Bước 3

- Theo yêu cầu "xoá hẳn mã cũ": bỏ bảng `user_permissions` và cột `roles.permissions` (0137 chuyển dữ liệu sang bảng quyền, 0138 xoá). Quyền cấp riêng của một người thành một vai trò "Riêng: <tên>".
- Khoá quyền mới trùng mã bảng (`customers`, `payment_requests.pay`, `customers:view`).
- Quỹ kế toán có quyền riêng `finance_cash`, không còn đi theo quyền Chi tiền. Người đang có Chi tiền được cấp sẵn khi chuyển; vai trò mới phải tick riêng. Chi phiếu vẫn chỉ cần Chi tiền.
- Vai trò còn người mang thì không xoá được.
- Bỏ test của phần đã xoá: chuyển quyền lẻ sang vai trò, ràng buộc CHECK mã quyền, danh mục quyền cũ.
- Chưa đổi tên hàm kiểm quyền sang `canOpen / canEditTable / canSeeField / canRunAction`: vẫn là `can / canView / canDelete / assertColumn`. Đổi tên thuần, không đổi hành vi, làm sau nếu cần.
- Màn `/workflows` chỉ quản trị viên mở. Quy tắc lưu ở đó chưa chặn gì cho tới Bước 4.

## 9. Bước 4, phần 1 (28/12/2026)

- Đã cắm: **Hợp đồng** (thanh lý, huỷ cọc), **Tài sản** (thanh lý, báo hỏng mất, thay thế), **Quỹ tiền mặt** (chi tiền mặt, chi do nhân viên ứng).
- Chưa cắm: Đề nghị chi, Sửa chấm công, Ứng lương, Hoá đơn, Mua hàng.
- Nút cần duyệt: bấm lần đầu thì gửi đơn và báo "Đã gửi duyệt"; duyệt xong bấm lại mới thực hiện. Đổi nội dung hoặc tăng tiền thì duyệt lại.
- Một lần duyệt chưa bị "dùng hết": cùng bản ghi, cùng nội dung thì qua tiếp.
- Sửa một khoản chi lên mức phải duyệt thì bị chặn: xoá rồi ghi lại.
- Sửa lỗi sườn: gửi lại thì bỏ cả lần bị từ chối cũ; popup đơn có ảnh và liên kết bản ghi gốc; không đăng ký riêng thì nhắc người có quyền làm bước sau.
- Để Bước 5: gộp khai báo `fields` về một nguồn; gộp chuỗi migration 0130–0138 chưa phát hành.

## 10. Bước 4, phần 2 (28/12/2026)

- Đã cắm nốt: **Sửa chấm công**, **Ứng lương**, **Hoá đơn**, **Mua hàng**, **Đề nghị chi**. Đủ 8 menu.
- Đơn gửi trước khi cắm vẫn duyệt theo quyền cũ, tới Bước 5.
- Đề nghị chi giữ tin Telegram riêng (mẫu, ảnh chứng từ, gửi lại); người nhận, nhóm và công tắc tin lấy theo quy trình.
- Đề nghị chi, Ứng lương, lô mua hiện ở trang Duyệt bằng mục riêng (đủ thông tin và người xem hơn), không lặp mục của sườn.
- Hoá đơn và lô mua (bước nhập kho): người duyệt bấm là duyệt luôn; người khác bấm thì gửi đơn.
- Lô mua gửi duyệt ngay lúc tạo ở bước chi; một lần duyệt mở cả chi tiền lẫn nhập kho.
- Tin Telegram kèm ảnh được giữ cho đơn có ảnh.
- Bốn điểm còn lại ở mục 4 đã nối, xem mục 11.

## 11. Bước 4, phần 3 (28/12/2026)

- Đã nối: **Thêm khoản điều chỉnh** (Hoá đơn), **Tạo lô mua mới** (Mua hàng), **Chi ứng**, **Chốt kỳ lương**. Không còn nút nào khai trong sổ đăng ký mà chưa chặn.
- Lô mua mới và khoản điều chỉnh: khớp quy tắc thì chưa ghi vào bảng; duyệt xong hệ thống tự ghi theo quyền của người gửi.
- Điều chỉnh tính là khoản "Chi phí phát sinh" và "Giảm giá" nhập tay, thêm mới hoặc đổi số; ngưỡng tiền tính theo giá trị tuyệt đối. Khi khoản đó chờ duyệt, lần lưu ấy không ghi gì.
- Lập hoá đơn mới có sẵn khoản phải duyệt thì bị chặn: lưu hoá đơn trước, rồi thêm khoản.
- Tăng giá lô mua lên mức phải duyệt tạo lô thì bị chặn: xoá rồi tạo lại.
- Chi ứng và chốt kỳ lương: gửi đơn, duyệt xong bấm lại. Chốt lại kỳ đã mở hoặc tổng lương đổi thì phải duyệt lại.

## 12. Bước 5 (28/12/2026)

- Đã xoá: 5 `approval-feed.ts`, 4 bộ nút Telegram cũ, `approval_rules` (bảng và mã), màn Quy tắc duyệt cũ, 5 cột duyệt trên `purchases`.
- Migration 0139 chuyển đơn cũ (đang chờ và lịch sử) sang `record_approvals`; 0140 bỏ bảng và cột. Đã chạy trên DB dev: 16 đề nghị chi, 7 sửa chấm công, 3 khoản ứng; không có lô mua cần chuyển.
- Theo người dùng: **không gộp** migration 0130–0138.
- `/settings` không có ô chọn người duyệt lẻ để xoá (mục Duyệt chi ở đó là cài đặt tin). Mã `*_approve` cũ đã rời kho quyền từ 0137/0138.
- Khai `fields` còn một nguồn: `src/domain/table-rules.ts`.
- Đổi hành vi: đơn được duyệt thẳng không còn dòng ở Lịch sử; hoá đơn nháp chưa gửi duyệt không hiện ở trang Duyệt; nút Telegram cũ trả lời “Nút này đã cũ”.
- Còn lại: bảng lưu prompt Telegram cũ vẫn trong schema, không còn dùng. Nút **Chốt kỳ lương** chưa có trên giao diện.

