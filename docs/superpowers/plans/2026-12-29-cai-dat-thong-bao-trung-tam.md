# Cài đặt Thông báo Trung tâm (Web làm lõi · Telegram là kênh chuyển tiếp) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Đưa **Cài đặt thông báo** lên làm lõi trung tâm (1 quy tắc · 1 mẫu nội dung cho mỗi sự kiện), với **Chuông Web** (`web_enabled`) và **Telegram** (`telegram_enabled`) là 2 kênh phát độc lập — tắt Telegram hay chưa gắn nhóm thì Thông báo Web (kể cả nút bấm tay & lịch hẹn giờ) vẫn chạy 100%.

**Architecture:** Mở rộng trực tiếp bảng `telegram_notification_rules` thêm 2 cờ kênh (`web_enabled`, `telegram_enabled`) để giữ nguyên 100% quy tắc đang chạy trên DB thật, tạo bộ điều phối trung tâm `dispatchNotification` (dựng nội dung 1 lần → ghi Chuông Web nếu `web_enabled` → chuyển tiếp Telegram nếu `telegram_enabled`), và tách giao diện quản trị thành 2 tab rõ vai trò: **`Cài đặt thông báo`** (nghiệp vụ) và **`Kết nối Telegram`** (hạ tầng nhóm/bot).

**Tech Stack:** Next.js 16 (App Router), React 19, Drizzle ORM + PostgreSQL (`0149`), Vitest + PGlite, Tailwind CSS v4.

**Spec:** [2026-12-29-thong-bao-tren-web-design.md](file:///Users/minhkhoa/Library/Siris%20App/siris-pms/docs/superpowers/specs/2026-12-29-thong-bao-tren-web-design.md)

## Global Constraints

- Không làm mất hoặc hỏng bất kỳ quy tắc Telegram đang tồn tại trong `telegram_notification_rules` (migration mặc định `web_enabled = true`, `telegram_enabled = true` cho dòng cũ).
- Giữ nguyên RLS khoá chặt trên mọi bảng DB và invariant khớp 1–1 giữa `src/db/schema/` và `TableRegistry.devTables`.
- Không tạo polling định kỳ trên trình duyệt; giữ nguyên cơ chế Realtime Broadcast đã dựng ở `0147`.
- Lỗi từ kênh Telegram không bao giờ được làm mất thông báo trên Web hay làm thất bại thao tác nghiệp vụ.
- Toàn bộ nhãn giao diện, mô tả, thông báo lỗi viết bằng tiếng Việt gọn rõ theo `docs/front-end-design.md`.

## Review Focus

1. **Quy tắc chỉ bật Web (`web_enabled = true, telegram_enabled = false`, không chọn nhóm/người Telegram):** lưu được ở form, nút bấm tay (`Báo cuối ca`, `Báo lịch`, `Báo chi lương`) vẫn hiện trên giao diện và gửi lên Chuông Web mà không báo lỗi "chưa bật Telegram".
2. **Quy tắc tắt kênh Web (`web_enabled = false, telegram_enabled = true`):** sự kiện vẫn gửi ra Telegram nhưng **không** ghi dòng mới vào bảng `notifications` trên Web.
3. **Tắt cả 2 kênh (`web_enabled = false, telegram_enabled = false`):** validation chặn không cho lưu quy tắc vô nghĩa (phải bật ít nhất 1 kênh).
4. **Lịch hẹn giờ (`scheduled-run`) chạy khi chưa cấu hình `TELEGRAM_BOT_TOKEN` nhưng có quy tắc `web_enabled = true`:** cron vẫn chạy, ghi thông báo lên Chuông Web và cập nhật `last_sent_date` để không gửi lặp trong ngày.
5. **Mẫu nội dung tuỳ chỉnh (`message_template`) trên quy tắc:** khi có mẫu tuỳ chỉnh, cả Web (đã lọc thẻ HTML) lẫn Telegram đều nhận đúng nội dung theo mẫu mới đó, không bị lệch 2 phiên bản chữ khác nhau.

---

### Task 1: Schema & Migration `0149` thêm cờ kênh `web_enabled` và `telegram_enabled`

**Files:**
- Modify: `src/db/schema/telegram.ts:22-45`
- Create: `drizzle/0149_kenh_cai_dat_thong_bao.sql` (qua `npm run db:generate`)
- Modify: `src/modules/platform/server/telegram-notifications.ts` (schema validation `saveNotificationRule`)
- Test: `tests/integration/notification-channels.test.ts`

**Interfaces:**
- Consumes: `telegramNotificationRules` trong `src/db/schema/telegram.ts`
- Produces:
  - Cột `webEnabled: boolean` (`web_enabled`, default `true`) và `telegramEnabled: boolean` (`telegram_enabled`, default `true`) trên `TelegramNotificationRuleRow`
  - `saveNotificationRule(db, ctx, input)` chấp nhận `{ webEnabled?: boolean; telegramEnabled?: boolean; groupId?: string | null; userIds?: string[] }`:
    - Bắt buộc `webEnabled || telegramEnabled` (cả hai đều `false` → `ValidationError('Bật ít nhất một kênh: trên Web hoặc qua Telegram')`).
    - Chỉ yêu cầu có `groupId` hoặc `userIds.length > 0` khi `telegramEnabled === true`.

- [ ] **Step 1: Viết test thất bại cho validation lưu quy tắc chỉ-Web & chặn tắt cả 2 kênh**

Tạo `tests/integration/notification-channels.test.ts` kiểm:
- Lưu quy tắc `eventType: 'short_term_cash_report'`, `webEnabled: true`, `telegramEnabled: false`, `groupId: null`, `userIds: []` → thành công, trả về `webEnabled: true, telegramEnabled: false`.
- Lưu quy tắc `webEnabled: false`, `telegramEnabled: false` → rejects `ValidationError` chứa `'ít nhất một kênh'`.
- Lưu quy tắc `webEnabled: false`, `telegramEnabled: true`, `groupId: null`, `userIds: []` → rejects `ValidationError` yêu cầu chọn nhóm hoặc người nhận Telegram.

- [ ] **Step 2: Chạy test xác nhận đang fail**

Run: `npx vitest run tests/integration/notification-channels.test.ts`
Expected: FAIL (chưa có cột `webEnabled` / `telegramEnabled`).

- [ ] **Step 3: Cập nhật `src/db/schema/telegram.ts`, sinh migration `0149` và cập nhật `saveNotificationRule`**

- Trong `src/db/schema/telegram.ts`: thêm `webEnabled: boolean('web_enabled').notNull().default(true)` và `telegramEnabled: boolean('telegram_enabled').notNull().default(true)` vào `telegramNotificationRules`.
- Chạy `npm run db:generate` để sinh `drizzle/0149_*.sql`, kiểm lại SQL chỉ có 2 lệnh `ALTER TABLE "telegram_notification_rules" ADD COLUMN ... NOT NULL DEFAULT true`.
- Trong `src/modules/platform/server/telegram-notifications.ts`: cập nhật Zod schema và logic lưu `saveNotificationRule` theo đúng interface trên; cập nhật `toggleTelegramRule` giữ nguyên `webEnabled`/`telegramEnabled`.

- [ ] **Step 4: Chạy test & `db:check` xác nhận pass**

Run: `npx vitest run tests/integration/notification-channels.test.ts && npm run db:migrate && npm run db:check`
Expected: PASS.

---

### Task 2: Bộ điều phối trung tâm `dispatchNotification` (Web làm lõi → Telegram chuyển tiếp)

**Files:**
- Create: `src/modules/platform/server/notifications/dispatch.ts`
- Modify: `src/modules/platform/server/telegram-notifications.ts` (`dispatchTelegramEvent`, `listEnabledNotificationEvents`, `runScheduledTelegramNotifications`, `sendCustomTelegramButton`)
- Modify: `src/modules/platform/index.ts` (export `dispatchNotification`, `listEnabledNotificationEvents`)
- Modify: `src/app/api/telegram/notifications/route.ts` (nếu route trả danh sách sự kiện đang bật)
- Test: `tests/integration/notification-channels.test.ts`

**Interfaces:**
- Consumes: `emitNotification` (`src/modules/platform/server/notifications/service.ts`), `telegramNotificationRules`, `telegramGroups`, `telegramDeliveries`
- Produces:
  - `dispatchNotification(db: DB, input: DispatchNotificationInput): Promise<DispatchNotificationResult>` (trong đó `dispatchTelegramEvent` gọi thẳng `dispatchNotification` để giữ tương thích 100% với mọi module hiện có):
    - **Quy tắc dựng nội dung 1 lần:** nếu quy tắc đầu tiên khớp `(eventType, facilityId)` có `messageTemplate` và `input.variables` → render `resolvedText` từ `messageTemplate` để dùng chung cho cả Web (bản sạch thẻ HTML) lẫn Telegram.
    - **Kênh Web:**
      - Nếu `input.skipWebNotification` là `true` → bỏ qua ghi Web.
      - Với sự kiện **tức thời (`mode === 'realtime'`)**: ghi Web khi **không có quy tắc nào khớp** (mặc định Web luôn nhận tin tức thời) HOẶC có ít nhất 1 quy tắc khớp bật `webEnabled = true`. Nếu có quy tắc khớp nhưng **tất cả đều `webEnabled = false`** → **không** ghi Web.
      - Với sự kiện **nút bấm tay / hẹn giờ (`manual` | `scheduled`)**: ghi Web khi có ít nhất 1 quy tắc khớp đang bật `webEnabled = true`.
    - **Kênh Telegram:** chỉ chạy gửi nhóm/DM cho các quy tắc khớp có `telegramEnabled = true` (và có `groupId` hoặc `userIds`). Nếu `TELEGRAM_BOT_TOKEN` trống → bỏ qua kênh Telegram gọn gàng, không làm hỏng kênh Web.
  - `listEnabledNotificationEvents(db: DB)`: trả về danh sách `eventType` có ít nhất 1 quy tắc `enabled = true` và `(webEnabled = true || telegramEnabled = true)` — để 3 nút bấm tay (`Báo cuối ca`, `Báo lịch`, `Báo chi lương`) tự hiện kể cả khi chỉ bật Web.
  - `runScheduledTelegramNotifications(db: DB, now?: Date)`: chạy lịch hẹn giờ kể cả khi không có `TELEGRAM_BOT_TOKEN` nếu quy tắc có `webEnabled = true`, gọi qua `dispatchNotification` và ghi `lastSentDate` / `lastSentAt`.

- [ ] **Step 1: Viết 5 test tích hợp trong `tests/integration/notification-channels.test.ts` phủ toàn bộ Review Focus**

Kiểm chứng:
1. Sự kiện `short_term_cash_report` với quy tắc `webEnabled = true, telegramEnabled = false`: `listEnabledNotificationEvents` có `'short_term_cash_report'`; gọi `dispatchNotification` ghi đúng 1 dòng vào `notifications`, `sent` Telegram = 0, không ném lỗi.
2. Sự kiện `invoice_payment` với quy tắc `webEnabled = false, telegramEnabled = true`: không ghi dòng nào vào `notifications`.
3. Sự kiện `invoice_payment` với quy tắc `webEnabled = true, messageTemplate = 'Thu {{so_tien}} của {{khach_thue}}'`: dòng lưu trong `notifications` có `title`/`body` khớp đúng mẫu tuỳ chỉnh đã render.
4. `runScheduledTelegramNotifications` với quy tắc `custom_scheduled` (`webEnabled = true, telegramEnabled = false`) khi không có bot token: tạo 1 dòng trong `notifications`, cập nhật `lastSentDate`, gọi lại cùng ngày không tạo trùng.
5. `sendCustomTelegramButton` với quy tắc `custom_button` (`webEnabled = true, telegramEnabled = false`): tạo 1 dòng trong `notifications` và trả `{ ok: true }` không báo lỗi thiếu nhóm Telegram.

- [ ] **Step 2: Chạy test xác nhận đang fail**

Run: `npx vitest run tests/integration/notification-channels.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `dispatchNotification` và nối vào `telegram-notifications.ts`**

- Tạo `src/modules/platform/server/notifications/dispatch.ts` tách gọn logic chọn quy tắc, dựng nội dung 1 lần, gọi `emitNotification` cho Web và gọi bộ gửi Telegram cho các quy tắc `telegramEnabled = true`.
- Chuyển `dispatchTelegramEvent` sang gọi `dispatchNotification`; cập nhật `listEnabledNotificationEvents`, `runScheduledTelegramNotifications` và `sendCustomTelegramButton` theo đúng interface.
- Cập nhật 3 chỗ gọi nút bấm tay (`src/modules/short-term/server/cash-fund/actions.ts`, `src/modules/hr-payroll/server/payroll/actions.ts`, `src/modules/hr-schedule/server/schedule/notice.ts`): chỉ báo lỗi *"Chưa có quy tắc thông báo nào đang bật"* khi `res.matched === 0` (không bắt buộc `sent > 0` của Telegram khi đã gửi lên Web thành công!).

- [ ] **Step 4: Chạy toàn bộ test notification + telegram xác nhận pass**

Run: `npx vitest run tests/integration/notification-channels.test.ts tests/integration/telegram*.test.ts tests/integration/hr-schedule-notice.test.ts`
Expected: PASS.

---

### Task 3: Giao diện quản trị — Tách 2 tab `Cài đặt thông báo` & `Kết nối Telegram`

**Files:**
- Modify: `src/components/app-shell/nav-routes.ts` (đổi nhãn tab quản trị `'Telegram & Thông báo'` → `'Thông báo & Telegram'`)
- Modify: `src/app/(app)/workflows/telegram/telegram-tabs.tsx` (tổ chức 2 tab rõ vai trò: `Cài đặt thông báo` mặc định · `Kết nối Telegram`)
- Modify: `src/modules/platform/ui/telegram-notifications-settings.tsx` (tách phần Quy tắc thông báo có 2 công tắc kênh `Trên Web` / `Qua Telegram` và phần Kết nối nhóm Telegram)
- Modify: `src/modules/platform/server/telegram/actions.ts` (truyền `webEnabled`, `telegramEnabled` trong `saveTelegramRuleAction`)
- Test: `tests/unit/components/nav.test.ts` (cập nhật nếu test kiểm tên nhãn tab)

**Interfaces:**
- Consumes: `saveNotificationRule` (Task 1), `TelegramNotificationRuleRow` có `webEnabled` & `telegramEnabled`
- Produces:
  - Giao diện `/workflows/telegram` gồm 2 tab con rõ ràng (`ParamChips` / `RailTabs`):
    1. **`Cài đặt thông báo`** (mặc định):
       - Hiện danh sách quy tắc chia theo 3 nhóm (`Tức thời · Nút bấm tay · Hẹn giờ`), mỗi dòng gắn chip kênh rõ ràng: `Web` (bật/tắt) và `Telegram: <tên nhóm>` (hoặc `Không gửi Telegram`).
       - Trong dialog Thêm/Sửa quy tắc:
         - 2 checkbox / switch kênh rõ ràng: **`Hiện trên Chuông Web`** (mặc định bật) và **`Chuyển tiếp ra Telegram`** (mặc định bật nếu đã có nhóm; tắt đi thì ẩn ô chọn Nhóm & Người nhận DM và cho phép lưu quy tắc chỉ-Web).
         - Giữ nguyên nút **Sửa mẫu nội dung** (ghi rõ: *"Mẫu này dùng chung cho cả Chuông Web và Telegram"*).
         - Bỏ bắt buộc `disabled={groups.length === 0}` trên nút **Thêm quy tắc** và **Tạo nút** (vì giờ tạo được quy tắc chỉ-Web ngay cả khi chưa nối nhóm Telegram!).
    2. **`Kết nối Telegram`**: quản lý danh sách nhóm Telegram, nút **Thêm thủ công**, **Gửi thử**, **Chặn chuyển tiếp**, **Chia sẻ nhanh từng dòng**, và **Mẫu tin sửa công**.

- [ ] **Step 1: Cập nhật `saveTelegramRuleAction` nhận `webEnabled` và `telegramEnabled`**

Trong `src/modules/platform/server/telegram/actions.ts`: truyền thẳng `webEnabled` và `telegramEnabled` vào `saveNotificationRule`.

- [ ] **Step 2: Tách 2 tab `Cài đặt thông báo` và `Kết nối Telegram` ở `telegram-tabs.tsx` & `telegram-notifications-settings.tsx`**

- Trong `src/modules/platform/ui/telegram-notifications-settings.tsx`: hỗ trợ prop `section?: 'rules' | 'connections' | 'all'` (mặc định `'all'` để không vỡ bất kỳ nơi gọi nào); thêm 2 công tắc `webEnabled` / `telegramEnabled` vào dialog quy tắc; hiển thị chip kênh `Web` / `Telegram` trên từng dòng quy tắc; bỏ điều kiện khoá nút tạo quy tắc khi chưa có nhóm Telegram.
- Trong `src/app/(app)/workflows/telegram/telegram-tabs.tsx`: đổi thứ tự tab đưa **`Cài đặt thông báo`** lên tab mặc định, gom phần nhóm + chia sẻ nhanh + mẫu tin sửa công sang tab **`Kết nối Telegram`** (giữ tương thích `?sub=...`).
- Trong `src/components/app-shell/nav-routes.ts`: cập nhật nhãn `'Telegram & Thông báo'` → `'Thông báo & Telegram'`.

- [ ] **Step 3: Chạy `typecheck`, `lint`, `format:check` và unit test nav**

Run: `npm run typecheck && npm run lint && npm run format:check && npx vitest run tests/unit/components/nav.test.ts`
Expected: PASS (0 lỗi, 0 cảnh báo).

---

### Task 4: Kiểm định tổng thể (Automated + Trình duyệt Desktop & Mobile)

**Files:**
- Modify: `docs/architecture.md` (cập nhật 1 đoạn ngắn về luồng Thông báo trung tâm → 2 kênh Web & Telegram)

- [ ] **Step 1: Chạy bộ test liên quan & build production**

Run: `npx vitest run tests/integration/notification*.test.ts tests/integration/telegram*.test.ts tests/integration/payment-requests.test.ts tests/integration/hr-advance*.test.ts tests/integration/hr-schedule-notice.test.ts && npm run build`
Expected: PASS 100%, `next build` sạch.

- [ ] **Step 2: Soi thực tế trên trình duyệt (Desktop & Mobile 375px)**

Kiểm tra trực tiếp:
- Mở `/workflows/telegram`: thấy rõ 2 tab **`Cài đặt thông báo`** và **`Kết nối Telegram`**; thử tạo 1 quy tắc **chỉ bật Web** (tắt Telegram, không chọn nhóm) → lưu thành công; chip kênh hiện rõ `Web`.
- Thử bấm 1 nút bấm tay (`Báo lịch` hoặc `Báo chi lương` hoặc nút gửi tay) khi chỉ bật Web → thấy thông báo thành công và chấm đỏ **Chuông Web** trên `Topbar` nhảy số, mở Chuông thấy đúng nội dung vừa gửi.
- Kiểm tra trên khung mobile 375px không tràn ngang.

---

## Kết quả triển khai (29/12/2026)

Xong cả 4 việc. Trước khi đưa lên bản thật cần chạy `npm run db:migrate` (thêm hai cột `web_enabled`, `telegram_enabled`; xoá nhóm không còn xoá quy tắc).

Những điều cần biết:

- **Nhiều quy tắc cùng sự kiện:** Chuông Web dùng mẫu của quy tắc bật Web đầu tiên; mỗi quy tắc gửi Telegram theo mẫu riêng.
- **Xoá nhóm Telegram:** quy tắc được giữ lại (migration `0150`). Hết người nhận riêng thì tắt kênh Telegram; không bật Web thì tạm tắt cả quy tắc. Tin tự soạn còn người nhận riêng thì chuông chỉ hiện cho những người đó.
- **Người bấm nút gửi tay** không thấy tin đó trong chuông của chính mình; người khác thấy bình thường.
