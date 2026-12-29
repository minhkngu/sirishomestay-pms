# Gom mẫu tin chờ duyệt về từng bước trong Quy trình duyệt Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Gom toàn bộ việc xem trước và sửa mẫu tin chờ duyệt (kể cả Sửa chấm công, Ứng lương, Mua hàng, Đề nghị chi và mọi điểm duyệt khác) về một nơi duy nhất trong từng bước ở **Quy trình duyệt**, đồng thời xoá khung lẻ “Mẫu tin gửi người duyệt” ở tab Kết nối Telegram và hai sự kiện dự phòng cũ.

**Architecture:** Khai báo một nguồn duy nhất cho mẫu mặc định + danh sách biến của từng điểm duyệt ở `src/lib/telegram/workflow-templates.ts` (`workflowTemplateOf`, `renderWorkflowTemplate`, `previewWorkflowTemplate`). Lõi `announceWorkflowStep` trộn biến chung của `record_approvals` với `notice.variables` từ handler nghiệp vụ rồi render bằng `rule.telegramTemplate` (fallback mẫu mặc định), bỏ hẳn `notice.text`, `notice.detail`, `notice.event` và `OWN_TEXT_POINTS`. Popup sửa bước duyệt (`WorkflowBoard`) dùng một bộ sửa mẫu tin có nút chèn biến + xem trước theo từng loại đơn, còn tab Kết nối Telegram chỉ còn đúng quản lý nhóm/topic.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript, Drizzle ORM + PostgreSQL, Zod, Tailwind CSS v4 + shadcn/ui, Vitest + PGlite.

**Spec:** User đã chốt trực tiếp **Hướng 2** trong hội thoại ngày 29/12/2026 (không tách file spec riêng; toàn bộ yêu cầu nằm trong kế hoạch này).

## Global Constraints

- Theo `CLAUDE.md` và `docs/architecture.md`: tuân thủ ranh giới module (`src/lib` không import `src/modules`; `domain/` chỉ import `src/domain`; `ui/` không import giá trị từ cổng server `index.ts`).
- Không động tới `CORRECTION_OWNER = 'attendance_request'` (mã loại chủ tệp ảnh trong bảng `files` ở `src/modules/hr-attendance/domain/correction.ts` và `src/modules/platform/server/files/owners.ts`) — chỉ xoá mã **sự kiện Telegram** `attendance_request` và `salary_advance_request`.
- Không sửa tay file SQL cũ trong `drizzle/`; migration dữ liệu mới tạo bằng `npx drizzle-kit generate --custom --name=gom_mau_tin_duyet_ve_quy_trinh`.
- Mẫu tin Telegram chỉ chấp nhận thẻ HTML `<b>`, `<i>`, `<u>` (đóng mở khớp) qua `validTelegramTags` ở `src/domain/telegram-template.ts`; mọi giá trị biến đều phải escape HTML an toàn.
- **Định hướng giao diện (`design-taste-frontend`, chế độ `app-screens` — kế thừa `.taste-skill/direction.json`, style `framed-sheet`, seed `1275466644`, `--keep palette,type` cùng `docs/front-end-design.md`):**
  - **Một câu hỏi cho khu vực cài mẫu:** *“Người duyệt sẽ thật sự nhận tin gì ở bước này?”* → luôn hiện bản xem trước tin thật bên cạnh ô chỉnh (“Show what the setting produces”, `app-screens.md` §8.2).
  - **Một mô hình lưu duy nhất trên popup (`One save model per view`):** `WorkflowTemplateField` nằm trong cùng state của `RuleDialog` và lưu chung bằng một nút `Lưu` duy nhất ở chân popup; không mở dialog lồng dialog và không đặt nút “Lưu mẫu” riêng.
  - **Không lồng quá 3 lớp bề mặt (`framed-sheet` avoid):** không bọc khung viền lồng khung viền nhiều tầng bên trong `FormDialog`; tách bằng một bước nền phẳng (`bg-muted/40`) và một đường viền mảnh (`border-border/70`), **viền hoặc đổ bóng — không dùng cả hai**, không gradient, không glass/backdrop-blur, không dùng `bg-white` cứng (luôn dùng `bg-card`/`bg-muted` để tương thích dark mode).
  - **Chữ, màu và tương phản:** giữ font `Manrope` và token màu Siris; `font-mono` **chỉ** dùng trong `<Textarea>` nhập mã mẫu (không dùng monospace cho nhãn/tiêu đề tiếng Việt); không dùng emoji trong nhãn UI/nút bấm của Siris (chỉ xuất hiện bên trong nội dung tin mẫu Telegram mô phỏng); mọi nhãn/chú thích/nút vô hiệu hoá vẫn đạt tương phản rõ (`>= 4.5:1`), không dùng `opacity` để làm mờ thêm chữ.
  - **Cân hàng và không để khoảng trống chết (`ragged-row` / `panel-void`):** khi mở khung sửa 2 cột trên desktop, hai cột neo đầu (`items-start`) để khung xem trước không bị kéo giãn thành khoảng trắng rỗng dưới chân; trên điện thoại (`390px`) xếp 1 cột gọn, không tràn ngang, vùng chạm nút chính >= 40px.
- Chỉ chạy bộ kiểm tra (`npm test`, `npm run lint`, `npm run typecheck`, `npm run format:check`) khi hoàn tất toàn bộ hoặc chuẩn bị mở PR; không tự commit/push/tạo PR nếu người dùng chưa yêu cầu.

## Review Focus

1. **Thẻ HTML lỗi trong `telegramTemplate` (vd `<b>Chờ duyệt` thiếu thẻ đóng hoặc `<script>x</script>`):** Telegram API sẽ từ chối cả tin nhắn (400 Bad Request) làm mất thông báo người duyệt → `workflowRuleInput` phải kiểm `validTelegramTags`, và `renderWorkflowTemplate` phải escape `<`, `>`, `&` trong giá trị biến mà vẫn giữ nguyên `<b>`, `<i>`, `<u>` của mẫu (kiểm ở Task 1 & Task 2).
2. **Mẫu tuỳ chỉnh mà mọi dòng đều rơi vào biến rỗng (vd mẫu chỉ có `📝 {{ghi_chu}}` nhưng đơn không có ghi chú):** hàm lược dòng trống sẽ trả chuỗi rỗng → `announceWorkflowStep` phải tự quay về mẫu mặc định của điểm duyệt đó thay vì gửi tin rỗng hoặc bỏ mất chuông Web (kiểm ở Task 2).
3. **Đổi nút cần duyệt (`pickPoint`) trong `RuleDialog` khi đang thêm bước mới:** nếu đổi từ `hr_timesheet.correction` sang `payment_requests.pay` mà giữ nguyên mẫu của nút cũ sẽ sinh biến rác `{{ngay_gio_sai}}` → đổi nút phải reset `telegramTemplate` về `''` khi chưa tuỳ biến, và khi lưu nếu nội dung bằng đúng `defaultTemplate` thì chuẩn hoá thành `''` (kiểm ở Task 1 & Task 3).
4. **Dữ liệu đã cấu hình sẵn trên DB prod/dev (`app_settings.key = 'attendanceCorrectionNotice'` và `telegram_notification_rules` của `attendance_request` / `salary_advance_request`):** xoá tính năng cũ mà không chuyển dữ liệu sẽ làm mất mẫu tin hoặc nhóm nhận đang chạy → migration dữ liệu phải chép mẫu/nhóm cũ sang `workflow_rules` (chỉ điền vào chỗ đang trống) trước khi xoá dòng cũ (kiểm ở Task 4).
5. **Nhầm `attendance_request` của sự kiện Telegram với `ownerType: 'attendance_request'` của ảnh đính kèm:** xoá nhầm sẽ gãy upload/xem ảnh sửa chấm công → kiểm chứng bằng `tests/integration/hr-corrections.test.ts` và `tests/integration/telegram-photos.test.ts` vẫn pass nguyên vẹn (kiểm ở Task 4).

---

### Task 1: Nguồn mẫu tin bước duyệt dùng chung và chuẩn hoá validation

**Files:**
- Create: `src/lib/telegram/workflow-templates.ts`
- Modify: `src/modules/platform/domain/workflow-admin.ts:1-25`
- Modify: `src/modules/platform/server/workflows/admin.ts:55-80`
- Test: `tests/unit/telegram/workflow-templates.test.ts`
- Test: `tests/integration/workflow-admin.test.ts`

**Interfaces:**
- Consumes: `renderTelegramTemplate`, `TelegramTemplateVar` từ `src/lib/telegram/notifications.ts`; `validTelegramTags` từ `src/domain/telegram-template.ts`; `workflowPoint` từ `src/core/table-registry.ts`.
- Produces:
  - `WORKFLOW_TEMPLATE_MAX = 2000` (từ `src/lib/telegram/workflow-templates.ts` — hoặc khai ở `src/domain/telegram-template.ts` để `workflow-admin.ts` ở lớp `domain/` import không vi phạm ranh giới `domain` → `lib`)
  - `WorkflowStepTemplate = { defaultTemplate: string; variables: TelegramTemplateVar[] }`
  - `workflowTemplateOf(tableKey: string, actionKey: string): WorkflowStepTemplate`
  - `renderWorkflowTemplate(template: string, vars: Record<string, string | null | undefined>): string`
  - `previewWorkflowTemplate(tableKey: string, actionKey: string, template?: string | null): string`
  - `stripTelegramPreviewHtml(html: string): string` (bỏ `<b>/<i>/<u>` và giải mã `&lt;/&gt;/&amp;` để hiện xem trước dạng chữ thường)

- [ ] **Step 1: Viết unit test và integration test đang fail**

Tạo `tests/unit/telegram/workflow-templates.test.ts` với các ca:
- `workflowTemplateOf` trả đúng biến và mẫu mặc định riêng cho 4 điểm giàu dữ liệu (`hr_timesheet.correction`, `hr_payroll.create_advance`, `purchasing.spend`, `payment_requests.pay`) và trả mẫu mặc định chung cho điểm khác (`contracts.terminate`, `operating_cash.spend_cash`).
- `renderWorkflowTemplate`:
  - Giữ nguyên thẻ `<b>`, `<i>`, `<u>` trong mẫu, escape `<`, `&`, `>` trong giá trị biến (vd `tieu_de: 'Mua <A & B>'` thành `Mua &lt;A &amp; B&gt;`).
  - Tự bỏ dòng mà mọi biến `{{...}}` trên dòng đó đều rỗng/null/undefined (vd `💰 {{so_tien}}` bị bỏ khi `so_tien: ''`), nhưng giữ dòng văn bản tĩnh không chứa biến.
- `previewWorkflowTemplate('hr_timesheet', 'correction')` chứa `'Nguyễn Thị Lan'` và không còn chuỗi `'{{'`; `stripTelegramPreviewHtml` bỏ thẻ `<b>` và trả về `&` bình thường.

Mở rộng `tests/integration/workflow-admin.test.ts` thêm 2 ca:
- `saveWorkflowRule` từ chối `telegramTemplate` có thẻ HTML hỏng (`'<b>thiếu đóng'`, `'<script>x</script>'`) hoặc dài > 2000 ký tự bằng `ValidationError`.
- `saveWorkflowRule` tự chuẩn hoá `telegramTemplate` về `''` khi nội dung khớp đúng `workflowTemplateOf(tableKey, actionKey).defaultTemplate`, và giữ nguyên khi là mẫu tuỳ chỉnh hợp lệ (kể cả có `<b>...</b>`).

- [ ] **Step 2: Chạy test xác nhận fail**

Run: `npx vitest run tests/unit/telegram/workflow-templates.test.ts tests/integration/workflow-admin.test.ts`
Expected: FAIL vì `src/lib/telegram/workflow-templates.ts` chưa tồn tại và `workflowRuleInput` chưa kiểm `validTelegramTags`.

- [ ] **Step 3: Khai `WORKFLOW_TEMPLATE_MAX` và tạo `src/lib/telegram/workflow-templates.ts`**

- Thêm `export const WORKFLOW_TEMPLATE_MAX = 2000` vào `src/domain/telegram-template.ts` (để cả `domain/` và `lib/` dùng chung một hằng số duy nhất).
- Tạo `src/lib/telegram/workflow-templates.ts`:
  - Biến chung (`COMMON_VARS`): `loai` (Tên mục), `buoc` (Tên bước duyệt), `tieu_de` (Tiêu đề đơn), `so_tien` (Số tiền), `co_so` (Cơ sở), `nguoi_gui` (Người gửi).
  - Mẫu mặc định chung (`DEFAULT_TEMPLATE`):
    `⏳ <b>{{loai}} · chờ {{buoc}}</b>\n{{tieu_de}}\n💰 {{so_tien}}\n🏠 {{co_so}}\n👤 {{nguoi_gui}}`
  - 4 mục cấu hình riêng trong `POINT_TEMPLATES`:
    - `hr_timesheet.correction`:
      - Mẫu mặc định: `🕒 <b>YÊU CẦU SỬA CHẤM CÔNG</b>\n👤 {{nhan_vien}} · {{loai}}\n❌ Đang ghi: {{ngay_gio_sai}}\n✅ Đề nghị: <b>{{ngay_gio_dung}}</b>\n🗓 Ca: {{ca}}\n📝 {{ly_do}}`
      - Biến: `nhan_vien`, `loai` (Loại sửa), `ngay_gio_sai`, `ngay_gio_dung`, `ca`, `ly_do`, `buoc`.
    - `hr_payroll.create_advance`:
      - Mẫu mặc định: `💸 <b>YÊU CẦU ỨNG LƯƠNG</b>\n👤 {{nhan_vien}}\n💰 <b>{{so_tien}}</b> · {{hinh_thuc}}\n📅 Cần ngày: {{ngay_can}}\n📝 {{ly_do}}`
      - Biến: `nhan_vien`, `so_tien`, `hinh_thuc`, `ngay_can`, `ly_do`, `buoc`.
    - `purchasing.spend`:
      - Mẫu mặc định: `🛒 <b>Mua hàng · {{ma}}</b>\n{{mon_hang}} (SL {{so_luong}}) · {{so_tien}}\n🏠 {{co_so}}\n📝 {{ghi_chu}}`
      - Biến: `ma`, `mon_hang`, `so_luong`, `so_tien`, `co_so`, `nguoi_gui`, `ghi_chu`, `buoc`.
    - `payment_requests.pay`:
      - Mẫu mặc định: `⏳ <b>Đề nghị chi · chờ {{buoc}}</b>\n📌 {{ma}} · <b>{{noi_dung}}</b>\n🏠 {{co_so}} · 💰 <b>{{so_tien}}</b>\n👤 {{nguoi_gui}}\n\n{{cac_khoan}}\n👥 {{nguoi_nhan}}\n📝 {{ghi_chu}}`
      - Biến: `buoc`, `ma`, `noi_dung`, `loai_khoan`, `co_so`, `so_tien`, `nguoi_gui`, `cac_khoan`, `nguoi_nhan`, `ghi_chu`.
  - `renderWorkflowTemplate(template, vars)`: lọc bỏ dòng có ít nhất một `{{key}}` mà toàn bộ `key` trên dòng đó đều rỗng (`!vars[k]?.trim()`), rồi gọi `renderTelegramTemplate(lines.join('\n'), vars)`.
  - `previewWorkflowTemplate(tableKey, actionKey, template)`: lấy `meta = workflowTemplateOf(tableKey, actionKey)`, dựng `sampleVars` từ `meta.variables`, render `template?.trim() || meta.defaultTemplate`.
  - `stripTelegramPreviewHtml(html)`: thay `</?(b|i|u)>` bằng `''`, giải mã `&lt;`, `&gt;`, `&amp;`.

- [ ] **Step 4: Cập nhật `workflow-admin.ts` và `workflows/admin.ts`**

- Trong `src/modules/platform/domain/workflow-admin.ts`: đổi `telegramTemplate` sang:
  `z.string().max(WORKFLOW_TEMPLATE_MAX, \`Mẫu tin tối đa ${WORKFLOW_TEMPLATE_MAX} ký tự\`).refine(validTelegramTags, 'Mẫu tin chỉ dùng được thẻ <b>, <i>, <u>, và thẻ mở phải có thẻ đóng')`.
- Trong `src/modules/platform/server/workflows/admin.ts` (`saveWorkflowRule`): chuẩn hoá `telegramTemplate`:
  `const defaultTpl = workflowTemplateOf(input.tableKey, input.actionKey).defaultTemplate.trim()`
  `const trimmedTpl = input.telegramTemplate.trim()`
  `telegramTemplate: !trimmedTpl || trimmedTpl === defaultTpl ? '' : trimmedTpl`.

- [ ] **Step 5: Chạy test xác nhận pass**

Run: `npx vitest run tests/unit/telegram/workflow-templates.test.ts tests/integration/workflow-admin.test.ts`
Expected: PASS tất cả ca test.

---

### Task 2: Đổi lõi `announceWorkflowStep` và 4 handler sang `notice.variables` + `rule.telegramTemplate`

**Files:**
- Modify: `src/modules/platform/server/workflows/registry.ts:9-23`
- Modify: `src/modules/platform/server/workflows/telegram.ts:1-135`
- Modify: `src/modules/hr-attendance/server/corrections/notify.ts:1-61`
- Modify: `src/modules/hr-payroll/server/adjustments/notify.ts:15-55`
- Modify: `src/modules/purchasing/server/purchases/approval.ts:70-114`
- Modify: `src/modules/payments/server/requests/notify.ts:75-100`
- Test: `tests/integration/workflow-telegram-templates.test.ts`

**Interfaces:**
- Consumes: `workflowTemplateOf`, `renderWorkflowTemplate` từ Task 1.
- Produces:
  - `WorkflowNotice` rút gọn còn `{ variables?: Record<string, string | null | undefined>; photos?: TelegramPhoto[]; photoCaption?: string }` (bỏ `text`, `detail`, `event`).
  - Mọi điểm duyệt đi qua một đường render duy nhất trong `announceWorkflowStep`: trộn `{ ...(await variablesOf(db, row)), ...notice.variables }`, ưu tiên `rule.telegramTemplate`, tự fallback về `workflowTemplateOf(row.tableKey, row.actionKey).defaultTemplate` nếu mẫu rỗng hoặc render ra rỗng.

- [ ] **Step 1: Viết integration test đang fail**

Tạo `tests/integration/workflow-telegram-templates.test.ts` (PGlite + stub `fetch` giống `hr-advance-request-telegram.test.ts`) kiểm tra:
1. **Sửa chấm công (`hr_timesheet.correction`)** với `rule.telegramTemplate = '🔔 <b>{{nhan_vien}}</b> xin sửa ({{loai}}): {{ly_do}}'`: tin Telegram tới người duyệt chứa đúng chuỗi đã render (giữ `<b>`, escape ký tự đặc biệt trong `ly_do` như `<gấp & cần>`), và thông báo Chuông Web (`notifications`) dùng cùng nội dung đó.
2. **Ứng lương (`hr_payroll.create_advance`)** với `rule.telegramTemplate = '💵 {{nhan_vien}} ứng <b>{{so_tien}}</b> ({{ly_do}})'`: tin gửi người duyệt áp mẫu tuỳ chỉnh thay vì hardcode mặc định; khi `rule.telegramTemplate = ''` thì dùng mẫu mặc định `YÊU CẦU ỨNG LƯƠNG`.
3. **Mua hàng (`purchasing.spend`)** với `rule.telegramTemplate = '📦 {{ma}} · {{mon_hang}} x{{so_luong}} = {{so_tien}}'`: áp đúng mẫu tuỳ chỉnh và vẫn giữ mẫu mặc định `Mua hàng · ...` khi để trống.
4. **Đề nghị chi (`payment_requests.pay`)** với `rule.telegramTemplate = '💰 {{ma}} cho {{nguoi_nhan}} ({{so_tien}})\n{{cac_khoan}}'`: áp đúng mẫu tuỳ chỉnh (không bị nối trùng `detail` lần 2); khi để trống thì dùng mẫu mặc định gồm mã, từng khoản, người nhận.
5. **Fallback khi mẫu tuỳ chỉnh render ra rỗng:** đặt `rule.telegramTemplate = '📝 {{ghi_chu}}'` cho một đơn không có ghi chú → tin gửi đi tự rơi về `defaultTemplate` (không rỗng).

- [ ] **Step 2: Chạy test xác nhận fail**

Run: `npx vitest run tests/integration/workflow-telegram-templates.test.ts`
Expected: FAIL vì 4 handler vẫn đang trả `text`/`detail` và ghi đè `rule.telegramTemplate`.

- [ ] **Step 3: Cập nhật `registry.ts` và `workflows/telegram.ts`**

- Trong `src/modules/platform/server/workflows/registry.ts`: bỏ `text`, `detail`, `event` khỏi `WorkflowNotice`, thêm `variables?: Record<string, string | null | undefined>`, bỏ import `dispatchTelegramEvent`.
- Trong `src/modules/platform/server/workflows/telegram.ts`:
  - Bỏ `textOf` và bỏ import `dispatchTelegramEvent`.
  - Trong `announceWorkflowStep`:
    ```ts
    const meta = workflowTemplateOf(row.tableKey, row.actionKey)
    const vars = { ...(await variablesOf(db, row)), ...notice.variables }
    const text =
      (rule.telegramTemplate.trim() && renderWorkflowTemplate(rule.telegramTemplate, vars)) ||
      renderWorkflowTemplate(meta.defaultTemplate, vars)
    ```
  - Dùng `text` cho cả `emitNotification` (`text`) và `send(...)`.
  - Bỏ nhánh `else if (notice.event && !row.internal)` (nhóm nhận của bước duyệt đọc duy nhất từ `rule.telegramGroupId`).

- [ ] **Step 4: Cập nhật 4 handler trả `variables`**

- `src/modules/hr-attendance/server/corrections/notify.ts`: bỏ import `getCorrectionNotice`, `renderTelegramTemplate`, `TELEGRAM_EVENT_META`, `const EVENT`; `correctionNotice` trả `{ variables, photos, photoCaption }`.
- `src/modules/hr-payroll/server/adjustments/notify.ts`: bỏ `const EVENT = 'salary_advance_request'`; `advanceNotice` trả `{ variables: { ...v, so_tien: \`${v.so_tien} ₫\` } }`.
- `src/modules/purchasing/server/purchases/approval.ts`: bỏ `escape` và `summaryOf`; trong `registerWorkflowHandler(...SPEND, { notice })` đọc thêm tên cơ sở (`facilities`) nếu `lot.facilityId` có giá trị, trả:
  `{ variables: { ma: lot.code, mon_hang: lot.name, so_luong: String(lot.quantity), so_tien: \`${formatVND(lot.expectedPrice)} ₫\`, co_so: facilityName, ghi_chu: lot.note } }`.
- `src/modules/payments/server/requests/notify.ts`: bỏ `escape` không còn dùng; `pendingNotice` trả:
  `{ variables: { ma: variables.ma, noi_dung: variables.noi_dung, loai_khoan: variables.loai, co_so: variables.co_so, cac_khoan: variables.cac_khoan, nguoi_nhan: variables.nguoi_nhan, so_tien: variables.so_tien, nguoi_gui: variables.nguoi_gui, ghi_chu: variables.ghi_chu }, photos: media.photos, photoCaption: ... }`.

- [ ] **Step 5: Chạy test mới và các integration test quy trình hiện có**

Run: `npx vitest run tests/integration/workflow-telegram-templates.test.ts tests/integration/hr-advance-request-telegram.test.ts tests/integration/hr-corrections.test.ts tests/integration/payment-workflow.test.ts tests/integration/workflow-engine.test.ts`
Expected: PASS tất cả ca test.

---

### Task 3: Trình sửa mẫu tin + xem trước ngay trong popup bước duyệt (`WorkflowBoard`) theo `design-taste-frontend`

**Files:**
- Create: `src/modules/platform/ui/workflow-template-field.tsx`
- Modify: `src/modules/platform/ui/workflow-board.tsx:160-240,325-565`

**Interfaces:**
- Consumes: `workflowTemplateOf`, `previewWorkflowTemplate`, `stripTelegramPreviewHtml` từ `src/lib/telegram/workflow-templates.ts`; `WORKFLOW_TEMPLATE_MAX` từ `src/domain/telegram-template.ts`; `StatusChip` từ `src/components/status-chip.tsx`.
- Produces:
  - `WorkflowTemplateField({ tableKey, actionKey, value, onChange }: { tableKey: string; actionKey: string; value: string; onChange: (next: string) => void })`

- [ ] **Step 1: Tạo `src/modules/platform/ui/workflow-template-field.tsx` theo quy tắc `app-screens` (`framed-sheet`)**

Component client gọn, chỉ phụ trách xem trước và chỉnh mẫu tin chờ duyệt bên trong `RuleDialog` (không tự gọi action, lưu chung qua nút `Lưu` của `RuleDialog`):
- Đọc `meta = workflowTemplateOf(tableKey, actionKey)` và tính `isCustom = Boolean(value.trim()) && value.trim() !== meta.defaultTemplate.trim()`.
- Nội dung xem trước (`previewText`): `stripTelegramPreviewHtml(previewWorkflowTemplate(tableKey, actionKey, value))`.
- **Hàng đầu (`header`):** nhãn `Mẫu tin chờ duyệt` (`text-sm font-medium text-foreground`) + `StatusChip` (`tone={isCustom ? 'info' : 'muted'}` ghi `Mẫu riêng` hoặc `Mặc định`, không đặt phía trên tiêu đề kiểu eyebrow) bên trái; nút `Sửa mẫu` / `Thu gọn` (`variant="outline" size="sm" h-8`) bên phải.
- **Trạng thái thu gọn (mặc định khi mở `RuleDialog` để popup gọn):**
  - Hiện trực tiếp **khung xem trước kết quả thật** (“Show what the setting produces”): một ô phẳng nền `bg-muted/40 rounded-lg p-3` (không viền ngoài, không shadow) chứa bong bóng tin `rounded-lg border border-border/70 bg-card p-3 text-[13px] leading-relaxed whitespace-pre-line text-foreground` và hàng 2 nút mô phỏng (`Duyệt`, `Từ chối` — dạng phẳng `rounded-md border border-border/70 bg-card py-1.5 text-center text-xs font-medium text-muted-foreground`, không icon màu, không emoji ở chrome UI, không tạo khoảng trống chết bên dưới).
- **Trạng thái mở rộng (`open = true`):**
  - Bố cục **2 cột cân đầu trên desktop** (`grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_15.5rem] md:items-start`) để vừa sửa bên trái vừa thấy tin cập nhật tức thì bên phải mà khung xem trước không bị kéo giãn tạo `panel-void`; trên điện thoại (`390px`) tự xếp 1 cột dọc, không tràn ngang.
  - **Cột trái (Trình soạn):**
    - Hàng thẻ biến dạng phẳng (`flex flex-wrap gap-1.5`): nút `type="button"` ghi `+ {v.label}` (`title={\`{{${v.key}}}\`}`, `h-7 px-2 rounded-md border border-border/70 bg-card text-xs font-medium text-foreground transition-colors hover:bg-muted/60`, **không** dùng `font-mono` trên nhãn tiếng Việt, **không** dùng pill màu sặc sỡ). Bấm vào chèn `{{${v.key}}}` đúng vị trí con trỏ trong `<Textarea ref={ref}>` và trả lại focus + caret sau token vừa chèn.
    - `<Textarea aria-label="Mẫu tin" ref={ref} rows={6} maxLength={WORKFLOW_TEMPLATE_MAX} className="font-mono text-xs leading-relaxed bg-card border-border/80" value={value || meta.defaultTemplate} onChange={...} />`.
    - Hàng chân cột trái (`flex flex-wrap items-center justify-between gap-2`): dòng chú thích ngắn `text-xs text-muted-foreground` (`Dùng chung Chuông Web & Telegram. Hỗ trợ <b>đậm</b>, <i>nghiêng</i>, <u>gạch chân</u>.`) và nút `Khôi phục mặc định` (`variant="ghost" size="sm"`, bật khi `isCustom || value !== ''`, bấm thì `onChange('')`; khi disabled giữ rõ độ tương phản theo token chuẩn).
  - **Cột phải (Xem trước trực tiếp):**
    - Nhãn nhỏ `Tin gửi người duyệt (mẫu)` (`text-xs font-medium text-muted-foreground`) phía trên cùng khung xem trước phẳng `bg-muted/40 rounded-lg p-3` gồm bong bóng tin + 2 nút mô phỏng `Duyệt` / `Từ chối` (dùng chung sub-component `MessagePreview` với trạng thái thu gọn để tránh lặp code).

- [ ] **Step 2: Gắn `WorkflowTemplateField` vào `src/modules/platform/ui/workflow-board.tsx`**

- Xoá `OWN_TEXT_POINTS` (dòng 330) và xoá import `Textarea` không còn dùng trong `workflow-board.tsx`.
- Trong `Track` (thẻ từng bước trên đường ray): khi `rule.telegramTemplate.trim()` có nội dung, nối thêm `Mẫu tin riêng` vào `conditionText` (cùng phân cách ` · `, không thêm badge màu sặc sỡ hay icon thừa).
- Trong `RuleDialog`:
  - Khi `pickPoint` đổi nút (`onValueChange`), đặt lại `telegramTemplate: ''` (để không mang mẫu của nút cũ sang nút mới khi tạo quy tắc mới).
  - Trong `Part title="Báo tin"`: bỏ nhánh `OWN_TEXT_POINTS.includes(key)`, luôn render `<WorkflowTemplateField tableKey={draft.tableKey} actionKey={draft.actionKey} value={draft.telegramTemplate} onChange={(telegramTemplate) => change({ telegramTemplate })} />` khi `draft.notifyApprovers` bật.
  - Giữ một dòng chú thích ngắn duy nhất cho các nút có ảnh đính kèm (`payment_requests.pay`, `hr_timesheet.correction`): `Tin gửi kèm ảnh đính kèm của đơn (nếu có).`

- [ ] **Step 3: Kiểm tra typecheck và rà soát House Rules (`design-taste-frontend`)**

Run:
```bash
npm run typecheck && node /Users/minhkhoa/.agents/skills/design-taste-frontend/scripts/lint.mjs --app src/modules/platform/ui/workflow-template-field.tsx src/modules/platform/ui/workflow-board.tsx
```
Expected: 0 lỗi TypeScript và 0 `FAIL` từ `lint.mjs --app` (không gradient, không shadow trên khối tĩnh, không viền/bóng trùng lặp, không màu cấm, không emoji trên UI chrome).

---

### Task 4: Xoá phần dư (`CorrectionNoticeEditor`, sự kiện cũ), tạo migration dữ liệu và cập nhật tài liệu

**Files:**
- Delete: `src/modules/hr-attendance/ui/correction-notice-editor.tsx`
- Delete: `src/modules/hr-attendance/server/corrections/notice.ts`
- Delete: `src/modules/hr-attendance/domain/correction-notice.ts`
- Delete: `tests/integration/hr-correction-notice.test.ts`
- Modify: `src/modules/hr-attendance/ui.ts`
- Modify: `src/modules/hr-attendance/actions.ts`
- Modify: `src/modules/hr-attendance/index.ts`
- Modify: `src/modules/hr-attendance/server/corrections/actions.ts`
- Modify: `src/app/(app)/workflows/telegram/page.tsx`
- Modify: `src/app/(app)/workflows/telegram/telegram-tabs.tsx`
- Modify: `src/lib/telegram/notifications.ts`
- Modify: `src/modules/platform/ui/telegram-notifications-settings.tsx`
- Modify: `src/modules/platform/server/notifications/service.ts`
- Create (via CLI): `drizzle/0151_gom_mau_tin_duyet_ve_quy_trinh.sql`
- Test: `tests/integration/workflow-template-migration.test.ts`
- Modify: `docs/architecture.md`

**Interfaces:**
- Consumes: `workflow_rules.telegram_template`, `workflow_rules.telegram_group_id`, `app_settings`, `telegram_notification_rules`.
- Produces: Tab `Kết nối Telegram` chỉ còn `<TelegramNotificationsSettings section="connections" />`; bỏ hẳn `TELEGRAM_EVENTS_WITH_OWN_SETTINGS`, `attendance_request`, `salary_advance_request` khỏi danh sách sự kiện thông báo.

- [ ] **Step 1: Xoá 4 file cũ và dọn export/import liên quan**

- Xoá:
  - `src/modules/hr-attendance/ui/correction-notice-editor.tsx`
  - `src/modules/hr-attendance/server/corrections/notice.ts`
  - `src/modules/hr-attendance/domain/correction-notice.ts`
  - `tests/integration/hr-correction-notice.test.ts`
- Sửa `src/modules/hr-attendance/{ui.ts,actions.ts,index.ts,server/corrections/actions.ts}`: bỏ `CorrectionNoticeEditor`, `CorrectionNotice`, `saveCorrectionNoticeAction`, `getCorrectionNotice`.
- Sửa `src/app/(app)/workflows/telegram/page.tsx` và `telegram-tabs.tsx`: bỏ `getCorrectionNotice`, `correctionNotice`, `canEdit` (nếu không còn dùng) và `<CorrectionNoticeEditor />`; đổi `'attendance-approval': 'settings'` trong `OLD_SUBS` để bookmark cũ không gãy.
- Sửa `src/lib/telegram/notifications.ts`:
  - Xoá `'attendance_request'` và `'salary_advance_request'` khỏi `TelegramNotificationEventType`, `TelegramRealtimeEventType`, và mảng `TELEGRAM_NOTIFICATION_EVENTS`.
  - Xoá `TELEGRAM_EVENTS_WITH_OWN_SETTINGS`.
- Sửa `src/modules/platform/ui/telegram-notifications-settings.tsx`: bỏ import `TELEGRAM_EVENTS_WITH_OWN_SETTINGS` và điều kiện lọc theo hằng số này.
- Sửa `src/modules/platform/server/notifications/service.ts`: xoá 2 key `attendance_request` và `salary_advance_request` khỏi `NOTIFICATION_EVENT_TARGETS`.

- [ ] **Step 2: Tạo migration dữ liệu `gom_mau_tin_duyet_ve_quy_trinh`**

Chạy: `npx drizzle-kit generate --custom --name=gom_mau_tin_duyet_ve_quy_trinh`
Ghi SQL vào file vừa sinh (idempotent):
1. Nếu `app_settings` có `key = 'attendanceCorrectionNotice'` và `btrim(coalesce(value->>'template', '')) <> ''`, chép vào `workflow_rules.telegram_template` cho mọi dòng `table_key = 'hr_timesheet' AND action_key = 'correction' AND btrim(telegram_template) = ''`.
2. Nếu `telegram_notification_rules` có dòng đang bật (`enabled = true`) của `attendance_request` có `group_id IS NOT NULL`, gán `telegram_group_id` cho các dòng `workflow_rules` (`hr_timesheet.correction`) đang có `telegram_group_id IS NULL`.
3. Tương tự cho `salary_advance_request` → `workflow_rules` (`hr_payroll.create_advance`): chuyển `group_id` khi `telegram_group_id IS NULL`, và chuyển `message_template` khi `btrim(telegram_template) = ''`.
4. Xoá `app_settings` với `key = 'attendanceCorrectionNotice'` và xoá `telegram_notification_rules` với `event_type IN ('attendance_request', 'salary_advance_request')`.

- [ ] **Step 3: Viết test cho migration dữ liệu**

Tạo `tests/integration/workflow-template-migration.test.ts` (theo mẫu `tests/integration/payment-telegram-events-migration.test.ts`):
- Chèn `app_settings` (`attendanceCorrectionNotice`), `telegram_notification_rules` (`attendance_request`, `salary_advance_request`) và 2 dòng `workflow_rules` (1 dòng rỗng, 1 dòng đã có mẫu/nhóm riêng).
- Thực thi nội dung file SQL `drizzle/0151_gom_mau_tin_duyet_ve_quy_trinh.sql`.
- Kiểm chứng: dòng rỗng nhận đúng mẫu/nhóm cũ; dòng đã có sẵn mẫu/nhóm riêng không bị ghi đè; các dòng cũ trong `app_settings` và `telegram_notification_rules` đã bị xoá sạch.

- [ ] **Step 4: Cập nhật `docs/architecture.md`**

Cập nhật 2 câu trong mục **Quy trình duyệt** và **Tin bot Telegram** của `docs/architecture.md`:
- Bỏ nhắc tới `TELEGRAM_EVENTS_WITH_OWN_SETTINGS` và nhóm dự phòng của `salary_advance_request`.
- Ghi rõ mọi điểm duyệt chỉnh mẫu tin chờ duyệt (kèm biến và xem trước) trực tiếp trên từng bước ở `/workflows` (`workflow_rules.telegram_template`, nguồn định nghĩa ở `src/lib/telegram/workflow-templates.ts`).

- [ ] **Step 5: Chạy toàn bộ kiểm tra cuối cùng và vòng look-and-fix (`design-taste-frontend`)**

Run:
```bash
npx vitest run tests/unit/telegram/workflow-templates.test.ts tests/unit/architecture/modules.test.ts tests/integration/workflow-admin.test.ts tests/integration/workflow-telegram-templates.test.ts tests/integration/workflow-template-migration.test.ts tests/integration/hr-corrections.test.ts tests/integration/telegram-photos.test.ts tests/integration/hr-advance-request-telegram.test.ts tests/integration/payment-workflow.test.ts && npm run typecheck && npm run lint && npm run format:check
```
Expected: Tất cả test, `typecheck`, `lint` (gồm `eslint-plugin-boundaries`) và `format:check` đều PASS.

Sau đó kiểm tra giao diện thật theo `design-taste-frontend` (`references/app-screens.md` §2.7):
1. Chạy `node /Users/minhkhoa/.agents/skills/design-taste-frontend/scripts/lint.mjs --app src/modules/platform/ui/workflow-template-field.tsx src/modules/platform/ui/workflow-board.tsx src/app/\(app\)/workflows/telegram/telegram-tabs.tsx` → `0 FAIL`.
2. Mở `/workflows` (bấm mở popup bước duyệt ở cả chế độ thu gọn & mở rộng `Sửa mẫu` cho Sửa chấm công, Đề nghị chi, Ứng lương, Mua hàng) và `/workflows/telegram?sub=connections` ở 3 kích thước `1440`, `768`, `390` (qua `inspect.mjs --app` hoặc ảnh chụp trình duyệt): rà soát đủ 7 tiêu chí `app-screens.md` §2.7 (không `panel-void`, không `ragged-row`, không lồng 4 lớp, tương phản `>= 4.5:1`, mobile `390px` xếp 1 cột không tràn ngang, tab Kết nối Telegram gọn chỉ còn quản lý nhóm/topic). Sửa tối đa 2–3 vòng nếu thấy lỗi hình ảnh.
