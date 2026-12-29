import {
  DELETE_PERMISSION_OF,
  PERMISSION_LABELS,
  USE_PERMISSIONS,
  VIEW_PERMISSION_OF,
  type AccessTraceEntry,
  type Permission,
  type UsePermission,
} from '@/domain/access'

/** Bốn mức của một khoá quyền; khoá chỉ có bật/tắt thì không có "Chỉ xem" và "Sửa & xoá". */
export type PageAccessLevel = 'none' | 'view' | 'edit' | 'delete'

export const LEVEL_LABELS: Record<PageAccessLevel, string> = {
  none: 'Không có',
  view: 'Chỉ xem',
  edit: 'Sửa',
  delete: 'Sửa & xoá',
}

export function levelChoices(key: UsePermission): PageAccessLevel[] {
  return [
    'none',
    ...(VIEW_PERMISSION_OF[key] ? (['view'] as const) : []),
    'edit',
    ...(DELETE_PERMISSION_OF[key] ? (['delete'] as const) : []),
  ]
}

export function levelOf(perms: ReadonlySet<Permission>, key: UsePermission): PageAccessLevel {
  const del = DELETE_PERMISSION_OF[key]
  const view = VIEW_PERMISSION_OF[key]
  if (del && perms.has(del) && perms.has(key)) return 'delete'
  if (perms.has(key)) return 'edit'
  return view && perms.has(view) ? 'view' : 'none'
}

/** Đặt mức của một khoá, trả danh sách mới. */
export function withLevel(perms: readonly Permission[], key: UsePermission, level: PageAccessLevel): Permission[] {
  const own = [key, VIEW_PERMISSION_OF[key], DELETE_PERMISSION_OF[key]]
  const next = perms.filter((p) => !own.includes(p))
  const add =
    level === 'view'
      ? [VIEW_PERMISSION_OF[key]]
      : level === 'none'
        ? []
        : [key, level === 'delete' ? own[2] : undefined]
  return [...next, ...add.filter((p): p is Permission => !!p)]
}

export type AccessSummaryInput = {
  isAdmin: boolean
  allFacilities: boolean
  facilityNames: string[]
  permissions: Permission[]
  telegramLinked: boolean
  employeeName: string | null
}

/** Khoá là hành động thuần (duyệt, chi...): liệt kê riêng, không xếp vào "Sửa được". */
const isAction = (key: UsePermission) => key.includes('.') && !VIEW_PERMISSION_OF[key]

/** Bốn dòng tóm tắt quyền hiệu lực bằng lời. */
export function summarizeAccess(input: AccessSummaryInput): { label: string; text: string }[] {
  const perms = new Set(input.permissions)
  const links = [
    input.telegramLinked ? 'Telegram đã liên kết' : 'Chưa liên kết Telegram',
    ...(input.employeeName ? [`Hồ sơ nhân viên: ${input.employeeName}`] : []),
  ]
  if (input.isAdmin) {
    return [
      { label: 'Phạm vi', text: 'Toàn hệ thống (quản trị viên)' },
      { label: 'Sửa được', text: 'Mọi trang, kể cả xoá' },
      { label: 'Chỉ xem', text: 'Không có' },
      { label: 'Thao tác và liên kết', text: ['Mọi quyền duyệt', ...links].join(' · ') },
    ]
  }
  const pages = USE_PERMISSIONS.filter((k) => !isAction(k)).map((key) => ({
    label: PERMISSION_LABELS[key],
    level: levelOf(perms, key),
  }))
  const join = (list: string[]) => list.join(', ') || 'Không có'
  const actions = USE_PERMISSIONS.filter((k) => isAction(k) && perms.has(k)).map((k) => PERMISSION_LABELS[k])
  return [
    {
      label: 'Phạm vi',
      text: input.allFacilities
        ? 'Tất cả cơ sở, gồm cơ sở mở sau và khoản Chung'
        : input.facilityNames.length
          ? `${input.facilityNames.length} cơ sở: ${input.facilityNames.join(', ')}`
          : 'Chưa được cấp cơ sở nào',
    },
    {
      label: 'Sửa được',
      text: join(
        pages
          .filter((p) => p.level === 'edit' || p.level === 'delete')
          .map((p) => (p.level === 'delete' ? `${p.label} (xoá được)` : p.label)),
      ),
    },
    { label: 'Chỉ xem', text: join(pages.filter((p) => p.level === 'view').map((p) => p.label)) },
    { label: 'Thao tác và liên kết', text: [join(actions), ...links].join(' · ') },
  ]
}

/** Quyền và cơ sở chỉnh tạm sau khi "Bật thử" một dòng bị chặn: thêm đúng phần còn thiếu, không bớt gì. */
export function grantFromTrace(
  current: { permissions: Permission[]; facilityIds: string[] },
  entry: Pick<AccessTraceEntry, 'permission' | 'kind' | 'reason' | 'facilityId'>,
  allFacilityIds: string[],
): { permissions: Permission[]; facilityIds: string[]; allFacilities?: boolean } {
  const key = entry.permission as UsePermission
  const extra: (Permission | undefined)[] =
    entry.kind === 'view'
      ? [VIEW_PERMISSION_OF[key] ?? key]
      : entry.kind === 'delete'
        ? [key, DELETE_PERMISSION_OF[key]]
        : [entry.permission]
  const permissions = [...new Set([...current.permissions, ...extra.filter((p): p is Permission => !!p)])]
  if (entry.reason !== 'out_of_scope') return { permissions, facilityIds: current.facilityIds }
  if (entry.facilityId === null) return { permissions, facilityIds: allFacilityIds, allFacilities: true }
  const facilityIds = entry.facilityId ? [...new Set([...current.facilityIds, entry.facilityId])] : current.facilityIds
  return { permissions, facilityIds }
}
