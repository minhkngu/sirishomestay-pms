# Thiết kế Hệ thống Thông báo Trung tâm (Web làm lõi · Telegram là kênh chuyển tiếp)

**Ngày lập:** 29/12/2026  
**Trạng thái:** Chờ duyệt thiết kế  
**Kiến trúc cốt lõi:** Đảo đúng chiều phụ thuộc — **Thông báo (`notifications` + `notification_rules`) là lõi trung tâm**, còn **Chuông trên Web** và **Telegram** là **2 kênh phát** cùng đọc từ một nguồn duy nhất.

```text
[Sự kiện nghiệp vụ (Thu/Chi, Duyệt, Ứng lương, Giao việc, Sự cố, Lịch, Lương, Dọn phòng, Hẹn giờ)]
                                        │
                                        ▼  gọi 1 cổng duy nhất: emitNotification()
               ┌──────────────────────────────────────────────────┐
               │       BỘ CÀI ĐẶT THÔNG BÁO (/workflows/telegram  │
               │        → đổi tên thành "Thông báo & Telegram")   │
               │  • Bật/tắt sự kiện · Cơ sở · Mẫu nội dung · Giờ │
               │  • Kênh phát: [☑ Trên Web]  [☑ Qua Telegram]    │
               └────────────────────────┬─────────────────────────┘
                                        │
                    ┌───────────────────┴───────────────────┐
                    ▼                                       ▼
          [Kênh 1: Chuông Web]                   [Kênh 2: Telegram Adapter]
          • Lưu 1 dòng `notifications`           • Đọc từ chính thông báo vừa tạo
          • Bắn ping Supabase Realtime (0 CPU)   • Đẩy vào Nhóm/Topic hoặc DM đã chọn
          • Lịch sử `/notifications`             • Giữ ảnh + nút Duyệt / Mở phiếu
```

---

## 1. Mục tiêu & Lợi ích của việc đảo chiều

1. **Một chỗ cài đặt duy nhất:** không còn tách rời "Cài đặt Telegram" và "Thông báo Web". Sửa mẫu nội dung, bật/tắt sự kiện hay chọn cơ sở **1 lần** → áp dụng đồng bộ cho cả **Web** lẫn **Telegram**.
2. **Tách rời Telegram khỏi nghiệp vụ:** các module (Hoá đơn, Đề nghị chi, Quỹ, Nhân sự, Công việc, Sự cố, Quy trình duyệt) chỉ phát sự kiện thông báo qua 1 hàm lõi `emitNotification()` — **tắt hoàn toàn Telegram (không bot, không nhóm) thì Web vẫn vận hành 100% đầy đủ**.
3. **Sẵn sàng mở rộng kênh sau này:** khi muốn thêm **Web Push** (Đợt 2) hay Email, chỉ cần gắn thêm 1 adapter mới vào `emitNotification()` mà không sửa code nghiệp vụ.
4. **An toàn RLS & tối ưu CPU Vercel:** giữ nguyên 100% RLS khoá chặt của Siris; không polling; 0ms CPU Vercel khi ngồi chờ.

---

## 2. Luồng Cài đặt Thông báo mới (Giao diện Quản trị)

Tab thứ 2 trong nhóm **Quy trình & Thông báo** (`/workflows` · `/workflows/notifications`, chuyển hướng đường dẫn cũ `/workflows/telegram` về đây) được tổ chức thành **2 khối rõ vai trò**:

```text
Quy trình & Thông báo
[ Quy trình duyệt ]   [ Cài đặt thông báo ]   [ Kết nối Telegram ]
────────────────────────────────────────────────────────────────────
CÀI ĐẶT THÔNG BÁO
┌───────────────────────────────────────────────────────────────────┐
│ Nhóm sự kiện:  [ Tức thời ]   [ Nút bấm tay ]   [ Hẹn giờ ]      │
├───────────────────────────────────────────────────────────────────┤
│ ⚡ Đề nghị chi đã duyệt (Chờ chi)     [☑ Web] [☑ Telegram: Kế toán]│
│ ⚡ Đã chi tiền (Phiếu & Ứng lương)    [☑ Web] [☑ Telegram: Kế toán]│
│ ⚡ Thu tiền hoá đơn                   [☑ Web] [☐ Telegram]         │
│ 🖱 Nút Báo cuối ca (Quỹ tiền mặt)     [☑ Web] [☑ Telegram: Vận hành]│
│ ⏰ Nhắc dọn phòng hôm nay (07:30)     [☑ Web] [☑ Telegram: Buồng]  │
│ ...                                              [+ Tạo quy tắc]  │
└───────────────────────────────────────────────────────────────────┘
```

### 2.1. Tab **`Cài đặt thông báo`** (Lõi cấu hình)
- **Mọi loại thông báo đều cấu hình tại đây:**
  - **Tức thời:** Thu tiền hoá đơn · Quỹ kế toán · Quỹ tiền mặt · Đề nghị chi & Ứng lương đã duyệt (`payment_approved`) · Đã chi tiền (`payment_paid`) · Thêm/xoá ngày nghỉ · Giao việc / Sự cố / Bình luận · Bước duyệt & Kết quả duyệt.
  - **Nút bấm tay:** Báo cuối ca · Báo lịch · Báo chi lương · Nút gửi tay tuỳ tạo (`custom_button`). *(Nút bấm hiện trên các tab nghiệp vụ khi quy tắc tương ứng đang BẬT — kể cả chỉ bật kênh Web!)*
  - **Hẹn giờ:** Nhắc dọn phòng hôm nay · Nhắc dọn phòng ngày mai · Tổng kết tài chính cuối ngày · Thông báo tuỳ chỉnh theo giờ.
- **Mỗi quy tắc thông báo có đúng 4 phần dễ hiểu:**
  1. **Sự kiện & Cơ sở áp dụng** (tất cả cơ sở hoặc chọn cơ sở cụ thể).
  2. **Mẫu nội dung** (dùng chung cho cả Web & Telegram, hỗ trợ biến `{{...}}`).
  3. **Kênh Web (`webEnabled`, mặc định BẬT):**
     - Tin sự kiện: tự động hiện trong Chuông của những người **có quyền xem mục đó + đúng cơ sở** (nếu quy tắc chọn thêm `userIds` đích danh thì gửi thêm cho những người đó).
     - Tin đích danh (duyệt, giao việc, sự cố, bình luận): gửi đúng người liên quan.
  4. **Kênh Telegram (`telegramEnabled`):**
     - Bật công tắc để chuyển tiếp thông báo này ra Telegram → chọn **Nhóm / Topic** và/hoặc **Người nhận DM** (nếu chưa kết nối nhóm Telegram thì hiện nhắc nhẹ sang tab `Kết nối Telegram`).
- **Riêng các bước duyệt ở `/workflows`:** vẫn giữ 2 công tắc ngay trên từng bước duyệt:
  - *Báo người duyệt* (luôn báo lên **Chuông Web** của người duyệt + chuyển tiếp Telegram nếu bước có chọn nhóm hoặc người duyệt đã liên kết Telegram).
  - *Nhắc người làm bước sau* (báo lên **Chuông Web** + DM Telegram).

### 2.2. Tab **`Kết nối Telegram`** (Chỉ là hạ tầng kênh)
- Quản lý danh sách **Nhóm / Topic Telegram** đã kết nối, nút **Gửi thử**, tuỳ chọn **Chặn chuyển tiếp**, và cài đặt **Chia sẻ nhanh từng dòng qua Telegram**.
- Tách sạch phần "cấu hình hạ tầng Telegram" khỏi phần "quy tắc thông báo nghiệp vụ".

---

## 3. Mô hình dữ liệu (1 migration gọn, giữ nguyên dữ liệu cũ)

### 3.1. Nâng cấp bảng quy tắc hiện có (`telegram_notification_rules` → mở rộng thành bảng quy tắc thông báo chung)
Để **không làm mất bất kỳ quy tắc Telegram nào đã cài trên DB production**, mở rộng trực tiếp bảng `telegram_notification_rules` (hoặc đổi tên bằng `ALTER TABLE RENAME` sang `notification_rules` nếu muốn tên sạch hẳn):
- Thêm 2 cột boolean:
  - `web_enabled boolean NOT NULL DEFAULT true`
  - `telegram_enabled boolean NOT NULL DEFAULT true` *(các quy tắc cũ đã cài sẵn mặc định giữ nguyên `telegram_enabled = true`, không gián đoạn)*.
- Cho phép tạo quy tắc **chỉ bật Web** (`web_enabled = true, telegram_enabled = false, group_id = NULL, user_ids = []`).

### 3.2. Bảng `notifications` (1 dòng / sự kiện) & `notification_reads`
- **`notifications`:**
  - `id uuid PK`, `kind text` (`'approval' | 'finance' | 'operations' | 'hr' | 'general'`), `event_type text`, `rule_id uuid nullable`
  - `title text`, `body text` *(plain text đã bỏ thẻ HTML, không bao giờ chứa số tài khoản)*, `href text nullable`
  - `table_key text nullable`, `facility_id uuid nullable FK facilities`, `internal boolean NOT NULL DEFAULT false`
  - `recipient_user_ids uuid[] nullable` (`NOT NULL` = tin đích danh cá nhân; `NULL` = tin sự kiện tự lọc theo quyền bảng + cơ sở)
  - `actor_id uuid nullable`, `created_at timestamptz NOT NULL DEFAULT now()`
  - Index: `(created_at DESC)` và `GIN (recipient_user_ids)`. Bật `.enableRLS()`.
- **`notification_reads`:** `(user_id, notification_id, read_at)` PK `(user_id, notification_id)`. Bật `.enableRLS()`.
- **`user_profiles.notifications_read_all_at timestamptz`:** mốc đọc tất cả (1 câu `UPDATE` cho nút *"Đọc tất cả"*).
- **Retention:** tự xoá thông báo quá **90 ngày** trong cron hàng ngày.
- **Đăng ký `TableRegistry`:** thêm `notifications`, `notification_reads` vào `devTables` của mục `settings`.

---

## 4. Cơ chế chạy của `emitNotification()` (1 cổng phát → 2 kênh)

```ts
emitNotification(db, {
  eventType,          // vd. 'invoice_payment', 'payment_paid', 'workflow_step', 'task_comment'...
  kind,               // 'approval' | 'finance' | 'operations' | 'hr' | 'general'
  tableKey,           // để lọc quyền xem trên Web (vd. 'invoices', 'payment_requests')
  facilityId,         // để lọc phạm vi cơ sở
  internal,           // phiếu nội bộ -> không đăng nhóm Telegram, chỉ hiện cho người có quyền nội bộ
  actorId,            // không tự báo lại cho chính người bấm
  recipientUserIds,   // có giá trị = tin đích danh; bỏ trống = tin sự kiện theo quy tắc
  title, body, href,  // nội dung chuẩn cho Web
  telegram?: {        // dữ liệu bổ sung riêng cho kênh Telegram (tuỳ chọn)
    htmlText?, variables?, replyMarkup?, photos?, photoCaption?,
    overrideGroupId?, // dùng cho bước duyệt ở /workflows có chọn nhóm riêng
    skipGroup?,       // true cho tin đích danh cá nhân
  },
})
```

**Thứ tự xử lý bên trong `emitNotification()`:**
1. **Đọc quy tắc thông báo** khớp `eventType` + `facilityId` (với tin sự kiện theo quy tắc; nếu chưa có quy tắc nào được tạo cho sự kiện tức thời → mặc định **vẫn bật Web** để Chuông Web không bị thiếu tin, còn Telegram chỉ gửi khi có quy tắc `telegram_enabled = true`).
2. **Dựng nội dung 1 lần:** nếu quy tắc có `messageTemplate` tuỳ chỉnh → render 1 lần từ `variables`, dùng bản HTML cho Telegram và bản sạch thẻ HTML cho `title` / `body` trên Web.
3. **Kênh 1 — Web (nếu `webEnabled`):**
   - `INSERT` đúng **1 dòng** vào `notifications`.
   - Bắn tín hiệu rỗng (không chứa dữ liệu nhạy cảm) qua Supabase Realtime Broadcast (`notif:u:<userId>` hoặc `notif:events`) để Chuông Web tự cập nhật số chưa đọc (**0ms CPU Vercel khi ngồi chờ**).
4. **Kênh 2 — Telegram (nếu `telegramEnabled` và có Bot Token):**
   - Chuyển tiếp nội dung vừa dựng sang nhóm/topic (`groupId`) và/hoặc DM (`userIds` / `recipientUserIds`) đã liên kết Telegram, đính ảnh + nút inline nếu có, và ghi nhật ký vào `telegram_deliveries`.
   - Mọi lỗi từ Telegram đều được bắt riêng — **không bao giờ làm mất thông báo trên Web hay hỏng thao tác nghiệp vụ**.

---

## 5. Quy tắc hiển thị & Giao diện Chuông Web

- **Quy tắc hiển thị trên Chuông:**
  - Tin đích danh (`recipient_user_ids IS NOT NULL`): hiện cho đúng người trong mảng.
  - Tin sự kiện (`recipient_user_ids IS NULL`): lọc bằng SQL theo `table_key = ANY($visibleTables)` + `facility_id` thuộc phạm vi cơ sở của `ctx` + kiểm `internal`, bỏ qua tin do chính `actor_id = ctx.userId` tạo.
  - Chế độ **Xem thử (Sandbox):** đọc đúng theo `ctx` đang xem thử, không ghi `markRead` thật.
- **Vị trí & UI Chuông (`NotificationBell`):**
  - **Desktop:** icon Chuông có chấm đỏ (`1..99+`) trên `Topbar` cạnh nút đổi sáng/tối. Bấm mở Popover gồm 3 chip **`Tất cả · Chưa đọc · Của tôi`**, nút **`Đọc tất cả`**, 20 tin mới nhất (bấm nhảy thẳng tới `href` và đánh dấu đã đọc ngay), link **`Xem tất cả thông báo`** → `/notifications`.
  - **Mobile:** nút Chuông trên `Topbar` cạnh avatar menu (mở tấm trượt từ đáy); riêng trong Telegram WebApp mobile (nơi `Topbar` ẩn) có mục **`Thông báo`** trong `MobileMenu`.
  - **Realtime & Fallback:** nhận ping Supabase Realtime (debounce 2s khi tab đang mở) → gọi nhẹ `GET /api/notifications/unread` (1 câu `COUNT(*)`); tự kiểm tra lại 1 lần khi quay lại tab sau > 60s; **0 polling định kỳ**.
- **Trang `/notifications`:** danh sách đầy đủ có tìm kiếm, lọc trạng thái (`Tất cả · Chưa đọc · Của tôi`), lọc phân hệ (`Duyệt · Tài chính · Vận hành · Nhân sự · Chung`) và phân trang `Pager`.

---

## 6. Thứ tự triển khai gợi ý (tương thích với kế hoạch Telegram chi tiền)

- Nếu triển khai theo thiết kế này, kế hoạch `2026-12-28-thong-bao-telegram-chi-tien.md` (tách `payment_approved` & `payment_paid` cho Đề nghị chi + Ứng lương) sẽ **gộp thẳng làm Bước đầu** của hệ thống Thông báo Trung tâm để không phải sửa 2 lần trên cùng các file notify.
- Toàn bộ các nhóm/quy tắc Telegram đang chạy hiện tại được **giữ nguyên 100%** khi nâng cấp (tự có `web_enabled = true, telegram_enabled = true`).
