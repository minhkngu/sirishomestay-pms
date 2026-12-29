# Kế hoạch thiết kế lại module Đề nghị chi (`/payments`) theo Lõi Mới (Sườn Tinh Gọn)

**Ngày lập:** 28/12/2026  
**Mục tiêu:** Đưa **Đề nghị chi** về chạy thuần 100% trên **Sườn Tinh Gọn** (`TableRegistry` · Phân quyền 3 tầng · `workflow_rules` + `record_approvals` + 1 bộ Telegram `wf:`), xoá sạch các lớp quyền/cài đặt/thông báo duyệt cũ đang chồng chéo, **nhưng giữ nguyên 100% nghiệp vụ tài chính lõi** (gộp nhiều khoản nguồn, khoá nguồn `payment_request_sources`, phiếu chỉ tổng, phụ phí, điều chỉnh giá, chi hỗn hợp từng dòng, trừ Quỹ kế toán, che STK, phiếu nội bộ).

---

## 1. Năm điểm chắp vá cũ của `payments` cần cắt bỏ

| Phần cũ đang lệch với Lõi Mới | Vấn đề thực tế | Thiết kế mới theo Lõi Mới |
|---|---|---|
| **1. Mã quyền thừa `payment_requests.direct`** (*Lập phiếu không cần duyệt*) | Chồng chéo với `bypassForApprovers`, `minAmount`, `facilityIds` của `workflow_rules` (chỉnh ở `/workflows` bị quyền `direct` phá luật, hoặc ngược lại). | **Xoá hẳn `payment_requests.direct`** khỏi `TableRegistry` & Phân quyền. Mọi quy tắc "ai/khoản nào bỏ qua bước duyệt" cấu hình duy nhất tại `/workflows` (`minAmount`, `facilityIds`, `onlyNonInternal`, `bypassForApprovers`). |
| **2. Trạng thái phiếu tách khỏi `workflow_rules` & chia 2 trang sửa rối rắm** | Nhân viên lập phiếu ở `/payments`, phiếu biến mất sang `/approvals`; phải dán 3 dòng hướng dẫn dài ngoằng (*"Trang này không sửa phiếu, sang trang Duyệt để sửa..."*); phải giữ 2 route `/payments/[id]` và `/approvals/payments/[id]` với cờ `approvalOnly` rối rắm. | **Phân vai rõ mà không giấu phiếu:**<br>• `/payments` quản toàn bộ vòng đời phiếu với **3 tab rõ ràng**: `Chờ duyệt` (phiếu mình gửi hoặc trong phạm vi, thấy ngay đang chờ Bước 1 hay Bước 2, sửa/rút/gửi lại được ngay trước khi duyệt xong) · `Chờ chi` (đã qua hết bước duyệt → **nút `Xác nhận đã chi` tự hiện** cho người có quyền cột `paid`) · `Đã chi`.<br>• `/approvals` thuần duyệt (xem chi tiết + Timeline nhiều bước + Duyệt / Từ chối). |
| **3. Bộ cài đặt & gửi tin duyệt riêng (`approval-settings.ts`, `approval-settings.tsx`, `notify.ts` 312 dòng)** | Trộn 3 nguồn cấu hình Telegram (`workflow_rules` + `app_settings.approval_settings` + `telegram_notification_rules`), phải bật cờ ngoại lệ `ownNotices: true` trong workflow handler. | **Dùng thẳng bộ Telegram duyệt chung (`wf:`) của Sườn** cho toàn bộ bước *Chờ duyệt → Bước 2 → Duyệt xong / Từ chối* (chỉ bổ sung đính ảnh chứng từ qua `handler.photos` của Sườn và giữ nút nhắc duyệt có giãn cách giờ).<br>**Chỉ giữ 1 hàm gọn (~60 dòng)** cho sự kiện **Đã chi** (kèm ảnh biên nhận chi) đi qua `telegram_notification_rules` chuẩn. **Xoá sạch `approval-settings.ts`, `approval-settings.tsx`, `server/settings/*`.** |
| **4. Vòng lặp N+1 trong `listRequests` ([service.ts:435](file:///Users/minhkhoa/Library/Siris%20App/siris-pms/src/modules/payments/server/requests/service.ts#L435))** | Chạy `for (const r of visible) await canDecideRecord(...)` tốn hàng chục câu SQL mỗi lần mở `/payments` dù trang `/payments` không hề có nút Duyệt. | Bỏ hoàn toàn vòng lặp `canDecideRecord` khỏi `listRequests`; lấy trạng thái bước chờ của danh sách bằng **1 câu `SELECT` batch duy nhất** từ `record_approvals` theo `inArray(recordId, ids)`. |
| **5. Quyền `payment_requests.approve` vẫn cài cứng trong `canSeeRequest` / `canSeeBank` / `canHandleInternal`** | Lẫn lộn giữa Phân quyền bảng (WHO) và Người duyệt trong `workflow_rules` (WHEN). | `canSeeRequest` & `canSeeBank` kiểm theo **Phân quyền 3 tầng** (`payment_requests` / `payment_requests:view` / `payment_requests.paid` / `payment_requests.internal`) + **Người đang nằm trong chuỗi duyệt của phiếu đó** (`record_approvals`). |

---

## 2. Kiến trúc mới của `Đề nghị chi` (Gọn, chuẩn Sườn Tinh Gọn)

### 2.1. Phân quyền trên `TableRegistry` (`payment_requests`) — Chỉ còn đúng 2 cột chức năng
Bỏ `direct` và `approve`, bảng `Đề nghị chi` chỉ còn:
- **Quyền Bảng & Dòng:** `Không truy cập` · `Chỉ xem` · `Được sửa` *(lập/sửa/xoá phiếu)* · `Quản trị`, kèm phạm vi dòng (`Của tôi` · `Cơ sở được giao` · `Tất cả`) và công tắc `Gồm phiếu nội bộ`.
- **2 Cột chức năng thật:**
  1. `paid` (**Xác nhận đã chi & chứng từ**) — kiểm nút **`Xác nhận đã chi`**, sửa/hoàn tác phiếu đã chi, xem STK ngân hàng, đính biên nhận.
  2. `internal` (**Phiếu nội bộ**) — tạo & xem phiếu gắn thẻ `Nội bộ`.

### 2.2. Vòng đời chuẩn 100% theo `workflow_rules` (`unlock_action` trên nút `pay`)
```text
[1. Nhân viên lập phiếu (/payments/new)]
        │
        ▼  gọi submitApproval('payment_requests', 'pay', ...)
   ├── Không khớp bước duyệt nào ở /workflows (tắt duyệt / dưới mức tiền / bypass)
   │      ──► status = 'approved' (Chờ chi ngay!)
   │          Nút [Xác nhận đã chi] tự hiện ra cho Kế toán + (tuỳ chọn) báo Telegram Kế toán
   │
   └── Khớp 1 hoặc nhiều bước duyệt ở /workflows (Bước 1 → Bước 2 → Bước 3)
          ──► status = 'pending' (Chờ duyệt · hiện rõ "Chờ Bước 1: Quản lý")
          ──► Bộ Telegram chung (wf:) gửi tin kèm ảnh chứng từ + nút [✅ Duyệt] [❌ Từ chối]
          │
          ├── Duyệt xong Bước 1 (còn Bước 2) ──► tự đóng tin Bước 1, mở Bước 2 & nhắn Bước 2
          ├── Duyệt xong bước cuối           ──► status = 'approved' (Chờ chi)
          │                                      Nút [Xác nhận đã chi] TỰ HIỆN RA cho Kế toán
          │                                      + notifyNextActor nhắc Kế toán vào chi!
          └── Bị Từ chối (ở bất kỳ bước nào) ──► status = 'returned' + lý do
                                                 Người gửi sửa & gửi lại ngay → chạy lại từ Bước 1
        │
        ▼
[2. Kế toán bấm nút "Xác nhận đã chi" (/payments)]
   • Máy chủ kiểm 2 chốt: can(ctx, 'payment_requests.pay') + assertWorkflowUnlocked('payment_requests', 'pay', id)
   • Ghi chi (Chuyển khoản / Tiền mặt trừ Quỹ kế toán / Chi hỗn hợp từng dòng) + ảnh biên nhận
   • status = 'paid' + gửi tin Telegram "Đã chi" kèm ảnh biên nhận
```

### 2.3. Thiết kế giao diện `/payments` mới (dễ hiểu ngay với nhân viên)
- **3 tab rõ ràng trên `/payments`:**
  - **`Chờ chi (N)`** *(mặc định cho Kế toán / người có quyền `paid`)*: các phiếu đã duyệt xong (+ mục Ứng lương chờ chi) sẵn sàng bấm **`Chi`**.
  - **`Chờ duyệt (N)`** *(mặc định cho nhân viên chỉ lập phiếu)*: hiện các phiếu đang chờ duyệt (kèm chip bước hiện tại vd. `Chờ Quản lý duyệt` / `Chờ Giám đốc duyệt`) và phiếu `Bị từ chối` (có nút **`Sửa, gửi lại`** ngay tại chỗ!).
  - **`Đã chi (N)`**: tra cứu phiếu đã chi, tổng đã chi theo bộ lọc, ảnh biên nhận, sửa/hoàn tác chi (theo quyền `paid`).
- **Thống nhất 1 component chi tiết phiếu (`RequestDetail`):**
  - Bỏ sạch logic rối rắm dựa trên `direct` và đoạn 3 gạch đầu dòng hướng dẫn chữa cháy ở `PaymentList`.
  - Mở từ `/payments`: hiện **Timeline tiến độ duyệt** (lấy từ `record_approvals`), nút `Sửa / Gửi lại / Rút phiếu` khi chưa duyệt xong, và nút **`Xác nhận đã chi`** khi đã mở khoá.
  - Mở từ `/approvals`: cùng component đó ở chế độ thuần duyệt (`approvalOnly`), hiện nút **`Từ chối` / `Duyệt`** ngay tại chỗ.
- **Điều chỉnh giá (`AdjustDialog`):** Ai là người duyệt bước hiện tại của phiếu (`canDecideStep`) thì được chỉnh giá trước khi bấm Duyệt (vẫn lưu lịch sử `adjustment` + `revision` như cũ).

---

## 3. Danh sách File Xoá · Sửa · Gọn lại

### Xoá sạch
- `src/modules/payments/domain/approval-settings.ts`
- `src/modules/payments/ui/approval-settings.tsx`
- `src/modules/payments/server/settings/service.ts` & `actions.ts`
- Quyền `payment_requests.direct` trong `src/domain/access.ts`, `src/domain/table-rules.ts`, `src/core/table-registry.ts` (kèm 1 migration nhỏ bỏ các dòng `field_key = 'direct'` trong `role_field_permissions`).
- Phần cài đặt `Duyệt chi` riêng trong `src/app/(app)/settings/page.tsx` & `settings-tabs.tsx`.

### Chỉnh & rút gọn
- `src/modules/platform/server/workflows/telegram.ts`: hỗ trợ `workflowHandler(row).photos?.(db, row)` để tin duyệt chung `wf:` tự gửi kèm ảnh chứng từ (dùng chung cho cả Đề nghị chi lẫn Sửa chấm công!).
- `src/modules/payments/server/requests/notify.ts`: rút từ **312 dòng xuống ~70 dòng** — chỉ còn gửi tin **`Đã chi` (kèm ảnh biên nhận)** theo `telegram_notification_rules`; toàn bộ tin chờ duyệt / duyệt / từ chối / nhắc người chi đi qua Sườn chung.
- `src/modules/payments/server/requests/service.ts`: bỏ `ownNotices: true`, bỏ vòng lặp N+1 `canDecideRecord` trong `listRequests`, lấy trạng thái bước duyệt bằng 1 batch query từ `record_approvals`.
- `src/modules/payments/server/requests/pay.ts`: thêm `await assertWorkflowUnlocked(tx, 'payment_requests', 'pay', id)` làm chốt cứng ở tầng máy chủ.
- `src/modules/payments/domain/payment-request.ts`: xoá `canSkipApproval` / `payment_requests.direct`; đơn giản hoá `canEditRequest`, `canAttach`, `canSeeBank`.
- `src/modules/payments/ui/payment-list.tsx` & `request-detail.tsx`: 3 tab `Chờ duyệt · Chờ chi · Đã chi`, hiện Timeline tiến độ duyệt, bỏ thông báo dài chữa cháy.

---

## 4. Lộ trình thực hiện (4 Bước gọn)

- [x] **Bước 1 · Nâng cấp Telegram Sườn hỗ trợ gửi ảnh (`handler.photos`) & gỡ `payment_requests.direct`:**
  - Cho `announceWorkflowStep` tự đính ảnh từ `workflowHandler.photos`, bỏ `ownNotices: true` của `payments`.
  - Xoá `payment_requests.direct` khỏi `TableRegistry` / `access.ts` / `table-rules.ts` (+ migration dọn `role_field_permissions`).
- [x] **Bước 2 · Rút gọn `payments` server (`service.ts`, `pay.ts`, `notify.ts`) & xoá `approval-settings`:**
  - Gắn `assertWorkflowUnlocked` trong `pay.ts`; bỏ vòng lặp N+1 ở `listRequests` (đọc batch bước duyệt từ `record_approvals`).
  - Rút gọn `notify.ts` chỉ còn sự kiện `Đã chi` (kèm ảnh biên nhận); xoá `approval-settings.*` và mục cài đặt duyệt chi cũ.
- [x] **Bước 3 · Làm lại giao diện `/payments` 3 tab (`Chờ duyệt · Chờ chi · Đã chi`) + Timeline:**
  - Nhân viên lập phiếu thấy ngay phiếu của mình trong tab `Chờ duyệt` (biết rõ đang chờ Bước 1 hay Bước 2, sửa/rút/gửi lại được ngay), duyệt xong phiếu tự chuyển sang `Chờ chi` và hiện nút `Xác nhận đã chi` cho Kế toán.
- [x] **Bước 4 · Cập nhật test & Kiểm định:**
  - Cập nhật `payment-requests.test.ts`, `payment-internal.test.ts`, `payment-resend.test.ts`, `approvals.test.ts`, `workflow-engine.test.ts` (kiểm đủ: tắt duyệt → vào thẳng Chờ chi; 2 bước duyệt nối tiếp → bước 1 xong chưa chi được → bước 2 xong mở nút Chi; gửi kèm ảnh chứng từ qua Telegram `wf:`).

---

## 5. Kết quả (28/12/2026)

Xong cả 4 bước. Chưa commit.

**Đã kiểm:** typecheck và lint sạch; `npm test` 2237 ca qua, 5 ca bỏ qua sẵn; build production được; migration 0141 đã chạy trên DB thử (`db:check` ok); soi trình duyệt ba tab, popup phiếu, trang Duyệt.

**Chưa kiểm:** e2e (cần database demo riêng); gửi tin Telegram thật; Tiến độ duyệt trên một phiếu chi có bước (phiếu mẫu đều là đơn cũ, không gắn bước).

**Khác kế hoạch hoặc cần biết:**

| Việc | Đã làm | Ảnh hưởng |
|---|---|---|
| Ảnh trong tin chờ duyệt | Dùng `notice` kèm `detail`, không thêm `handler.photos` | Như nhau với người dùng |
| Quyền `approve` | Không có cột trong bảng quyền; mã vẫn suy ra ngầm từ quy trình | Bảng quyền chỉ còn 2 cột |
| Quản trị viên | Theo quy tắc như mọi người | Muốn bỏ qua duyệt thì bật ở quy tắc |
| Phiếu đã duyệt | Chỉ quản trị viên sửa | Người khác xoá rồi lập lại |
| Cài đặt duyệt chi cũ | Bỏ cả nhóm, người nhận, mẫu tin, số giờ gửi lại | Muốn có tin Đã chi vào nhóm thì tạo thông báo Yêu cầu thanh toán; gửi lại cố định 12 tiếng |
| Rút phiếu | Là xoá phiếu | Không có trạng thái Đã rút |
| Đơn cũ | Không hiện Tiến độ duyệt | Chỉ phiếu gửi từ nay mới có |
| Cột `payment_requests.telegram_messages` | Không còn dùng, chưa xoá | Không |

---

## 6. Bổ sung — Gỡ bẫy kiểm quyền chéo bảng ở nút `Xác nhận đã chi` & `Hoàn tác chi`

### Vấn đề
Hiện tại khi người có quyền `payment_requests.pay` bấm **`Xác nhận đã chi`** (`payRequest`), hệ thống gọi các hàm ghi sổ hệ quả bằng chính `ctx` của người bấm và bị chặn ngược nếu người đó không có quyền sửa ở bảng đích:
- `addExpense` (`src/modules/cashbook/server/cashbook/service.ts`) đòi quyền sửa `cashbook` (và đòi `Tất cả cơ sở` nếu là khoản Chung `facilityId = null`).
- `recordPurchasePayment` (`src/modules/purchasing/server/purchases/service.ts`) đòi quyền sửa `purchasing` qua `loadPurchase`.
- `reimburseStaffAdvances` (`src/modules/short-term/server/cash-fund/service.ts`) đòi quyền sửa `operating_cash` + cột `advance`.
- Tương tự ở chiều hoàn tác (`undoPaidRequest`): `reopenPaidRequest` (`payout-edit.ts`) mới bỏ qua quyền `cashbook` (quên `operating_cash` và `purchasing`); `deleteRequest` (`service.ts`) mới bỏ qua `cashbook` và `operating_cash` (quên `purchasing`).

Hậu quả: muốn Kế toán bấm được `Đã chi` / `Hoàn tác chi`, admin bị ép cấp thừa quyền sửa cả `Mua hàng`, `Quỹ tiền mặt`, và `Thu chi`.

### Nguyên tắc chuẩn theo Lõi Mới
- Toàn bộ thao tác **Chi tiền** và **Hoàn tác / Mở lại / Xoá phiếu đã chi** chỉ kiểm quyền **tại chính `Đề nghị chi`**:
  - `payRequest`: `canPay(ctx, row)` (`payment_requests.pay` + phạm vi cơ sở + nội bộ) + `assertWorkflowUnlocked(tx, 'payment_requests', 'pay', row.id)`.
  - `reopenPaidRequest`: `canManagePaidPayout(ctx, row)`.
  - `deleteRequest`: `canDeleteRequest(ctx, row)`.
- Sau khi qua chốt quyền tại `Đề nghị chi`, mọi lệnh ghi sổ / gỡ sổ hệ quả sang các phân hệ khác chạy với `skipPermission: true` (giống cách `spendFinanceCash` đang làm). Các luật nghiệp vụ (đủ số dư, còn nợ, chưa vào kỳ lương, lô mua đã duyệt…) vẫn giữ nguyên 100%.

### Bước 5 · Gỡ kiểm quyền chéo bảng khi Chi & Hoàn tác chi
- [x] **Cashbook (`src/modules/cashbook/server/cashbook/service.ts`):**
  - Thêm tham số tuỳ chọn `options?: { skipPermission?: boolean }` vào `addExpense`; khi `options?.skipPermission` là `true`, bỏ qua `assertCashFacility(ctx, data.facilityId)` (vẫn giữ `assertRoomInFacility` và audit).
- [x] **Purchasing (`src/modules/purchasing/server/purchases/service.ts`):**
  - Thêm chế độ `skipPermission?: boolean` cho `loadPurchase` (nội bộ), và truyền `options?: { skipPermission?: boolean }` từ `recordPurchasePayment` & `removePurchasePayment` vào `loadPurchase` (vẫn giữ `NotFoundError`, `assertApprovedForNextStep` và audit).
- [x] **Short-term cash fund (`src/modules/short-term/server/cash-fund/service.ts`):**
  - Thêm tham số tuỳ chọn `options?: { skipPermission?: boolean }` vào `reimburseStaffAdvances`; khi `true`, bỏ qua `assertColumn` + `assertCan` (đồng bộ với `undoReimburseStaffAdvance` sẵn có).
- [x] **Payments (`pay.ts`, `undo.ts`, `payout-edit.ts`, `service.ts`):**
  - `src/modules/payments/server/requests/pay.ts`: truyền `{ skipPermission: true }` cho `addExpense` (trong `writeLine`, `writeLump`, `writeSurcharge`), `recordPurchasePayment` và `reimburseStaffAdvances`.
  - `src/modules/payments/server/requests/undo.ts`: gộp 2 cờ lẻ thành `options?: { skipPermission?: boolean }` (hoặc bổ sung `skipPurchasePermission?: boolean`) và truyền `{ skipPermission: true }` xuống cả `removeRequestExpenses`, `removePurchasePayment`, `undoReimburseStaffAdvance`.
  - `src/modules/payments/server/requests/payout-edit.ts` (`reopenPaidRequest`) & `src/modules/payments/server/requests/service.ts` (`deleteRequest`): bật bỏ qua quyền đích đầy đủ cho cả 3 loại (`cashbook`, `purchasing`, `operating_cash`).
- [x] **Test kiểm chứng (`payment-requests.test.ts`):**
  - Thêm ca kiểm thử cho người dùng **chỉ có quyền `payment_requests` (xem + cột `paid`)**, **KHÔNG có quyền `cashbook`, `purchasing`, `operating_cash`**:
    1. Bấm `payRequest` thành công cho cả 4 loại khoản (chi thường / khoản Chung `facilityId = null`, lô mua hàng, hoàn ứng nhân viên, phiếu chỉ tổng có phụ phí).
    2. Bấm `reopenPaidRequest` và `deleteRequest(..., refund = true)` hoàn tác thành công cả 3 loại nguồn mà không bị `ForbiddenError`.

---

## 7. Kết quả Bước 5 (28/12/2026)

Xong. Chi, hoàn lại để chi lại và xoá phiếu đã chi chỉ còn kiểm quyền ở Đề nghị chi. Chưa commit.

**Đã kiểm:** `npx vitest run tests/integration/payment-requests.test.ts` 44/44 ca qua; hai ca mới hỏng vì `ForbiddenError` trước khi sửa.

**Chưa kiểm:** typecheck, lint, format, cả bộ test và e2e chưa chạy lại sau bước này; chưa bấm thử trên trình duyệt.

**Khác kế hoạch hoặc cần biết:**

- Hoàn ứng còn một lớp chặn theo cơ sở (`assertCanOnRecord` trong `reimburseInTx`) mà kế hoạch không nêu; đã bỏ qua cùng hai lớp kia.
- Ca test cũ “người chi thiếu quyền Thu chi thì phiếu giữ nguyên Chờ chi” trái với yêu cầu mới nên được thay bằng ba ca mới.
- Người chi chỉ được giao một số cơ sở giờ chi được cả phiếu có khoản Chung (trước đây Thu chi và Mua hàng chặn). Riêng phiếu chỉ tổng toàn khoản Chung vẫn cần phạm vi tất cả cơ sở.
- Mô tả quyền Chi tiền trong bảng quyền đã sửa theo phạm vi mới.

---

## 8. Bổ sung — Đồng nhất giao diện Đề nghị chi (`/payments`) theo chuẩn toàn app

**Mục tiêu:** Khớp 100% quy ước trong `docs/front-end-design.md` (Đầu trang → Dải tổng quan → Tab → Thanh tìm kiếm + Bộ lọc → Bảng → Phân trang) và xoá sạch các điểm lệch giữa 3 tab, giữa **Phiếu chi** vs **Ứng lương**, và trong **Chi tiết phiếu**.

### Bước 6 · Chuẩn hoá giao diện `/payments`, `PayableAdvances` & `RequestDetail`
- [x] **1. Đầu trang chuẩn (`src/modules/payments/ui/payment-list.tsx`):**
  - Đổi sang `PageHeader` chuẩn (`@/components/page-header`) có `description` 13px (`max-md:hidden`), bỏ thẻ `<p className="-mt-2 text-sm ...">` viết rời bên ngoài.
- [x] **2. Dải tổng quan & số đếm nhất quán (`src/app/(app)/payments/page.tsx`, `payment-list.tsx`):**
  - `payments/page.tsx` tải luôn `paidAdvances` cùng `Promise.all` để số tổng và số đếm ở tab **`Đã chi`** luôn đúng ngay từ lần mở trang đầu tiên.
  - Khớp **4 ô đầy hàng** trên `SummaryStrip` (không để ô trắng thừa bên phải trên desktop):
    1. **Chờ chi** *(đặt đầu tiên cho người chi — khớp quy tắc `data-stats` điện thoại)* = tổng phiếu `approved` + `advancesDue.total` (kèm `detail`: số khoản).
    2. **Chờ duyệt** = tổng phiếu `pending` (kèm `detail`: số phiếu).
    3. **Bị từ chối** = tổng phiếu `returned` (kèm `detail`: số phiếu cần sửa gửi lại) — hoặc **Tổng đã chi tháng này** tuỳ dữ liệu, miễn đủ 4 ô có nghĩa, không ô trống.
    4. **Đã chi** = tổng phiếu `paid` (theo bộ lọc hiện hành) + tổng `paidAdvances` khớp bộ lọc.
  - Số đếm trên 3 tab **`Chờ duyệt · Chờ chi · Đã chi`** cộng nhất quán cả phiếu chi lẫn ứng lương (ở cả `Chờ chi` lẫn `Đã chi`).
- [x] **3. Chuyển tab mượt tại client + Ô tìm kiếm nhanh + Phân trang (`payment-list.tsx`):**
  - Thay `FilterChips` (reload cả Server Component và xoá mất bộ lọc) bằng **`ParamChips`** (`param="status"`, đọc qua `useListParam('status')`) — vẫn giữ URL `?status=...` để F5/chia sẻ nhưng đổi tab tức thì và không làm mất điều kiện lọc.
  - Thêm **ô tìm kiếm nhanh `Input`** (tìm theo mã phiếu, tiêu đề/loại, người nhận, người gửi, cơ sở — áp dụng cho **cả bảng Phiếu chi lẫn bảng Ứng lương**) đặt ngang hàng với nút **`Bộ lọc`** trong thanh lọc (`h-9`, ô tìm kiếm chiếm cả hàng trên điện thoại đúng chuẩn `front-end-design.md`).
  - Gắn **`usePager` + `<Pager />`** cho bảng Phiếu chi (đặc biệt cần ở tab `Đã chi`).
- [x] **4. Cột bảng đúng mục đích từng tab & màu trạng thái rõ ràng (`payment-list.tsx`, `status.tsx`):**
  - Tab **`Chờ duyệt`**: hiện cột `Trạng thái` (kèm bước chờ / lý do từ chối) + `Ngày gửi`.
  - Tab **`Chờ chi`**: bỏ cột `Trạng thái` thừa, giữ `Ngày gửi`.
  - Tab **`Đã chi`**: đổi cột `Ngày gửi` thành **`Ngày chi`** (`formatDateVN(todayVN(r.paidAt))`) và thêm cột **`Hình thức chi`** (`Chuyển khoản` / `Tiền mặt` / `Hỗn hợp`) cho khớp với các trường lọc đã có.
  - Phân tách màu chip trong `status.tsx`: `pending` = `warn` (vàng — đang chờ duyệt), `approved` = `info` (xanh dương — đã duyệt, chờ chi), `returned` = `danger` (đỏ — bị từ chối), `paid` = `ok` (xanh lá — đã chi).
- [x] **5. Đồng nhất bảng `Ứng lương` với bảng `Phiếu chi` (`src/modules/hr-payroll/ui/payable-advances.tsx`, `payment-list.tsx`):**
  - Hiện tiêu đề phụ nhất quán cho cả 2 khối khi cùng xuất hiện trên tab **`Chờ chi`** lẫn tab **`Đã chi`** (`Phiếu chờ chi (N) · … ₫` / `Ứng lương chờ chi (N) · … ₫` và `Phiếu đã chi (N) · … ₫` / `Ứng lương đã chi (N) · … ₫`).
  - Thống nhất nhãn nút chính giữa 2 bảng: cùng ghi **`Xác nhận đã chi`** (hoặc cùng ghi **`Chi tiền`**, một tên duy nhất trên cả trang).
  - Gom thao tác phụ (Sửa / Chuyển về chờ chi / Xoá) của `PayableAdvances` vào cùng kiểu **`RowMoreMenu` (`⋯`)** như `RequestRowActions`, giữ bảng thẳng hàng gọn gàng trên cả desktop lẫn điện thoại.
  - Truyền từ khoá tìm kiếm từ `PaymentList` sang `PayableAdvances` (hoặc lọc chung trước khi hiển thị) để ô tìm kiếm hoạt động đồng bộ cho cả 2 bảng.
- [x] **6. Làm gọn chi tiết phiếu (`src/modules/payments/ui/request-detail.tsx`):**
  - Đồng bộ kiểu hiển thị giữa khối **Tiến độ duyệt (`ApprovalTimeline`)** và khối **Lịch sử sự kiện** (cùng card `rounded-2xl border border-border/80 bg-card`, cùng kiểu trục dọc 1px và chấm tròn chuẩn `front-end-design.md`), tránh cảm giác 2 kiểu giao diện ghép vào nhau.
  - Giữ bố cục nút đầu trang nhất quán: chỉ tối đa 1 nút chính (`Button` đặc) + nút phụ (`outline`) + menu `⋯`, không để nút `Sửa` lúc đứng ngoài lúc trốn vào `⋯` một cách khó đoán.
- [x] **7. Kiểm tra trên trình duyệt & chốt:**
  - Chạy typecheck, lint, test (`payment-requests.test.ts` + test liên quan).
  - Mở kiểm tra thực tế trên cả desktop & mobile viewport cho 3 tab `Chờ duyệt · Chờ chi · Đã chi`, tìm kiếm, đổi tab không reload, bảng Ứng lương đi kèm và popup Chi tiết phiếu.

## 9. Kết quả Bước 6 (28/12/2026)

Đã làm đủ 7 mục. Đây là Bước 6 thêm vào sau; lần làm trước đó được gọi nhầm là "bước 6" thực ra là Bước 5.

Chỗ làm khác hoặc thêm so với chữ ở mục 8:

- Bỏ hẳn nút `Xem và duyệt` ở danh sách và trang phiếu (yêu cầu thêm khi xem lại): duyệt chỉ làm ở trang Duyệt. Tin Telegram chờ duyệt vốn đã mở trang Duyệt.
- Chip `Chờ chi` dùng tông `blue`, không phải `info`: `info` trong app là xanh thương hiệu, gần trùng `ok` của `Đã chi`.
- Ảnh biên nhận ứng lương đọc bằng một câu truy vấn cho cả danh sách (trước là mỗi khoản một câu), vì trang nay nạp khoản đã chi ngay từ đầu.
- Thêm `src/components/timeline.tsx` cho Tiến độ duyệt và Lịch sử dùng chung. Trang Duyệt dùng cùng `ApprovalTimeline` nên cũng đổi theo.
- Bảng ứng lương đã chi đổi cột `Ngày ứng` thành `Ngày chi` (dữ liệu vốn là ngày chi); bảng chờ chi bỏ cột `Hình thức chi` luôn trống.
- Người được chi thấy ô đầu dải tổng quan là `Chờ chi`; người khác thấy `Chờ duyệt`.

Giới hạn còn lại: danh sách ứng lương đã chi chỉ lấy 50 khoản gần nhất (giới hạn sẵn có), nên ô `Đã chi`, số đếm trên tab và ô tìm kiếm chỉ tính trong 50 khoản đó. Phiếu chi thì tính đủ.

Đã kiểm:

- `npm run typecheck`, `npm run lint`: sạch.
- Test đề nghị chi, ứng lương, duyệt và liên quan: 193 ca qua, 1 ca bỏ qua sẵn. `tests/unit`: 874 ca qua.
- Trình duyệt, máy tính và điện thoại (375px): ba tab, đổi tab không tải lại, tìm không dấu, popup chi tiết đóng lại vẫn giữ tab và từ khoá, bảng ứng lương.

Chưa kiểm: E2E (đã sửa `approvals.spec.ts`, `hr.spec.ts` theo nhãn và tab mới nhưng chưa chạy), bấm chi thật, và phân trang nhiều trang (dữ liệu thử chưa đủ dòng).

---

## 10. Bổ sung — Bỏ hoàn toàn khái niệm Duyệt ra khỏi Đề nghị chi

**Nguyên tắc cốt lõi:** `Đề nghị chi` (`/payments`) là một **bảng dữ liệu chi tiền thuần túy**, chỉ có **2 trạng thái thật của tiền: `Chờ chi` (`open`) và `Đã chi` (`paid`)**. Mọi khái niệm duyệt (có cần duyệt không, mấy bước, ai duyệt, từ chối, lý do từ chối, gửi tin duyệt Telegram) thuộc **100% về Sườn Quy trình (`/workflows` + `/approvals` + `record_approvals`)**.

### Bước 7 · Gỡ sạch khái niệm Duyệt khỏi `payments` (DB, Quyền, Server & UI)
- [x] **1. Gọn schema `payment_requests` (`src/db/schema/payments.ts` + 1 migration):**
  - Chuẩn hoá `status` chỉ còn **2 giá trị**: `'open'` (*Chờ chi*, default mới) và `'paid'` (*Đã chi*). Migration chuyển mọi dòng `status != 'paid'` về `'open'`.
  - Xoá 4 cột duyệt cũ không còn thuộc `payment_requests`: `return_reason`, `approved_by`, `approved_at`, `telegram_messages` (toàn bộ trạng thái bước duyệt, người duyệt, lý do từ chối, tin Telegram đã nằm trong `record_approvals`).
- [x] **2. Xoá mã quyền `payment_requests.approve` & tách `paid` khỏi `internal`:**
  - Xoá `'payment_requests.approve'` khỏi `src/domain/access.ts`, `src/modules/platform/server/workflows/codes.ts`, `src/modules/platform/server/telegram/share.ts`, `src/modules/users/domain/advanced-permissions.ts`, và dọn luôn file thừa `src/domain/approval-rules.ts` (nếu không còn ai dùng).
  - Trong `src/modules/payments/domain/payment-request.ts`:
    - Xoá `canApprove`, `canReturn`, `canAdjustPrice`, `canResendRequest`, `RESEND_HOURS`, `resendAvailableAt`.
    - **Tách `canHandleInternal` khỏi `payment_requests.pay`:** chỉ còn `ctx.isAdmin || can(ctx, 'payment_requests.internal')`.
    - Người chỉ có cột `paid` (`payment_requests.pay`) **chỉ** bấm `Xác nhận đã chi`, đính biên nhận, đổi phương thức chi / hoàn lại để chi lại trên phiếu trong phạm vi cơ sở mình thấy — **không** tự động thấy phiếu `Nội bộ`, **không** tự động có quyền xoá phiếu đã chi (`canDeleteRequest` cho phiếu `paid` chỉ dành cho Admin hoặc người có `payment_requests.internal`).
    - `canSeeBank(ctx, row, isApprover)`: người lập phiếu, người có `payment_requests.pay`, Admin, và **người đang được phân công duyệt phiếu đó** (`record_approvals` — truyền từ server) để khi mở ở `/approvals` vẫn soi được STK.
    - `canEditRequest`: chỉ khi `row.status === 'open'` (chưa chi), người lập phiếu hoặc Admin (sửa xong nếu có quy tắc duyệt ở `/workflows` thì Sườn tự huỷ đơn cũ và chạy lại từ Bước 1).
- [x] **3. Gỡ bỏ toàn bộ bộ máy duyệt riêng trong `payments` server (`service.ts`, `actions.ts`, `pay.ts`):**
  - **Xoá `queueApproval` fallback** ở `submitRequest`: khi tạo/sửa phiếu chỉ gọi `submitApproval(tx, ctx, approvalInput(row))`. Khi tắt hoặc không khớp quy tắc nào ở `/workflows` → không tạo đơn duyệt, phiếu sẵn sàng chi ngay!
  - **Xoá** `approveRequest`, `returnRequest`, `markApproved`, `applyApproval`, `approveSavedDirectly`, `applyReturn`, `resendRequest` và các server action duyệt riêng (`approvePaymentRequestAction`, `returnPaymentRequestAction`, `resendPaymentRequestAction`).
  - `registerWorkflowHandler('payment_requests', 'pay', ...)`:
    - `approved`: kiểm `assertStillOwed` + `assertRefundPhotos` và ghi event/audit (không đổi `status` của `payment_requests`).
    - `rejected`: chỉ ghi event/audit (trạng thái từ chối + lý do đọc thẳng từ `record_approvals`).
    - Xoá `fallback` (không còn `queueApproval`).
  - `payRequest` (`pay.ts`): kiểm `row.status === 'open'`, `canPay(ctx, row)`, `assertWorkflowUnlocked(tx, 'payment_requests', 'pay', row.id)`, `assertStillOwed`, `assertRefundPhotos`.
  - `listRequests` & `getRequest`: đọc trạng thái quy trình từ `record_approvals` (1 query batch theo `inArray(recordId, ids)`) trả về `workflowState: 'none' | 'pending' | 'rejected' | 'approved'`, `stepName`, `rejectReason`. Nút `Xác nhận đã chi` chỉ mở (`allowed.pay`) khi `canPay(ctx, r)` **và** `workflowState !== 'pending' && workflowState !== 'rejected'`.
  - Giữ **Điều chỉnh giá (`adjustPaymentLineAction`)** cho người duyệt bước hiện tại trên `/approvals` (kiểm bằng `canDecideRow` của `record_approvals` thay vì `payment_requests.approve`). Trên `/approvals/payments/[id]`, nút `Duyệt` / `Từ chối` gọi thẳng `decideApprovalAction` của Sườn.
- [x] **4. Gọn giao diện `/payments` về đúng 2 Tab (`Chờ chi · Đã chi`) (`payment-list.tsx`, `request-row-actions.tsx`, `request-detail.tsx`, `status.tsx`):**
  - **Bỏ tab `Chờ duyệt`**, chỉ giữ **2 tab** bằng `ParamChips`: **`Chờ chi (N)`** (`open` + ứng lương chờ chi) và **`Đã chi (N)`** (`paid` + ứng lương đã chi).
  - Cập nhật `SummaryStrip` 4 ô gọn theo 2 trạng thái: **`Sẵn sàng chi`** *(ô chính cho người chi)* · **`Đang vướng quy trình`** *(phiếu đang chờ bước ở `/workflows` / bị từ chối)* · **`Tổng chờ chi`** · **`Đã chi`**.
  - **Xoá hẳn** mục `Từ chối` và `Gửi duyệt lại` khỏi `RequestRowActions` và `RequestDetail` (chế độ `/payments`).
  - Trên tab `Chờ chi`: cột tiến độ quy trình chỉ hiện khi có ít nhất 1 phiếu đang vướng quy trình (chip `Chờ <bước>` hoặc chip đỏ `Bị từ chối` + lý do); phiếu sẵn sàng chi hiện nút **`Xác nhận đã chi`** cho Kế toán; phiếu bị từ chối hiện nút **`Sửa, gửi lại`** cho người lập.
- [x] **5. Cập nhật test & kiểm định:**
  - Cập nhật `payment-requests.test.ts`, `payment-internal.test.ts`, `approvals.test.ts`, `workflow-engine.test.ts` (bỏ ca phụ thuộc `payment_requests.approve` và `queueApproval`; thêm ca: tắt quy tắc ở `/workflows` → lập phiếu xong chi được ngay; người chỉ có `paid` không thấy phiếu `internal` và không xoá được phiếu đã chi).
  - Chạy `typecheck`, `lint`, `npm test`, migration trên DB dev và kiểm tra trên trình duyệt desktop + mobile.

---

## 11. Kết quả Bước 7 (28/12/2026)

Đã làm đủ 5 mục. Migration `0142` (chuyển dữ liệu) và `0143` (bỏ bốn cột duyệt) đã chạy trên DB thử; bốn cột cũ của 16 phiếu được chép ra tệp tạm trước khi xoá.

Chỗ làm khác hoặc thêm so với chữ ở mục 10:

- `src/domain/approval-rules.ts` còn nơi dùng nên giữ lại, chỉ bỏ mã `payment_requests.approve`.
- `workflow-engine.test.ts` không phải sửa.
- Nút `Duyệt`, `Từ chối` gọi `decideWorkflowAction` (tên thật của action trên Sườn).
- Thêm chốt số tiền: người duyệt đang xem số cũ (đơn vừa được chỉnh giá) thì phải tải lại trang.
- Người đứng tên duyệt mở được cả phần xem nhanh các khoản ở danh sách (lỗi do test bắt).
- Bỏ hẳn tính năng **Gửi duyệt lại** (nhắc duyệt qua Telegram) cùng test của nó.

Đổi hành vi cần biết:

| Việc | Từ nay |
|---|---|
| Người chỉ có quyền Chi tiền | Không thấy phiếu Nội bộ, không xoá được phiếu đã chi (muốn thì cấp Tài chính nội bộ) |
| Đơn đã duyệt đủ bước | Không từ chối được nữa, kể cả quản trị viên: sửa hoặc xoá phiếu |
| Phiếu đã duyệt, chưa chi | Người lập sửa được, quy trình chạy lại từ đầu |
| Đơn cũ trên DB thử | 6 phiếu vẫn chờ duyệt, 2 phiếu hiện Bị từ chối, 5 phiếu đã duyệt nay chi được |
| Người duyệt không có quyền Đề nghị chi | Không thấy phiếu ở `/payments`, vào trang Duyệt |

Còn lại: bảng `payment_telegram_prompts` không còn nơi dùng, chưa xoá.

Đã kiểm:

- `npm run typecheck`, `npm run lint`: sạch.
- `npm test`: 290 tệp, 2237 ca qua; 5 ca bỏ qua sẵn.
- `npm run db:migrate` trên DB thử: thành công; sau đó mọi phiếu ở `open` hoặc `paid`, hai phiếu bị từ chối còn lý do.
- Trình duyệt, máy tính và điện thoại (375px): hai tab, bốn ô tổng, cột Quy trình, popup phiếu bị từ chối, popup duyệt ở trang Duyệt.

Chưa kiểm: E2E (đã sửa `approvals.spec.ts` nhưng chưa chạy), bấm duyệt, từ chối, chi thật trên trình duyệt, tin Telegram thật, và dữ liệu mẫu (`scripts/seed/payments.ts` đã sửa, chưa chạy).
