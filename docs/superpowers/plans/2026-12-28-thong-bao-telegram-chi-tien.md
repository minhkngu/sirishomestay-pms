# Kế hoạch đồng bộ Thông báo Telegram cho Đề nghị chi & Ứng lương

**Ngày lập:** 28/12/2026  
**Mục tiêu:**  
1. Khắc phục tình trạng **Đề nghị chi** và **Ứng lương** sau khi **duyệt xong** không bắn tin mới vào nhóm Telegram.  
2. Đưa **Ứng lương** (đã nằm chung màn hình `/payments`) dùng **chung 1 luồng thông báo Telegram** với **Đề nghị chi** — tách rạch ròi **2 sự kiện** trong `/workflows/telegram`: **`Đã duyệt · Chờ chi`** (`payment_approved`) và **`Đã chi tiền`** (`payment_paid`).  
3. Loại bỏ sự kiện trùng/lệch (`payment_request`, `salary_advance_paid`) và hàm cũ không còn nút bấm (`notifySalaryAdvancePaidAction`).

---

## 1. Kiến trúc thông báo Telegram chuẩn sau khi sửa (3 mốc · 0 trùng lặp)

| Mốc vòng đời | Cấu hình nhóm nhận ở đâu | Gửi cho ai | Phạm vi áp dụng |
|---|---|---|---|
| **1. Chờ duyệt** | Ngay tại **từng bước** ở `/workflows` | Nhóm của bước + DM người duyệt *(kèm nút `✅ Duyệt` / `❌ Từ chối`)* | Mọi đơn có bật quy trình (Đề nghị chi, Ứng lương…) |
| **2. Đã duyệt · Chờ chi** | `/workflows/telegram` → sự kiện **`payment_approved`** | Nhóm nhận tin Chờ chi *(kèm nút `Mở phiếu`, phiếu `Nội bộ` không vào nhóm)* + DM người gửi | Phiếu chi & Ứng lương vừa **duyệt xong bước cuối**, hoặc lập mới khi tắt duyệt (vào thẳng Chờ chi) |
| **3. Đã chi tiền** | `/workflows/telegram` → sự kiện **`payment_paid`** | Nhóm nhận tin Đã chi *(tự đính kèm ảnh biên nhận + nút `Mở phiếu`, phiếu `Nội bộ` không vào nhóm)* + DM người gửi / nhân viên nhận ứng | Bấm **`Xác nhận đã chi`** ở `/payments` cho **cả Phiếu chi lẫn Khoản ứng lương** |

---

## 2. Lộ trình triển khai (4 Bước gọn)

### Bước 1 · Khai báo 2 sự kiện `payment_approved` & `payment_paid` + Migration chuyển quy tắc cũ
- [x] **`src/lib/telegram/notifications.ts`:**
  - Thêm 2 mã sự kiện realtime mới vào `TelegramNotificationEventType`, `TelegramRealtimeEventType`, `TELEGRAM_NOTIFICATION_EVENTS`:
    1. **`payment_approved`** — *Đề nghị chi & Ứng lương đã duyệt (Chờ chi)*: mẫu tin mặc định hiện rõ tiêu đề `ĐÃ DUYỆT · CHỜ CHI`, mã/loại, nội dung, số tiền, người nhận, cơ sở, người duyệt/gửi.
    2. **`payment_paid`** — *Đã chi tiền (Đề nghị chi & Ứng lương)*: mẫu tin mặc định hiện rõ tiêu đề `ĐÃ CHI`, mã/loại, nội dung, số tiền, hình thức chi, người nhận, người chi, ghi chú (kèm ảnh biên nhận).
  - Xoá 2 mã sự kiện cũ chồng chéo: `payment_request` và `salary_advance_paid` (và hàm `formatSalaryAdvancePaidMessage` cũ nếu gộp mẫu chung).
- [x] **1 Migration dữ liệu nhỏ (`drizzle/`):**
  - Tự động chuyển các quy tắc đang có trong `telegram_notification_rules`:
    - Mỗi dòng `event_type = 'payment_request'` → tạo tương ứng 2 dòng `payment_approved` và `payment_paid` (giữ nguyên `group_id`, `facility_ids`, `enabled`, tránh trùng) rồi xoá dòng `payment_request`.
    - Mỗi dòng `event_type = 'salary_advance_paid'` → chuyển sang `payment_paid` (nếu nhóm đó chưa có `payment_paid`), rồi xoá dòng `salary_advance_paid`.
  - Đảm bảo khi chạy lên DB thật, các nhóm Telegram admin đã cài trước đó **không bị mất cấu hình**.

### Bước 2 · Nối đủ tin `Đã duyệt · Chờ chi` và `Đã chi` cho Đề nghị chi
- [x] **`src/modules/payments/server/requests/notify.ts`:**
  - Tách `notifyMoney` thành 2 hàm rõ nghĩa:
    - **`notifyPaymentApproved(db, id, actor, approvedByName?)`**: bắn sự kiện **`payment_approved`** vào nhóm (bỏ qua nếu phiếu `internal`) + DM người gửi phiếu.
    - **`notifyPaymentPaid(db, id, actor)`**: bắn sự kiện **`payment_paid`** kèm ảnh biên nhận (`PAID_RECEIPT_KIND`) vào nhóm (bỏ qua nếu phiếu `internal`) + DM người gửi phiếu.
  - Cập nhật `pendingNotice`: bỏ `event: { eventType: 'payment_request', ... }` dự phòng (tin chờ duyệt chỉ chọn nhóm tại bước duyệt ở `/workflows` cho khỏi chồng chéo).
  - Cập nhật `announceSaved`: phiếu không có bước chờ duyệt → gọi `notifyPaymentApproved(db, id, actor)`.
- [x] **`src/modules/payments/server/requests/service.ts`:**
  - Trong `registerWorkflowHandler('payment_requests', 'pay', ...)`: thêm hook **`decided`**:
    - Khi `row.status === 'approved'`: nạp thông tin người duyệt cuối (`row.decidedBy`) rồi gọi `notifyPaymentApproved(db, row.recordId!, deciderCtx)` để **nhóm Telegram nhận ngay tin mới `ĐÃ DUYỆT · CHỜ CHI`** (song song với việc Sườn sửa tin chờ duyệt cũ và nhắn DM người chi).
- [x] **`src/modules/payments/server/requests/actions.ts`:**
  - `payPaymentRequestAction`: gọi `runAfterSafe(() => notifyPaymentPaid(db, id, ctx))`.

### Bước 3 · Đồng bộ Ứng lương vào chung 2 sự kiện `payment_approved` & `payment_paid`
- [x] **`src/modules/hr-payroll/server/adjustments/notify.ts` & `requests.ts`:**
  - Đổi `notifyAdvanceToPay` thành **`notifyAdvanceApproved(db, row, approvedByName?)`**: bắn sự kiện **`payment_approved`** vào nhóm (nội dung rõ là `Ứng lương · <Tên NV>`, số tiền, ngày cần, lý do, nút mở `/payments`) + DM cho người có quyền `payment_requests.pay`.
  - Trong `registerWorkflowHandler('hr_payroll', 'create_advance', ...)` (`requests.ts`): thêm hook **`decided`**:
    - Khi `row.status === 'approved'`: gọi `notifyAdvanceApproved(db, await advanceOf(db, row.recordId!), deciderName)` để **duyệt xong ứng lương tự báo ngay vào nhóm Chờ chi**.
  - Trong `requestSalaryAdvance`: khi tắt quy tắc duyệt (vào thẳng `pending`) → gọi `notifyAdvanceApproved(db, created)`.
- [x] **`src/modules/hr-payroll/server/payroll/advance-notify.ts`, `src/modules/approvals/server/actions.ts`, `src/modules/hr-payroll/ui/pay-advance-dialog.tsx`:**
  - Cập nhật `notifyAdvancePaid`: gửi qua sự kiện chung **`payment_paid`** (kèm album ảnh biên nhận `advance_receipt` + ghi chú) và nhắn DM cho nhân viên nhận ứng lương; **không ném lỗi đỏ** khi chưa bật quy tắc Telegram (chỉ lặng lẽ bỏ qua giống `notifyPaymentPaid` để không làm gián đoạn thao tác chi).
  - `payApprovedAdvanceAction` (`approvals/server/actions.ts`): **tự động** gọi `runAfterSafe(() => notifyAdvancePaid(...))` sau khi chi thành công (không cần chờ cờ `alsoNotify`).
  - `PayAdvanceDialog` (`pay-advance-dialog.tsx`): **bỏ ô tick `"Báo vào nhóm Telegram"`** cho đồng nhất 100% với `PayDialog` của Đề nghị chi (vẫn giữ ô Ghi chú tuỳ chọn và `PhotoPicker` đính ảnh biên nhận).
- [x] **Dọn mã thừa & câu thông báo đường dẫn cũ:**
  - Xoá `notifySalaryAdvancePaidAction` không còn nút UI nào gọi khỏi `src/modules/hr-payroll/server/payroll/actions.ts` và `src/modules/hr-payroll/actions.ts`.
  - Sửa 2 thông báo lỗi ghi đường dẫn cũ (`Cài đặt → Thông báo Telegram` → `Quy trình & Telegram`) trong `src/modules/hr-payroll/server/payroll/actions.ts` và `src/modules/hr-schedule/server/schedule/notice.ts`.

### Bước 4 · Cập nhật Test & Kiểm định
- [x] Cập nhật & bổ sung test:
  - `tests/integration/payment-requests.test.ts` (hoặc test Telegram mới): kiểm chứng đủ 3 mốc cho Đề nghị chi — **duyệt xong bước cuối** gọi `payment_approved`, **lập phiếu tắt duyệt** gọi `payment_approved`, **bấm `Xác nhận đã chi`** gọi `payment_paid` kèm ảnh biên nhận; phiếu `internal` không bắn ra nhóm.
  - `tests/integration/hr-advance-request-telegram.test.ts` & `tests/integration/advance-paid-telegram.test.ts`: kiểm chứng **duyệt ứng lương xong** bắn `payment_approved`, **bấm chi ứng lương** tự bắn `payment_paid` kèm ảnh biên nhận (không phụ thuộc `alsoNotify` hay `notifySalaryAdvancePaidAction`).
  - Test migration chuyển `payment_request` & `salary_advance_paid` sang `payment_approved` & `payment_paid`.
- [x] Chạy `npm run db:migrate`, `npm run db:check`, `npm run typecheck`, `npm run lint`, `npm run format:check`, và `npm test`.

---

## 3. Ghi chú sau khi làm (28/12/2026)

- Đã làm đủ 4 bước. `npm test`: 2238 test qua, 5 bỏ qua; typecheck, lint, format:check, db:migrate, db:check đều qua. Chưa chạy e2e, chưa gửi thử tin thật.
- **Cần cài trên giao diện:** nhóm chỉ nhận tin Đã duyệt · Chờ chi khi có quy tắc cho sự kiện này ở `/workflows/telegram`. Quy tắc "Yêu cầu thanh toán" tự chuyển; quy tắc "Yêu cầu ứng lương" không tự chuyển.
- Tin chờ duyệt của phiếu chi chỉ vào nhóm chọn tại bước duyệt ở `/workflows`; bước chưa chọn nhóm thì chỉ người duyệt nhận tin riêng. Ứng lương vẫn dự phòng theo quy tắc "Yêu cầu ứng lương".
- Quy tắc "Đã chi ứng lương" chuyển sang Đã chi tiền và dùng mẫu mặc định (mẫu tự soạn cũ dùng biến khác). Mẫu tự soạn của "Yêu cầu thanh toán" được giữ, bản Đã chi thêm dòng Người chi.
- Nhóm từng tắt "Yêu cầu thanh toán" mà bật "Đã chi ứng lương" thì nay nhận cả tin Đã chi của phiếu chi.
- Khi duyệt xong, người gửi nhận hai tin riêng: kết quả duyệt và Đã duyệt · Chờ chi.
- Tin riêng cho nhân viên nhận ứng không kèm nút Mở phiếu vì họ không mở được Đề nghị chi.
