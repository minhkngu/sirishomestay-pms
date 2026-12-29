# Kế hoạch Tổng dọn Lõi Siris (1 lần dứt điểm)

**Ngày lập:** 28/12/2026  
**Bối cảnh hiện tại:**  
- Sườn Tinh Gọn (`2026-12-27-suon-tinh-gon-siris.md`), thiết kế lại Quản trị (`2026-12-28-thiet-ke-lai-quan-tri.md`), và tách bỏ khái niệm duyệt khỏi Đề nghị chi (`2026-12-28-thiet-ke-lai-de-nghi-chi.md`, gồm migration `0141`–`0143`) **đã hoàn thành**.
- Mục tiêu của kế hoạch này là **quét sạch 100% toàn bộ phần cũ còn sót trên CẢ hệ thống trong 1 lượt duy nhất** — chỉ **1 migration DB**, không còn vá từng mảnh rời rạc.

**Nguyên tắc chốt cứng:**
1. **Xoá hẳn cơ chế ép duyệt (`queueApproval` / `fallback`)**: tắt quy tắc duyệt ở `/workflows` = thao tác đi thẳng luôn, không bao giờ tự sinh đơn duyệt ẩn.
2. **Không còn mã quyền `*.approve` trong hệ thống quyền**: ai duyệt do `workflow_rules` quyết định 100%, không còn cầu nối `codes.ts` hay `approval-rules.ts`.
3. **Không có khái niệm "Chốt kỳ lương"**: lương tự tính, nhân viên tự xem → bỏ điểm quy trình chết `hr_payroll.finalize`.
4. **Một chuẩn khung giao diện duy nhất**: 1 component `PageHeader`, chuyển tab mượt tại client (`ParamChips`).

---

## Phần 1 · Xoá sạch cơ chế ép duyệt & cầu nối quyền duyệt cũ trên toàn hệ thống

- [x] **1.1. Xoá `queueApproval` & `WorkflowHandler.fallback` khỏi Sườn Quy trình:**
  - `src/modules/platform/server/workflows/service.ts`: xoá hàm `queueApproval` (và export ở `src/modules/platform/index.ts`); cho `recordDecided` tự `insert` trực tiếp bản ghi đã có kết quả vào `record_approvals`.
  - `src/modules/platform/server/workflows/registry.ts`: xoá field `fallback` khỏi `WorkflowHandler`.
  - `src/modules/platform/server/workflows/service.ts` (`canDecideRow`): xoá nhánh xử lý `ruleId == null` gọi `fallback`.

- [x] **1.2. Xoá 2 mã quyền `*.approve` cuối cùng & gỡ cầu nối `codes.ts` / `approval-rules.ts`:**
  - Xoá `'hr_timesheet.approve'` và `'hr_payroll.approve'` khỏi `src/domain/access.ts` (`USE_PERMISSIONS`, `PERMISSION_LABELS`, `USE_DESCRIPTIONS`).
  - Xoá hẳn `src/modules/platform/server/workflows/codes.ts` và gỡ lời gọi `workflowApproverCodes` trong `src/modules/platform/server/load-context.ts` & `src/modules/platform/server/effective-codes.ts`.
  - Xoá hẳn file cũ `src/domain/approval-rules.ts` (và gỡ `APPROVAL_CODES` khỏi `load-context.ts` & `effective-codes.ts`).
  - Trong `src/modules/purchasing/server/purchases/service.ts`: bỏ import `assertApprovedForNextStep` từ `@/domain/approval-rules`, thay bằng kiểm tra trực tiếp trạng thái từ `record_approvals` / `assertWorkflowUnlocked` của `@/modules/platform`.

- [x] **1.3. Gọn sạch module `Sửa chấm công` (`hr-attendance/corrections`):**
  - `src/modules/hr-attendance/domain/correction.ts`: xoá `canDecideCorrection` (không phụ thuộc `hr_timesheet.approve`).
  - `src/modules/hr-attendance/server/corrections/service.ts`:
    - Trong `submitCorrection`: **xoá `queueApproval` fallback**. Khi tắt quy tắc duyệt ở `/workflows` → áp thẳng vào bảng công; nếu vướng lỗi nghiệp vụ (trùng ca, kỳ lương đã ghi…) thì ném thẳng `ValidationError` cho người gửi biết (không âm thầm tạo đơn chờ duyệt).
    - Trong `listCorrections` (dòng ~508): **xoá vòng lặp N+1 `await canDecideRecord(...)`**; đọc trạng thái chờ duyệt của danh sách bằng **1 batch query** từ `record_approvals` theo `inArray(recordId, ids)` (giống `payments`).
    - Trong `registerWorkflowHandler('hr_timesheet', 'correction', ...)`: xoá `fallback`; mọi thao tác duyệt/từ chối đi qua `decideApproval` của Sườn (xoá nhánh cũ duyệt trực tiếp không qua `record_approvals`).
  - `src/modules/hr-attendance/server/corrections/notify.ts`: xoá các hàm cũ chết (`closeMessages`, `notifyCorrectionDecided`, `notifyCorrectionCancelled` — Sườn đã lo đóng tin & báo kết quả).

- [x] **1.4. Gọn sạch module `Ứng lương` (`hr-payroll/adjustments`):**
  - Xoá `src/modules/hr-payroll/domain/advance-approvers.ts` (`canDecideAdvance` phụ thuộc `hr_payroll.approve`).
  - `src/modules/hr-payroll/server/adjustments/requests.ts`:
    - Xoá `fallback` khỏi `registerWorkflowHandler('hr_payroll', 'create_advance', ...)`.
    - Bỏ nhánh duyệt/từ chối trực tiếp không qua `record_approvals` trong `approveSalaryAdvance` / `rejectSalaryAdvance` (hoặc gọi thẳng `decideRecord` của Sườn).
  - `src/modules/hr-payroll/server/adjustments/notify.ts`:
    - Xoá các hàm cũ chết (`closeMessages`, `notifyAdvanceDecided`, `notifyAdvanceCancelled`).
    - Sửa vòng lặp **N+1 `loadAccessContext(db, userId)`** trong `notifyAdvanceToPay`: truy vấn danh sách người có quyền `payment_requests.pay` bằng 1 lượt đọc batch (tái dùng helper quyền của `platform` thay vì lặp từng user).

- [x] **1.5. Xoá điểm quy trình chết `Chốt kỳ lương` (`hr_payroll.finalize`) & vá `Mua hàng`:**
  - `src/core/table-registry.ts`: xoá `{ actionKey: 'finalize', label: 'Chốt kỳ lương', effect: 'unlock_action' }` khỏi `hr_payroll.workflowPoints`.
  - `src/modules/hr-payroll/server/payroll/service.ts`: xoá `FINALIZE`, `requireFinalizeApproval`, `registerWorkflowHandler('hr_payroll', 'finalize', ...)`.
  - `src/modules/approvals/server/workflow-feed.ts`: xoá nhánh đặc biệt `row.actionKey === 'finalize'`.
  - `src/modules/purchasing/ui/spend-dialog.tsx`: bắt `approvalSent(r)` khi `spendOnPurchaseAction` / `updatePurchaseSpendAction` gửi đơn duyệt (hiện `toast.info` và đóng dialog thay vì báo lỗi đỏ).

---

## Phần 2 · 1 Migration duy nhất dọn sạch bảng & cột rác cũ ở DB

- [x] **2.1. Dọn schema (`src/db/schema/payments.ts`, `src/db/schema/hr.ts`) & tạo 1 migration duy nhất:**
  - Xoá 3 bảng Telegram prompt cũ không còn dùng:
    - `payment_telegram_prompts`
    - `hr_attendance_request_prompts`
    - `hr_salary_advance_prompts`
  - Xoá 2 cột `telegram_messages` cũ không còn dùng trên `hr_attendance_requests` và `hr_salary_advances` (cột trên `payment_requests` đã xoá ở `0143`).
  - Dọn luôn các dòng `workflow_rules` / `record_approvals` cũ (nếu có) mang `table_key = 'hr_payroll' AND action_key = 'finalize'`.
  - Chạy migration lên DB dev và kiểm `db:check`.

- [x] **2.2. Dọn tham chiếu bảng/hàm chết:**
  - `src/core/table-registry.ts`: gỡ `payment_telegram_prompts`, `hr_attendance_request_prompts`, `hr_salary_advance_prompts` khỏi `devTables` (để `/dev/tables` không còn hiện bảng đã xoá).
  - `src/db/index.ts` & `src/modules/platform`: gỡ export của 3 bảng đã xoá; kiểm tra và xoá `closeApprovalMessages` nếu không còn nơi nào ngoài 2 file notify cũ gọi tới.

---

## Phần 3 · Đồng nhất khung giao diện lõi trên toàn app

- [x] **3.1. Gộp 2 component `PageHeader` trùng tên thành 1 chuẩn duy nhất:**
  - Hiện có cả `src/components/page-header.tsx` (chỉ 2 trang dùng) và `src/components/list/page-header.tsx` (~30 trang dùng).
  - Chuẩn hoá **1 `PageHeader` duy nhất** tại `src/components/page-header.tsx` (hỗ trợ đầy đủ: `title`, `description?` 13px `max-md:hidden`, `action?` / `actions?`, `addMenu?` cho nút `+` trên điện thoại).
  - Cập nhật toàn bộ import `@/components/list/page-header` sang `@/components/page-header` (hoặc re-export ngắn rồi xoá hẳn file trùng `src/components/list/page-header.tsx`), đảm bảo tất cả các trang danh sách dùng chung 1 kiểu đầu trang.

- [x] **3.2. Chuyển `/approvals` sang `ParamChips` (đổi tab mượt, không reload server):**
  - `src/modules/approvals/ui/approval-list.tsx` & `src/app/(app)/approvals/page.tsx`: đổi 2 hàng lọc (`Cần tôi duyệt · Bị từ chối · Tôi đã gửi · Đang chờ người khác · Lịch sử` và `Mọi loại · …`) từ `FilterChips` sang **`ParamChips`** (`param="tab"` và `param="kind"`).
  - Đổi tab & đổi loại đơn diễn ra tức thì tại trình duyệt (0 lần gọi lại server), vẫn giữ URL `?tab=...&kind=...` để F5 / chia sẻ link.
  - Kiểm tra lại xem còn nơi nào dùng `FilterChips` không; nếu không còn trang nào cần reload server khi đổi chip thì xoá luôn file `src/components/list/filter-chips.tsx`.

- [x] **3.3. Chống lệch phông `Manrope` trên bản prod Vercel (`src/app/globals.css`):**
  - Đã thêm `'Manrope', 'Manrope Fallback'` ngay sau `var(--font-manrope)` ở `--font-sans` để tránh rơi về phông hệ điều hành khi Vercel webpack cache bị lệch hash `__variable_*`. Khi deploy prod lần tới nhớ chọn **Redeploy without existing Build Cache** (hoặc `vercel --prod --force`).

---

## Phần 4 · Kiểm định tổng thể 1 lần (Full Verification)

- [x] **4.1. Cập nhật & chạy toàn bộ kiểm thử tự động:**
  - Cập nhật các bộ test chịu ảnh hưởng: `tests/integration/hr-attendance*`, `tests/integration/hr-payroll*`, `tests/integration/purchasing*`, `tests/integration/approvals*`, `tests/integration/workflow-engine*`, `tests/integration/baseline-access*`, `tests/unit/*`.
  - Thêm ca kiểm thử khẳng định:
    1. Tắt quy tắc duyệt ở `/workflows` cho **Sửa chấm công** và **Ứng lương** → gửi xong áp thẳng / vào thẳng chờ chi, **không** sinh đơn chờ duyệt ẩn.
    2. `Mua hàng`: bấm chi/đặt cọc khi có quy tắc duyệt ở `/workflows` trả `sent: true` và UI hiện thông báo gửi duyệt (không báo lỗi đỏ).
    3. Không còn mã quyền `*.approve` nào tồn tại trong `PERMISSIONS` hay `AccessContext`.
  - Chạy đầy đủ: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, `npm run db:check`.

- [x] **4.2. Kiểm tra thực tế trên trình duyệt (Desktop & Mobile 375px):**
  - `/approvals`: đổi tab & đổi loại tức thì không tải lại trang; duyệt / từ chối 1 đơn Đề nghị chi, 1 đơn Ứng lương, 1 đơn Sửa chấm công.
  - `/payments`: 2 tab `Chờ chi · Đã chi`, tìm kiếm, phân trang, bấm `Xác nhận đã chi`.
  - `/purchasing`: thử `SpendDialog` khi bật quy tắc duyệt.
  - `/workflows`: không còn điểm `Chốt kỳ lương`; bật/tắt quy tắc hoạt động đúng 100%.
  - `/dev/tables`: không còn 3 bảng `*_prompts` đã xoá.

---

## Kết quả thực hiện (28/12/2026)

**Trạng thái:** xong cả 12 mục. Chưa commit, chưa đẩy.

### Khác với kế hoạch

- **Hai migration, không phải một.** `0144` chuyển dữ liệu (gắn đơn chờ cũ vào bước 1, xoá dòng “Chốt kỳ lương”), `0145` bỏ 3 bảng và 2 cột. Tách đôi để không sửa tay tệp do `drizzle-kit` sinh.
- **Áp thẳng sửa chấm công thì không ghi người duyệt** (nhật ký ghi “Ghi sửa chấm công (không cần duyệt)”).
- **Nhãn “Duyệt và liên kết”** ở tóm tắt quyền đổi thành “Thao tác và liên kết”, vì không còn mã quyền duyệt để liệt kê.
- **Sửa một khoản chi mua hàng đã ghi** vẫn không hỏi duyệt, như trước.

### Đã kiểm

| Việc | Kết quả |
|---|---|
| `npm test` | 289 tệp đạt, 5 tệp bỏ qua; 2236 ca đạt, 5 bỏ qua |
| Nhóm sửa chấm công, chạy lại sau lần sửa cuối | 15/15 ca đạt |
| `typecheck`, `lint`, `build`, `db:check` | Đạt (146 migration đã ghi nhận) |
| `format:check` | Chỉ còn báo `supabase/.temp/linked-project.json`, tệp tạm trên máy |
| `/workflows` | Không còn “Chốt kỳ lương”; bật quy tắc lưu được |
| `/purchasing` | Chi tiền khi quy tắc bật: thông báo “Đã gửi duyệt”, hộp thoại đóng |
| `/approvals` | Đổi tab, loại không gọi lại máy chủ; duyệt đề nghị chi, duyệt ứng lương, từ chối sửa chấm công đều được |
| `/payments` | Hai tab, tìm kiếm, “Xác nhận đã chi” chạy đúng |
| `/dev/tables` | Không còn bảng `*_prompts` |
| Điện thoại 375px | `/approvals`, `/payments`, `/users` không tràn ngang |

Bấm thử trên bản build với bot Telegram để trống nên không gửi tin nào. Sau đó dữ liệu được trả về đúng bản chụp trước khi thử; riêng nhật ký thao tác (`audit_logs`) giữ nguyên.

### Chưa kiểm

- E2E (`npm run test:e2e`).
- Phân trang qua nhiều trang ở `/payments`: dữ liệu thử chỉ đủ một trang.
- Gửi đơn khi tắt quy tắc duyệt trên trình duyệt (đã có test tự động).
- Tin Telegram thật.

