# Bỏ Mục Cài đặt Chia sẻ nhanh Telegram (Mặc định luôn bật chia sẻ đường dẫn) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Gỡ bỏ phần **cài đặt** *Chia sẻ nhanh từng dòng qua Telegram* (card cài đặt trong tab `Kết nối Telegram`, lưu `telegram_share_settings` trong `app_settings`, `cachedShareSettings` ở `AppLayout`) — **giữ nguyên 100% tính năng `Chia sẻ qua Telegram` trên menu `⋯` của từng dòng bảng**, mặc định luôn bật cho mọi nhóm Telegram đang hoạt động & người dùng có quyền xem bằng mẫu chia sẻ đường dẫn chuẩn.

**Architecture:** Rút gọn `src/modules/platform/server/telegram/share.ts` chỉ còn `listShareDestinations` (lấy mọi nhóm `isActive = true` + người liên kết Telegram có quyền xem) và `shareRecordToTelegram` (dùng thẳng `DEFAULT_TELEGRAM_SHARE_TEMPLATE`); xoá `telegram-share-settings.tsx` và bỏ hẳn bước đọc cài đặt chia sẻ ở `AppLayout` & `/workflows/telegram`.

**Tech Stack:** Next.js 16 (App Router), React 19, TypeScript, Vitest.

## Global Constraints

- **GIỮ NGUYÊN 100%** nút **`Chia sẻ qua Telegram`** và **`Sao chép link`** trên menu `⋯` của từng dòng bảng (`TelegramRecordShare` & `row-actions.tsx`), cũng như quy tắc lọc người nhận có quyền xem đường dẫn (`filterUsersWithViewAccess`).
- **KHÔNG xoá `src/app/api/telegram/share/route.ts`** (route đang trả `enabledEventTypes` cho `useTelegramEnabledEvents`).
- Không cần migration DB (dữ liệu cũ khoá `telegram_share_settings` trong `app_settings` nếu có sẽ tự bị bỏ qua vô hại).
- Mọi kiểm định `typecheck`, `lint`, `format:check` và `tests/integration/telegram-share.test.ts` phải pass 100%.

## Review Focus

1. **Chia sẻ từ dòng bảng vẫn hoạt động bình thường:** bấm `⋯ → Chia sẻ qua Telegram` trên mọi trang (trừ `/`) vẫn mở popup, hiện đầy đủ mọi nhóm Telegram đang hoạt động (`isActive = true`) và nhân viên có quyền xem mục đó, gửi tin theo mẫu đường dẫn `DEFAULT_TELEGRAM_SHARE_TEMPLATE`.
2. **Nhóm Telegram đã tắt (`isActive = false`):** vẫn không hiện trong danh sách đích và không gửi được vào nhóm đã tắt.
3. **Trang `/workflows/telegram` (tab `Kết nối Telegram`):** không còn card *Chia sẻ nhanh từng dòng qua Telegram*; đường dẫn cũ `?sub=share` vẫn mở gọn về tab `Kết nối Telegram` không lỗi.
4. **`AppLayout`:** bớt được 1 lần đọc `cachedShareSettings` / `getTelegramShareSettings` ở mọi lượt dựng layout (giảm truy vấn thừa).

---

### Task 1: Xoá màn hình & server cài đặt `telegram_share_settings`, chuyển chia sẻ sang mặc định luôn bật

**Files:**
- Delete: `src/modules/platform/ui/telegram-share-settings.tsx`
- Modify: `src/modules/platform/ui.ts` (bỏ export `TelegramShareSettingsCard`)
- Modify: `src/modules/platform/server/telegram/share.ts` (xoá `TelegramShareSettings`, `DEFAULT_TELEGRAM_SHARE_SETTINGS`, `shareSettingsInput`, `getTelegramShareSettings`, `saveTelegramShareSettings`; `listShareDestinations` và `shareRecordToTelegram` bỏ đọc `shareSettings`, luôn bật, lấy mọi nhóm đang hoạt động, dùng thẳng `DEFAULT_TELEGRAM_SHARE_TEMPLATE`)
- Modify: `src/modules/platform/server/telegram/actions.ts` & `src/modules/platform/actions.ts` (bỏ `saveTelegramShareSettingsAction`)
- Modify: `src/modules/platform/index.ts` (bỏ `getTelegramShareSettings`, `saveTelegramShareSettings`, `TelegramShareSettings`)
- Modify: `src/app/(app)/_lib/cached-settings.ts` (xoá `cachedShareSettings`)
- Modify: `src/app/(app)/layout.tsx` (bỏ `cachedShareSettings` / `getTelegramShareSettings`, render `<TelegramRecordShare />`)
- Modify: `src/modules/platform/ui/telegram-record-share.tsx` (bỏ prop `enabled`, mặc định luôn bật trên mọi trang trừ `/`)
- Modify: `src/app/globals.css:1318-1324` (bỏ rule `html[data-telegram-share='off'] [data-row-share]` không còn dùng)
- Modify: `src/app/(app)/workflows/telegram/page.tsx` & `src/app/(app)/workflows/telegram/telegram-tabs.tsx` (bỏ `getTelegramShareSettings`, bỏ prop `share` và `<TelegramShareSettingsCard />`)

**Interfaces:**
- Produces:
  - `listShareDestinations(db, ctx, path?)`: trả về mọi nhóm `telegram_groups` đang `isActive = true` thuộc `currentBotScope()` + danh sách nhân viên đã liên kết Telegram và có quyền xem `path`.
  - `shareRecordToTelegram(db, ctx, input)`: luôn cho phép chia sẻ, gửi theo `DEFAULT_TELEGRAM_SHARE_TEMPLATE` (`📤 {link} — {ghi_chu} · {nguoi_gui}`).
  - `<TelegramRecordShare />`: không còn prop `enabled`.

- [ ] **Step 1: Xoá `src/modules/platform/ui/telegram-share-settings.tsx` và gỡ export khỏi `src/modules/platform/ui.ts`**

- [ ] **Step 2: Gọn `src/modules/platform/server/telegram/share.ts` — bỏ toàn bộ `get/saveTelegramShareSettings`, mặc định luôn bật & dùng `DEFAULT_TELEGRAM_SHARE_TEMPLATE`**

Bỏ các import không còn dùng (`assertGlobalSettings`, `readAppSetting`, `writeAppSetting`, `recordAudit` nếu chỉ dùng cho `saveTelegramShareSettings` — giữ `recordAudit` nếu `shareRecordToTelegram` có dùng).

- [ ] **Step 3: Gỡ `saveTelegramShareSettingsAction`, `cachedShareSettings` và cập nhật `AppLayout`, `TelegramRecordShare`, `globals.css`, `workflows/telegram/`**

- [ ] **Step 4: Quét lại đảm bảo 0 tham chiếu sót tới phần cài đặt chia sẻ**

Run: `grep -rn "TelegramShareSettings\|saveTelegramShareSettings\|getTelegramShareSettings\|cachedShareSettings\|telegram-share-settings" src/`
Expected: 0 kết quả.

---

### Task 2: Cập nhật test, tài liệu & kiểm định tổng thể

**Files:**
- Modify: `tests/integration/telegram-share.test.ts` (giữ toàn bộ ca test `listShareDestinations` và `shareRecordToTelegram`; xoá các ca test `saveTelegramShareSettings` / `getTelegramShareSettings` / tắt chia sẻ trong Cài đặt)
- Modify: `docs/architecture.md:103` (xoá vế *"Cài đặt chia sẻ nằm trong `/settings` (Telegram)."*)

- [ ] **Step 1: Cập nhật `tests/integration/telegram-share.test.ts` và `docs/architecture.md`**

- [ ] **Step 2: Chạy kiểm định đầy đủ**

Run: `npm run typecheck && npm run lint && npm run format:check && npx vitest run tests/integration/telegram-share.test.ts`
Expected: PASS 100%, 0 lỗi, 0 cảnh báo.
