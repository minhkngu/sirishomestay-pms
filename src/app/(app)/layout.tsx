import '@/modules/registrations'
import { db } from '@/db/client'
import { getMyEmployeeId } from '@/modules/hr'
import { AppShell } from '@/components/app-shell/app-shell'
import { menuHrefsFor, navHrefsFor, spaceTabHrefs } from '@/components/app-shell/nav'
import { readOnlyNotices } from '@/components/app-shell/read-only'
import { ReadOnlyBanner } from '@/components/read-only-banner'
import { listFacilities } from '@/modules/facilities'
import { countUnreadNotifications, getAccessContext, getRealAccessContext, notificationScope } from '@/modules/platform'
import {
  NotificationBell,
  NotificationMenuLink,
  NotificationProvider,
  RecordAuditHistory,
  TelegramRecordShare,
} from '@/modules/platform/ui'
import { listRoles, listUsers } from '@/modules/users'
import { SandboxBanner } from '@/modules/users/ui'
import { logout } from '../login/actions'

/** Dữ liệu cho thanh xem thử: đọc bằng quyền thật của quản trị viên, không phải quyền đang xem thử. */
async function loadSandboxBar(ctx: Awaited<ReturnType<typeof getAccessContext>>) {
  const real = await getRealAccessContext()
  const [users, roles, facs] = await Promise.all([
    listUsers(db, real),
    listRoles(db, real),
    listFacilities(db, real, { includeInactive: false, orderBy: 'name' }),
  ])
  return {
    current: {
      userId: ctx.userId,
      permissions: [...ctx.permissions],
      facilityIds: [...ctx.facilityIds],
      allFacilities: ctx.allFacilities ?? false,
    },
    users: users.filter((u) => u.isActive && u.id !== real.userId),
    roles: roles.map((r) => ({ id: r.id, name: r.name, permissions: r.permissions })),
    facilities: facs.map((f) => ({ id: f.id, name: f.name })),
  }
}

export default async function AppLayout({ children, modal }: { children: React.ReactNode; modal: React.ReactNode }) {
  const ctx = await getAccessContext()
  const [employeeId, sandboxBar, unread] = await Promise.all([
    getMyEmployeeId(db, ctx),
    ctx.sandbox ? loadSandboxBar(ctx) : null,
    countUnreadNotifications(db, ctx),
  ])
  // Kiểm quyền để dựng menu không đưa vào Soi quyền: chỉ giữ những lần kiểm của trang đang xem.
  const quiet = { ...ctx, trace: undefined }
  const hrefs = menuHrefsFor(quiet, navHrefsFor(quiet, Boolean(employeeId)))
  return (
    <NotificationProvider initialCount={unread} scope={notificationScope(ctx)}>
      <AppShell
        hrefs={hrefs}
        spaceHrefs={spaceTabHrefs(quiet, hrefs)}
        userName={ctx.fullName}
        logoutAction={logout}
        bell={<NotificationBell />}
        menuExtra={<NotificationMenuLink />}
      >
        {sandboxBar && <SandboxBanner key={sandboxBar.current.userId} {...sandboxBar} />}
        <ReadOnlyBanner notices={readOnlyNotices({ ...ctx, trace: undefined })} />
        {children}
        {modal}
        <TelegramRecordShare />
        <RecordAuditHistory />
      </AppShell>
    </NotificationProvider>
  )
}
