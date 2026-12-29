# Kế hoạch tổng thể: Bảng Dev dữ liệu DB & Phân quyền chuẩn Lark Base

Mục tiêu: Gộp thành **1 kế hoạch duy nhất** xây dựng 2 mảnh ghép dùng chung 1 **Schema Registry** trên chính **PostgreSQL/Supabase hiện có** (không tạo lớp DB mới):
1. **Bảng Dev dữ liệu DB (`/dev/tables`):** giao diện bảng tính kiểu Lark Base để xem, lọc, soi liên kết khoá ngoại (FK) và chỉnh sửa trực tiếp các bảng DB an toàn (có audit log).
2. **Phân quyền chuẩn Lark Base Advanced Permissions (`/users?tab=advanced-permissions`):** chuẩn hoá toàn bộ **28 mục Menu** — mỗi Menu là 1 Bảng (Table), mỗi chức năng/nhóm trường là 1 Cột (Field), phân quyền 3 tầng **Table → Record (Row) → Field (Column)**, bỏ hết các mã quyền "chi" chia nhỏ rườm rà.

---

## Phần A. Giao diện Bảng Dev xem & chỉnh sửa dữ liệu DB (`/dev/tables`)

### A.1. Nguyên tắc kiến trúc
- **Chạy trực tiếp trên Supabase/Postgres hiện tại** (qua Drizzle ORM hiện có) — tuyệt đối không tạo thêm lớp DB thứ hai hay đồng bộ 2 nơi.
- **Chỉ Admin / Dev được truy cập** (chặn từ Server Component & Server Action).
- **1 Schema Registry dùng chung** khai báo cho từng bảng: tên tiếng Việt, bảng vật lý Drizzle, cột hiển thị, kiểu cột (`text | number | currency | date | enum | boolean | fk | json`), danh sách cột cho phép sửa, và quan hệ FK đi/đến.

### A.2. Bố cục màn hình `/dev/tables`
```text
┌────────────────────────────────────────────────────────────────────────────────────────┐
│  [ Chế độ: 28 Bảng Menu | 7 Cụm DB vật lý ]   Tìm bảng...     [ Tab: Dữ liệu | Quan hệ ]│
├───────────────────────────┬────────────────────────────────────────────────────────────┤
│ DANH SÁCH BẢNG            │  BẢNG: Đề nghị chi (payment_requests)        [+ Thêm dòng] │
│                           │  [Tìm kiếm...]  [Lọc: Cơ sở ▾] [Trạng thái ▾] [Ẩn/hiện cột]│
│ TÀI CHÍNH                 ├───────┬──────────┬──────────┬──────────┬───────────────────┤
│ ● Đề nghị chi  (payments) │ Mã    │ Cơ sở FK │ Số tiền  │ Trạng thái│ Người lập FK     │
│   Quỹ kế toán             ├───────┼──────────┼──────────┼──────────┼───────────────────┤
│   Giao dịch               │ PR-01 │ Q1 - LTT │ 2.500.000│ Chờ duyệt│ Nguyễn Văn A     │
│   Quỹ tiền mặt            │ PR-02 │ Q3 - NĐC │   850.000│ Đã chi   │ Trần Thị B       │
│ ...                       └───────┴──────────┴──────────┴──────────┴───────────────────┘
│                           │  < 1 / 24 >  (50 dòng/trang)  |  Click ô để sửa / Drawer   │
└───────────────────────────┴────────────────────────────────────────────────────────────┘
```

### A.3. Tính năng chỉnh sửa bảng DB & cơ chế bảo vệ an toàn
1. **Xem & điều hướng thông minh:**
   - Cột khoá ngoại (`FK`) tự động hiển thị **nhãn dễ đọc** (tên cơ sở, số phòng, tên khách, tên nhân viên) kèm nút bấm nhảy thẳng sang bảng liên kết — không hiện chuỗi UUID khó hiểu.
   - **Tab Quan hệ (Schema & FK Inspector):** xem nhanh bảng đang chọn có những cột nào, nối tới bảng cha nào và đang bị bảng con nào tham chiếu tới.
2. **Chỉnh sửa dữ liệu trực tiếp (Inline Edit + Drawer):**
   - Bấm trực tiếp vào ô để sửa nhanh (`text`, `number`, `date`, dropdown `enum`, chọn `FK` có tìm kiếm) hoặc mở **Drawer chi tiết dòng** để sửa nhiều cột cùng lúc.
   - Hỗ trợ **Thêm dòng mới** và **Xoá dòng** (kiểm tra ràng buộc FK trước khi xoá; ưu tiên soft-delete nếu bảng có `deleted_at` / `is_active`).
3. **Hàng rào an toàn DB:**
   - **Phân loại cột theo mức an toàn:**
     - *Cột nghiệp vụ thường* (tên, ghi chú, trạng thái mở, liên hệ…): sửa inline bình thường.
     - *Cột hệ thống / khoá chính* (`id`, `created_at`, `updated_at`): luôn chỉ đọc.
     - *Cột kế toán nhạy cảm* (số dư kết sổ, bút toán đã chốt kỳ lương): mặc định khoá sửa; nếu cần sửa khẩn cấp phải bật chế độ **Xác nhận ghi đè Admin** và nhập lý do.
   - **Ghi `audit_logs` bắt buộc 100%:** mọi thao tác Thêm / Sửa / Xoá từ `/dev/tables` đều lưu `actor_id`, `table_name`, `record_id`, `before`, `after`, `reason`.
   - **Không đổi cấu trúc cột DB (DDL) từ UI:** việc thêm/sửa cột bảng vật lý vẫn đi qua Drizzle schema & migration chuẩn để tránh lệch kiểu giữa code và DB.

---

## Phần B. Mô hình Phân quyền chuẩn Lark Base Advanced Permissions

### B.1. Tầng 1 — Quyền Bảng (`Table Permissions` — công tắc tổng)
Mỗi Vai trò × 1 Bảng (Menu) chọn đúng **1 trong 4 mức**:
- **`No access` (Không truy cập):** Ẩn hoàn toàn khỏi Menu, chặn truy cập trang.
- **`View only` (Chỉ xem):** Không thêm/sửa/xoá; mở khoá chọn **Phạm vi dòng được xem** và **Ẩn/Hiện cột**.
- **`Can edit` (Được sửa):** Mở khoá đầy đủ **Record Permissions** (Thêm/Xoá + Phạm vi sửa/xem) và **Field Permissions** (Ẩn / Chỉ xem / Sửa).
- **`Can manage` (Quản trị bảng):** Tự động toàn quyền mọi dòng và mọi cột (thêm, sửa, xoá tất cả), không cần chỉnh từng dòng/cột con.

### B.2. Tầng 2 — Quyền Dòng (`Record Permissions` — mở khi `View only` hoặc `Can edit`)
1. **Hành động trên dòng** *(chỉ bật khi Table = `Can edit`)*:
   - `[ ] Thêm dòng mới (Add records)`
   - `[ ] Xoá dòng (Delete records)`
2. **Phạm vi dòng được Sửa (`Editable records`):**
   - `Tất cả dòng` (gồm mục chung `facility_id = null`)
   - `Dòng liên quan đến tôi` (*Do tôi tạo* hoặc *Trường người thực hiện/theo dõi chứa tôi*)
   - `Theo điều kiện` (*Cơ sở được giao*, *Trạng thái*, *Không phải dòng Nội bộ*…)
3. **Phạm vi dòng được Xem (`Viewable records`):**
   - `Tất cả dòng`
   - **`Chỉ các dòng được phép sửa`** *(khớp chặt với `Editable records`)*
   - `Theo điều kiện` *(vd: xem mọi cơ sở nhưng chỉ sửa ở cơ sở được giao)*

### B.3. Tầng 3 — Quyền Cột (`Field Permissions` — mỗi chức năng là 1 Cột)
Cột chỉ có đúng **3 mức** (không có quyền "Xoá" trên từng cột; mặc định kế thừa từ Bảng):
- **`Hidden` (Ẩn cột):** Không thấy cột / nút chức năng đó.
- **`View only` (Chỉ xem):** Thấy giá trị, không bấm sửa/thao tác được.
- **`Editable` (Được sửa):** Thấy và sửa/thao tác được *(chỉ bật khi Table = `Can edit` hoặc `Can manage`)*.

### Quy tắc gộp nhiều Vai trò & Xem trước (đúng chuẩn Lark Base)
- **Gộp nhiều Vai trò (Cumulative highest-permission):** Nếu 1 nhân viên có nhiều Vai trò, quyền hiệu lực trên từng Bảng, từng phạm vi Dòng và từng Cột là **hợp mức cao nhất** của tất cả vai trò đó.
- **Save & Preview:** Admin bấm xem trước ngay trong màn hình cấu hình để thấy đúng giao diện & dữ liệu của vai trò / nhân viên đang chọn.

> **Nguyên tắc gọn cho Tài chính & Duyệt:**
> - **Duyệt** gom về duy nhất bảng **Duyệt (`/approvals`)** — Admin chọn người duyệt trực tiếp ngay trong đó.
> - **Bỏ toàn bộ định nghĩa quyền "chi" lẻ** (`payments_pay`, `payments_direct`, `finance_internal` tách rời…): mỗi trang Tài chính là 1 Bảng độc lập dùng đúng 3 tầng **Table → Record → Field** ở trên.

---

## 2. Danh mục chuẩn hoá 28 Bảng Menu & Cột chức năng

*(Mỗi bảng áp dụng công tắc 4 mức `No access / View only / Can edit / Can manage`, quyền dòng `Add / Delete / Editable scope / Viewable scope`, và mỗi cột áp dụng 3 mức `Hidden / View only / Editable`.)*

### Nhóm 1: Hôm nay (`today`)

| Bảng (Menu) | Mức Bảng hỗ trợ | Phạm vi Dòng (Record) | Các Cột chức năng (Fields — `Hidden / View only / Editable`) |
| :--- | :---: | :--- | :--- |
| **Nhắc việc** (`/`) | `View only` | `Của tôi` · `Cơ sở` · `Tất cả` | `KPI công nợ & phòng` · `Thẻ nhắc việc` · `Lọc theo cơ sở` |
| **Công việc** (`/tasks`) | `View / Edit / Manage` | `Được giao / Theo dõi` · `Cơ sở` · `Tất cả` | `Thông tin việc` · `Người thực hiện & theo dõi` · `Đổi trạng thái` · `Bình luận & tệp` |
| **Duyệt** (`/approvals`) | `View / Edit / Manage` | `Đơn tôi gửi` · `Đơn tôi được chọn duyệt` · `Tất cả` | `Duyệt Đề nghị chi` · `Duyệt Sửa chấm công` · `Duyệt Ứng lương` · `Cài đặt người duyệt (Admin)` |

### Nhóm 2: Phòng & cơ sở (`rooms`)

| Bảng (Menu) | Quyền Bảng | Phạm vi Dòng (Row) | Các Cột chức năng (Columns) |
| :--- | :---: | :--- | :--- |
| **Cơ sở** (`/facilities`) | `Xem / Sửa / Xoá` | `Cơ sở được giao` · `Tất cả` | `Thông tin cơ sở` · `Tài khoản ngân hàng & QR` · `Khu chung & toạ độ chấm công` · `Ngừng / mở lại cơ sở` |
| **Phòng** (`/rooms`) | `Xem / Sửa / Xoá` | `Cơ sở được giao` · `Tất cả` | `Thông tin phòng & giá niêm yết` · `Tiện ích phòng` · `Sửa nhanh hàng loạt` · `Ngừng / mở lại phòng` |

### Nhóm 3: Khách & hợp đồng (`guests`)

| Bảng (Menu) | Quyền Bảng | Phạm vi Dòng (Row) | Các Cột chức năng (Columns) |
| :--- | :---: | :--- | :--- |
| **Khách hàng** (`/tenants`) | `Xem / Sửa / Xoá` | `Cơ sở được giao` · `Tất cả` | `Hồ sơ cơ bản & SĐT` · **`CCCD / Passport & ảnh giấy tờ`** *(cột nhạy cảm)* · `Hạn Visa` · `Ví khách` · `Gộp / rà soát khách trùng` |
| **Hợp đồng** (`/contracts`) | `Xem / Sửa / Xoá` | `Cơ sở được giao` · `Tất cả` | `Hợp đồng thuê & cọc` · `Khách ở cùng` · `Biểu phí áp dụng` · `Phụ lục & thanh lý` · `Bàn giao phòng` · `Xuất Word / PDF` |
| **Chỉ số** (`/meters`) | `Xem / Sửa / Xoá` | `Cơ sở được giao` · `Tất cả` | `Danh sách đồng hồ` · `Ghi chỉ số tháng` · `Sửa lịch sử chỉ số` |
| **Hoá đơn** (`/invoices`) | `Xem / Sửa / Xoá` | `Cơ sở được giao` · `Tất cả` | `Tạo / sửa hoá đơn` · `Duyệt hoá đơn` · `Ghi thu tiền` · `Khoản phát sinh / điều chỉnh` · `Xuất PDF / PNG` |

### Nhóm 4: Vận hành (`operations`)

| Bảng (Menu) | Quyền Bảng | Phạm vi Dòng (Row) | Các Cột chức năng (Columns) |
| :--- | :---: | :--- | :--- |
| **Dọn phòng** (`/housekeeping`) | `Xem / Sửa / Xoá` | `Cơ sở được giao` · `Tất cả` | `Lượt lưu trú ngắn hạn` · `Lịch dọn chu kỳ` · `Phân công & đánh dấu hoàn thành` |
| **Sự cố** (`/incidents`) | `Xem / Sửa / Xoá` | `Tham gia (thực hiện/theo dõi)` · `Cơ sở` · `Tất cả` | `Thông tin & vị trí sự cố` · `Gắn tài sản liên quan` · `Phân công & trạng thái` · `Bình luận & ảnh` · `Chi phí / tính khách` |
| **Bảo trì định kỳ** (`/maintenance`) | `Xem / Sửa / Xoá` | `Cơ sở được giao` · `Tất cả` | `Lịch chu kỳ & thiết bị` · `Ghi nhận lần thực hiện & chi phí` |
| **Tài sản** (`/assets`) | `Xem / Sửa / Xoá` | `Cơ sở được giao` · `Tất cả` | `Thông tin & mã tài sản` · **`Giá trị tài sản`** · `Phân bổ / đổi vị trí` · `Thay thế / thanh lý` · `Vật tư & xuất nhập kho` · `Danh mục sản phẩm` |
| **Mua hàng** (`/purchasing`) | `Xem / Sửa / Xoá` | `Cơ sở được giao` · `Tất cả (gồm mua chung)` | `Lập / sửa lô mua` · `Ghi đặt cọc / thanh toán` · `Nhập kho (sinh tài sản / cộng vật tư)` · `Phân bổ lô` |
| **Liên hệ** (`/contacts`) | `Xem / Sửa / Xoá` | `Cơ sở được giao` · `Tất cả` | `Tên & SĐT thợ / NCC` · **`Số tài khoản ngân hàng`** *(cột nhạy cảm)* · `Liên kết sự cố / mua hàng` |

### Nhóm 5: Tài chính (`finance`) — 4 bảng độc lập, bỏ mã quyền chi rườm rà

| Bảng (Menu) | Quyền Bảng | Phạm vi Dòng (Row) | Các Cột chức năng (Columns) |
| :--- | :---: | :--- | :--- |
| **Đề nghị chi** (`/payments`) | `Xem / Sửa / Xoá` | `Của tôi` · `Cơ sở` · `Tất cả (gồm chi chung)` · `[ ] Gồm phiếu nội bộ` | `Lập / sửa phiếu` · **`Số tài khoản người nhận`** · `Chỉnh tổng phiếu` · `Xác nhận đã thanh toán & chứng từ` · `Đánh dấu phiếu nội bộ` |
| **Quỹ kế toán** (`/finance-cash`) | `Xem / Sửa / Xoá` | `Cơ sở được giao` · `Tất cả (gồm quỹ chung)` | **`Số dư quỹ`** · `Nạp / rút quỹ` · `Dòng chi từ phiếu / ứng lương` |
| **Giao dịch khách dài hạn** (`/cashbook`) | `Xem / Sửa / Xoá` | `Cơ sở được giao` · `Tất cả (gồm chi chung)` | `Dòng thu & cọc khách` · `Dòng chi cơ sở` · `Tổng hợp thu chi` |
| **Quỹ tiền mặt** (`/short-term-cash`) | `Xem / Sửa / Xoá` | `Cơ sở được giao` · `Tất cả (gồm quỹ chung)` | **`Số dư quỹ`** · `Thu / chi ngắn hạn` · `Nhân viên tạm ứng & hoàn ứng` · `Tín dụng khách` |

### Nhóm 6: Nhân sự (`hr`)

| Bảng (Menu) | Quyền Bảng | Phạm vi Dòng (Row) | Các Cột chức năng (Columns) |
| :--- | :---: | :--- | :--- |
| **Nhân viên** (`/hr`) | `Xem / Sửa` | `Cơ sở được giao` · `Tất cả` | `Hồ sơ cơ bản & liên kết tài khoản` · **`Mức lương & điều khoản`** · **`Số tài khoản ngân hàng`** · `Ngày nghỉ việc` |
| **Lịch & công** (`/hr/timesheet`) | `Xem / Sửa / Xoá` | `Cơ sở được giao` · `Tất cả` | `Xếp ca & mẫu ca` · `Bảng chấm công & nhập Excel` · `Ngày nghỉ & tăng ca` |
| **Lương** (`/hr/payroll`) | `Xem / Sửa` | `Cơ sở được giao` · `Tất cả` | **`Bảng lương & thực nhận`** · `Thưởng / phạt / điều chỉnh` · `Ứng lương` · `Chốt / mở lại kỳ lương` · `Ghi thực chi lương` |

### Nhóm 7: Của tôi (`self`)

| Bảng (Menu) | Quyền Bảng | Phạm vi Dòng (Row) | Các Cột chức năng (Columns) |
| :--- | :---: | :--- | :--- |
| **Lịch & công của tôi** (`/my-schedule`) | Tự động khi gắn `hr_employees` | `Chỉ của tôi` | `Xem lịch ca` · `Tự chấm công` · `Gửi yêu cầu sửa công` |
| **Lương của tôi** (`/my-payroll`) | Tự động khi gắn `hr_employees` | `Chỉ của tôi` | `Xem phiếu lương cá nhân` |
| **Ứng lương của tôi** (`/my-advances`) | Tự động khi gắn `hr_employees` | `Chỉ của tôi` | `Xem mức ứng tối đa` · `Gửi yêu cầu ứng lương` |

### Nhóm 8: Quản trị (`admin`)

| Bảng (Menu) | Quyền Bảng | Phạm vi Dòng (Row) | Các Cột chức năng (Columns) |
| :--- | :---: | :--- | :--- |
| **Người dùng** (`/users`) | `Xem / Sửa / Xoá` | `Tất cả` | `Danh sách tài khoản` · `Vai trò & phân quyền` · `Gán cơ sở` · `Chế độ xem thử (Admin)` |
| **Cài đặt** (`/settings`) | `Xem / Sửa` | `Cơ sở` · `Tất cả (danh mục chung)` | `Cài đặt chung & thông báo` · `Loại phí / đồng hồ / tài sản` · `Cài đặt Telegram` |
| **Mẫu giấy tờ** (`/templates`) | `Xem / Sửa / Xoá` | `Tất cả` | `Mẫu hợp đồng / bàn giao` · `Mẫu hoá đơn` · `Xem trước PDF` |
| **Nhập dữ liệu** (`/import`) | `Sửa` | `Cơ sở được giao` · `Tất cả` | `Tải file mẫu` · `Nhập Excel vào hệ thống` |
| **Nhật ký** (`/audit`) | `Xem` | `Cơ sở được giao` · `Tất cả` | `Xem lịch sử thao tác` · `Lọc theo người dùng / bảng` |

---

## 3. Giao diện Dev cấu hình đúng bố cục 2 panel của Lark Base

Đặt tại `/users?tab=advanced-permissions` (chỉ Admin thấy), chia đúng **2 phần trái/phải như Lark Base**:

```text
┌────────────────────────────────────────────────────────────────────────────────────────┐
│  Vai trò: [ Kế toán ▾ ] [+ Vai trò mới]  |  Thành viên: (3 người)  |  [Lưu & Xem thử]  │
├───────────────────────────┬────────────────────────────────────────────────────────────┤
│ DANH SÁCH BẢNG (28 Menu)  │  BẢNG ĐANG CHỌN: Đề nghị chi (/payments)                   │
│                           │  Quyền bảng: ( ) Không  ( ) Chỉ xem  (●) Được sửa  ( ) QTrị│
│ TÀI CHÍNH                 │                                                            │
│ ● Đề nghị chi   [Được sửa]│  1. QUYỀN DÒNG (Record Permissions)                        │
│   Quỹ kế toán   [Được sửa]│     [✓] Thêm dòng mới    [ ] Xoá dòng                      │
│   Giao dịch     [Chỉ xem] │     Dòng được Sửa: [ Cơ sở được giao ▾ ] [✓ Gồm Nội bộ]    │
│   Quỹ tiền mặt  [Không]   │     Dòng được Xem: [ Chỉ dòng được phép sửa ▾ ]            │
│                           │                                                            │
│ KHÁCH & HỢP ĐỒNG          │  2. QUYỀN CỘT CHỨC NĂNG (Field Permissions)                │
│   Khách hàng    [Chỉ xem] │     • Lập / sửa phiếu            [ Được sửa ▾ ]            │
│   Hợp đồng      [Chỉ xem] │     • Số tài khoản người nhận    [ Chỉ xem ▾ ]             │
│   Hoá đơn       [Được sửa]│     • Chỉnh tổng phiếu           [ Được sửa ▾ ]            │
│ ...                       │     • Xác nhận thanh toán        [ Được sửa ▾ ]            │
│                           │     • Đánh dấu phiếu nội bộ      [ Ẩn cột ▾ ]              │
└───────────────────────────┴────────────────────────────────────────────────────────────┘
```

- Có nút chuyển sang **Chế độ Ma trận ngang (Dev Matrix)** để so sánh nhanh tất cả Nhân viên / Vai trò trên 1 bảng (xem kết quả gộp mức cao nhất khi 1 người có nhiều Vai trò).

---

## 4. Kiến trúc dữ liệu & API kiểm quyền (dạng bảng cột phẳng, không dùng JSONB)

Tách rõ thành **2 bảng DB cột phẳng** (không nhét vào `jsonb` hay mảng text) để mở `/dev/tables` hoặc Supabase là lọc và debug trực tiếp từng dòng/từng cột được ngay:

### Bảng 1: `role_table_permissions` *(1 dòng = 1 Vai trò × 1 Bảng Menu)*
| Cột | Kiểu | Ý nghĩa |
| :--- | :--- | :--- |
| `id` | `uuid` (PK) | Khoá chính |
| `role_id` | `uuid` (FK → `roles.id`) | Vai trò |
| `table_key` | `text` | Khớp 1–1 với `NavItem.id` (`'payment_requests'`, `'finance_cash'`, `'tenants'`…) |
| `table_access` | `text` | `'none' \| 'view' \| 'edit' \| 'manage'` |
| `can_add` | `boolean` | Được thêm dòng mới *(khi `table_access = 'edit'`)* |
| `can_delete` | `boolean` | Được xoá dòng *(khi `table_access = 'edit'`)* |
| `edit_row_scope` | `text` | `'none' \| 'own' \| 'facilities' \| 'all'` |
| `view_row_scope` | `text` | `'editable_only' \| 'own' \| 'facilities' \| 'all'` |
| `include_internal` | `boolean` | Có thấy/thao tác dòng Nội bộ hay không *(cột rõ ràng, không dùng JSON)* |
| `updated_at` | `timestamptz` | Thời điểm cập nhật gần nhất |

*(Unique index trên `(role_id, table_key)`)*

### Bảng 2: `role_field_permissions` *(1 dòng = 1 Vai trò × 1 Bảng Menu × 1 Cột chức năng)*
| Cột | Kiểu | Ý nghĩa |
| :--- | :--- | :--- |
| `id` | `uuid` (PK) | Khoá chính |
| `role_id` | `uuid` (FK → `roles.id`) | Vai trò |
| `table_key` | `text` | Mã bảng Menu (`'payment_requests'`, `'tenants'`…) |
| `field_key` | `text` | Mã cột chức năng (`'pay'`, `'adjust_total'`, `'recipient_bank'`…) |
| `field_access` | `text` | `'hidden' \| 'view' \| 'edit'` |
| `updated_at` | `timestamptz` | Thời điểm cập nhật gần nhất |

*(Unique index trên `(role_id, table_key, field_key)` — mở `/dev/tables` lọc `field_key = 'pay'` là thấy ngay toàn bộ vai trò nào được bấm hay bị ẩn)*

### Đúng 3 hàm kiểm quyền dùng chung cho cả UI lẫn Backend
1. `canTable(ctx, tableKey, 'view' | 'edit' | 'manage')` — kiểm tra hiện Menu và vào trang.
2. `canRecord(ctx, tableKey, record, 'view' | 'add' | 'edit' | 'delete')` — lọc `WHERE` ở SQL theo `view_row_scope` / `edit_row_scope` và kiểm tra từng dòng (`can_add`, `can_delete`, `include_internal`).
3. `canField(ctx, tableKey, fieldKey, 'view' | 'edit')` — đọc từ `role_field_permissions` (mặc định kế thừa từ `table_access`) để quyết định `Hidden` / `View only` / `Editable` ở cả UI lẫn Server Action.

Mọi lần bị chặn trả về lý do có cấu trúc:
> `Bị chặn: Bảng [Đề nghị chi] → Cột [Xác nhận thanh toán] đang ở mức Chỉ xem` hoặc `Bảng [Quỹ kế toán] → Dòng [Chi chung] ngoài phạm vi Cơ sở được giao`.

---

## 5. Lộ trình triển khai gộp thống nhất (4 bước an toàn)

> **Tiến độ 26/12/2026: xong Bước 1, 2, 3 và nửa đầu Bước 4; chờ quyết định việc gỡ quyền cũ.** Phần này ở commit `90099ae6` (nhánh `feat/bang-quyen-vai-tro`); phần bổ sung ngày 27/12 chưa commit.
>
> | Bước | Trạng thái |
> | :--- | :--- |
> | 1. `/dev/tables` xem, lọc, soi FK | Xong |
> | 2. Hai bảng quyền, lưu quyền, sửa trực tiếp | Xong, còn vài mục ở dưới |
> | 3. Tài chính + Duyệt theo quyền mới | Xong, làm khác thiết kế ở dưới |
> | 4a. Phủ quy tắc lên mọi bảng | Xong |
> | 4b. Bỏ cấp quyền theo mã (cách A) | Xong: phân quyền qua vai trò; mã chỉ chạy ngầm |
>
> **Cách làm ở Bước 3**
> - Quy tắc đã lưu được **dịch sang mã quyền đang kiểm** lúc nạp quyền (`src/domain/table-rules.ts`), nên `can()` / `canView()` hiện có tự theo. Không viết `canTable / canRecord / canField` riêng.
> - Vai trò chưa lưu quy tắc giữ quyền cũ. Quyền cấp riêng và phạm vi cơ sở giữ nguyên; nhiều nguồn thì lấy mức cao nhất.
> - Có hiệu lực: Duyệt (cột `payment`), Đề nghị chi (phạm vi xem, dòng nội bộ, `paid`, `direct`, `internal`), Giao dịch và Quỹ tiền mặt (mức bảng, xoá dòng), Quỹ kế toán (mức bảng, `topup`). Phần khác bị khoá trên màn phân quyền.
> - `/approvals` có nút "Người duyệt chi" (chỉ Admin).
> - Script `scripts/seed-table-rules.ts` (mặc định chạy thử, `--apply` mới ghi). **Chưa ghi** vào DB nào.
>
> **Bước 4a**
> - Mọi bảng có mã quyền đều theo quy tắc đã lưu: mức bảng (Không / Xem / Sửa) và xoá dòng. Cột có mã riêng mới áp dụng: Duyệt (chi, sửa công, ứng lương), Công việc (tạo việc), Lịch & công (xếp ca, chấm công), Tài sản và Dọn phòng (một cột quyết định mức). Các cột khác bị khoá.
> - Nhắc việc và 3 trang "của tôi" mở cho mọi tài khoản. Danh mục sản phẩm chưa áp dụng. Người có quyền Chấm công vẫn duyệt được sửa công.
>
> **Bước 4b làm theo cách A (27/12):** quyền cấp riêng đã chuyển thành vai trò "Riêng: <tên>" (`scripts/migrate-direct-permissions.ts`), bỏ ô tick mã quyền ở người dùng và vai trò. DB test: 5 người, quyền hiệu lực không đổi. DB khác phải chạy script này với `--apply` khi deploy.
>
> **Trước khi deploy:** phải chạy migration `0129` trước, vì nạp quyền đọc 2 bảng mới ở mỗi request. Mới chạy trên DB preview.
>
> **Đã kiểm:** `tsc`, `eslint`; toàn bộ test (2173 đạt, 4 trượt) rồi sửa và chạy lại 2 file trượt (20/20); trên trình duyệt đã mở hộp người duyệt và màn phân quyền.
>
> **Bổ sung ngày 27/12/2026** (đã đạt typecheck, lint, 2256 test; chưa chạy e2e)
> - "Thêm dòng mới" và 25 cột chức năng được kiểm ở service; chỉ cấm khi không nguồn quyền nào cho. Cột loại này chỉ chặn sửa, mức "Ẩn" chưa giấu trên màn hình.
> - Màn phân quyền có "+ Vai trò mới" và "Lưu & Xem thử".
> - `/dev/tables` có ô chọn liên kết và giá trị, ẩn/hiện cột, nhóm 7 cụm DB.
> - Phạm vi dòng: "Không dòng nào" còn quyền xem; "Tất cả dòng" (xem, sửa) chạy ở 13 bảng gắn cơ sở và chỉ mở đúng bảng đó.
> - Bảng điều chỉnh lương cũng phải ghi đè và nêu lý do, như các bảng tiền khác (gồm dữ liệu kỳ lương đã chốt).
>
> **Chưa làm so với plan**
> - Phạm vi "Dòng liên quan đến tôi" (trừ phạm vi xem của Đề nghị chi). Sự cố và Công việc vẫn theo tên trong việc.
> - Một số chỗ còn lọc theo cơ sở được giao dù chọn "Tất cả dòng" (vd. Tổng quan, Đề nghị chi): người dùng thấy ít hơn, không thấy thừa.
> - Các cột chức năng chưa có chốt chặn vẫn bị khoá trên màn phân quyền.

1. **Bước 1 — Schema Registry + Bảng Dev chế độ Xem & Soi quan hệ (`/dev/tables`):** *(Đã xong phần cốt lõi)*
   - Khai báo Registry cho 30 bảng Menu & 100 bảng DB vật lý (cột, kiểu dữ liệu, nhãn hiển thị FK, quan hệ cha/con).
   - Dựng màn hình `/dev/tables` (chỉ Admin): xem lưới dữ liệu, tìm kiếm, lọc, phân trang, bấm nhảy FK và Tab Quan hệ (FK Inspector).
2. **Bước 2 — Tạo 2 bảng DB cột phẳng (`role_table_permissions` + `role_field_permissions`) & Bật sửa trực tiếp:** *(Đã xong, còn mục thiếu ghi ở Tiến độ)*
   - Chạy migration tạo 2 bảng cột phẳng ở Mục 4 (không dùng JSONB, không sửa cấu trúc 100 bảng nghiệp vụ).
   - Bật **chỉnh sửa & lưu trực tiếp** trên `/users?tab=advanced-permissions`, đồng thời xem/lọc/debug trực tiếp 2 bảng này trên `/dev/tables`.
   - Bật **chỉnh sửa dữ liệu trực tiếp** (inline edit / Drawer / thêm / xoá + `audit_logs`) trên `/dev/tables`.
3. **Bước 3 — Chuyển cụm Tài chính & Duyệt sang đọc từ 2 bảng mới:** *(Đã xong, cách làm ghi ở Tiến độ)*
   - Chuyển 4 bảng Tài chính + `/approvals` sang 3 hàm `canTable / canRecord / canField`, cho Admin chọn người duyệt ngay trong `/approvals`, kèm script seed từ quyền cũ để kế toán đang dùng không bị gián đoạn.
4. **Bước 4 — Phủ nốt toàn bộ 30 Bảng & Dọn quyền cũ:** *(Đã phủ; quyền cũ bỏ theo cách A)*
   - Áp dụng thống nhất lên Nhân sự, Khách & Hợp đồng, Vận hành, Quản trị.
   - Gỡ bỏ 65+ mã quyền cũ và các định nghĩa quyền "chi" dư thừa.
