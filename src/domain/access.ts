/**
 * Khoá quyền đặt theo bảng và cột của TableRegistry: `bảng` là được sửa, `bảng:view` chỉ xem, `bảng:delete` xoá dòng,
 * `bảng.cột` là cột hoặc nút có kiểm riêng. Nguồn cấp duy nhất là bảng quyền của vai trò; ai duyệt không phải quyền mà do quy trình duyệt.
 */
export const USE_PERMISSIONS = [
  'facilities',
  'rooms',
  'customers',
  'contracts',
  'meters',
  'invoices',
  'cashbook',
  'assets',
  'assets.catalog',
  'purchasing',
  'incidents',
  'contacts',
  'maintenance',
  'tasks.create',
  'housekeeping',
  'operating_cash',
  'finance_cash',
  'hr_staff',
  'hr_timesheet.schedule',
  'hr_timesheet.attendance',
  'hr_payroll',
  'payment_requests',
  'payment_requests.pay',
  'payment_requests.internal',
  'users',
  'templates',
  'import',
  'settings',
  'audit',
] as const
export type UsePermission = (typeof USE_PERMISSIONS)[number]
export const DELETE_PERMISSIONS = [
  'rooms:delete',
  'customers:delete',
  'contracts:delete',
  'meters:delete',
  'invoices:delete',
  'cashbook:delete',
  'assets:delete',
  'assets.catalog:delete',
  'purchasing:delete',
  'contacts:delete',
  'maintenance:delete',
  'housekeeping:delete',
  'operating_cash:delete',
] as const
export type DeletePermission = (typeof DELETE_PERMISSIONS)[number]
/** Quyền chỉ xem: có quyền sửa cùng khoá thì đã gồm xem. */
export const VIEW_PERMISSIONS = [
  'facilities:view',
  'rooms:view',
  'customers:view',
  'contracts:view',
  'meters:view',
  'invoices:view',
  'cashbook:view',
  'assets:view',
  'assets.catalog:view',
  'purchasing:view',
  'incidents:view',
  'contacts:view',
  'maintenance:view',
  'housekeeping:view',
  'operating_cash:view',
  'finance_cash:view',
  'hr_staff:view',
  'hr_timesheet.schedule:view',
  'hr_timesheet.attendance:view',
  'hr_payroll:view',
  'payment_requests:view',
  'users:view',
  'templates:view',
  'settings:view',
] as const
export type ViewPermission = (typeof VIEW_PERMISSIONS)[number]
export const PERMISSIONS = [...USE_PERMISSIONS, ...VIEW_PERMISSIONS, ...DELETE_PERMISSIONS] as const
export type Permission = (typeof PERMISSIONS)[number]
export const DELETE_PERMISSION_OF: Partial<Record<UsePermission, DeletePermission>> = {
  rooms: 'rooms:delete',
  customers: 'customers:delete',
  contracts: 'contracts:delete',
  meters: 'meters:delete',
  invoices: 'invoices:delete',
  cashbook: 'cashbook:delete',
  assets: 'assets:delete',
  'assets.catalog': 'assets.catalog:delete',
  purchasing: 'purchasing:delete',
  contacts: 'contacts:delete',
  maintenance: 'maintenance:delete',
  housekeeping: 'housekeeping:delete',
  operating_cash: 'operating_cash:delete',
}
export const VIEW_PERMISSION_OF: Partial<Record<UsePermission, ViewPermission>> = {
  facilities: 'facilities:view',
  rooms: 'rooms:view',
  customers: 'customers:view',
  contracts: 'contracts:view',
  meters: 'meters:view',
  invoices: 'invoices:view',
  cashbook: 'cashbook:view',
  assets: 'assets:view',
  'assets.catalog': 'assets.catalog:view',
  purchasing: 'purchasing:view',
  incidents: 'incidents:view',
  contacts: 'contacts:view',
  maintenance: 'maintenance:view',
  housekeeping: 'housekeeping:view',
  operating_cash: 'operating_cash:view',
  finance_cash: 'finance_cash:view',
  hr_staff: 'hr_staff:view',
  'hr_timesheet.schedule': 'hr_timesheet.schedule:view',
  'hr_timesheet.attendance': 'hr_timesheet.attendance:view',
  hr_payroll: 'hr_payroll:view',
  payment_requests: 'payment_requests:view',
  users: 'users:view',
  templates: 'templates:view',
  settings: 'settings:view',
}
export const PERMISSION_LABELS: Record<Permission, string> = {
  facilities: 'Cơ sở',
  'facilities:view': 'Xem cơ sở',
  rooms: 'Phòng',
  'rooms:view': 'Xem phòng',
  'rooms:delete': 'Xoá phòng',
  customers: 'Khách hàng',
  'customers:view': 'Xem khách hàng',
  'customers:delete': 'Xoá khách hàng',
  contracts: 'Hợp đồng',
  'contracts:view': 'Xem hợp đồng',
  'contracts:delete': 'Xoá hợp đồng',
  meters: 'Chỉ số',
  'meters:view': 'Xem chỉ số',
  'meters:delete': 'Xoá chỉ số',
  invoices: 'Hoá đơn',
  'invoices:view': 'Xem hoá đơn',
  'invoices:delete': 'Xoá hoá đơn',
  cashbook: 'Thu chi',
  'cashbook:view': 'Xem thu chi',
  'cashbook:delete': 'Xoá thu chi',
  assets: 'Tài sản',
  'assets:view': 'Xem tài sản',
  'assets:delete': 'Xoá tài sản',
  'assets.catalog': 'Danh mục sản phẩm',
  'assets.catalog:view': 'Xem danh mục sản phẩm',
  'assets.catalog:delete': 'Xoá danh mục sản phẩm',
  purchasing: 'Mua hàng',
  'purchasing:view': 'Xem mua hàng',
  'purchasing:delete': 'Xoá mua hàng',
  incidents: 'Sự cố',
  'incidents:view': 'Xem sự cố',
  contacts: 'Liên hệ',
  'contacts:view': 'Xem liên hệ',
  'contacts:delete': 'Xoá liên hệ',
  maintenance: 'Bảo trì định kỳ',
  'maintenance:view': 'Xem bảo trì định kỳ',
  'maintenance:delete': 'Xoá bảo trì định kỳ',
  'tasks.create': 'Giao việc',
  housekeeping: 'Dọn phòng',
  'housekeeping:view': 'Xem dọn phòng',
  'housekeeping:delete': 'Xoá dọn phòng',
  operating_cash: 'Quỹ tiền mặt',
  'operating_cash:view': 'Xem quỹ tiền mặt',
  'operating_cash:delete': 'Xoá quỹ tiền mặt',
  finance_cash: 'Quỹ kế toán',
  'finance_cash:view': 'Xem quỹ kế toán',
  hr_staff: 'Hồ sơ nhân viên',
  'hr_staff:view': 'Xem hồ sơ nhân viên',
  'hr_timesheet.schedule': 'Lịch làm việc',
  'hr_timesheet.schedule:view': 'Xem lịch làm việc',
  'hr_timesheet.attendance': 'Chấm công',
  'hr_timesheet.attendance:view': 'Xem chấm công',
  hr_payroll: 'Bảng lương',
  'hr_payroll:view': 'Xem bảng lương',
  payment_requests: 'Đề nghị chi',
  'payment_requests:view': 'Xem đề nghị chi',
  'payment_requests.pay': 'Chi tiền',
  'payment_requests.internal': 'Tài chính nội bộ',
  users: 'Người dùng',
  'users:view': 'Xem người dùng',
  templates: 'Mẫu giấy tờ',
  'templates:view': 'Xem mẫu giấy tờ',
  import: 'Nhập dữ liệu',
  settings: 'Cài đặt',
  'settings:view': 'Xem cài đặt',
  audit: 'Nhật ký',
}
const USE_DESCRIPTIONS: Record<UsePermission, string> = {
  facilities: 'Sửa thông tin cơ sở được cấp, ngừng hoặc dùng lại cơ sở. Chỉ quản trị viên được tạo hoặc xoá cơ sở.',
  rooms: 'Thêm, sửa phòng ở các cơ sở được cấp, kể cả sửa nhanh, ngừng hoặc dùng lại nhiều phòng cùng lúc.',
  hr_staff:
    'Thêm, sửa hồ sơ nhân viên: thông tin cá nhân, nhóm, ngày vào và nghỉ việc, tài khoản liên kết, mức lương, lịch chuẩn. Thấy số tài khoản ngân hàng đầy đủ. Hồ sơ đã có dữ liệu không xoá được, chỉ nhập ngày nghỉ việc.',
  'hr_timesheet.schedule':
    'Xếp ca và sửa lịch làm việc: thêm ca, kéo ca sang ngày khác, đổi nhân viên của ca (ca đã chấm công thì không đổi được).',
  'hr_timesheet.attendance':
    'Sửa bảng chấm công, nhập công từ Excel, quản lý ngày nghỉ và tăng ca. Xem mọi yêu cầu sửa chấm công; ai duyệt do quy trình duyệt quyết định. Nhân viên tự chấm công và gửi yêu cầu sửa không cần quyền này.',
  hr_payroll:
    'Tính và chốt bảng lương, ghi thực chi lương, ứng lương (kèm biên nhận), vi phạm, thưởng và điều chỉnh lương. Thấy số tài khoản ngân hàng đầy đủ của nhân viên.',
  payment_requests:
    'Quyền cũ, nay chỉ còn để xem phiếu như mức Chỉ xem. Ai cũng lập được phiếu ở các cơ sở được cấp, không cần quyền này.',
  'payment_requests.pay':
    'Bấm Đã chi phiếu Chờ chi (quy trình duyệt, nếu có, đã xong), kèm chứng từ; khoản chi tự ghi sang Thu chi, Mua hàng, Quỹ tiền mặt mà không cần quyền ở các mục đó. Dùng Quỹ kế toán: nạp, rút, sửa phương thức hoặc chứng từ khoản đã chi, hoàn phiếu đã chi. Không chỉnh được giá phiếu. Thấy số tài khoản đầy đủ trên phiếu. Không tự thấy phiếu nội bộ, không xoá được phiếu đã chi: hai việc này cần Tài chính nội bộ.',
  'payment_requests.internal':
    'Xem các phiếu "nội bộ" (vd. chi lương, thanh toán bên ngoài), được đánh dấu phiếu mình lập là nội bộ, và xoá được phiếu đã chi mà mình xem được. Người không có quyền này không thấy phiếu nội bộ, trừ phiếu mình được phân công duyệt; chi phiếu nội bộ vẫn cần quyền Chi tiền. Quản trị viên luôn thấy.',
  customers:
    'Thêm, sửa hồ sơ khách hàng (ngắn hạn và dài hạn) và giấy tờ của khách ở các cơ sở được cấp. Chỉ quyền Sửa mới thấy đầy đủ số passport, CCCD và ảnh giấy tờ. Cũng mở được trang Dọn phòng.',
  contracts:
    'Lập, sửa hợp đồng thuê và hợp đồng cọc, phụ lục, biên bản bàn giao (kèm ảnh bàn giao và bản hợp đồng đã ký); xuất ra Word hoặc PDF.',
  meters: 'Ghi chỉ số điện, nước, quản lý đồng hồ của phòng và sửa chỉ số đã ghi ở các cơ sở được cấp.',
  invoices: 'Tạo, sửa hoá đơn tháng cho hợp đồng; xuất hoá đơn và phiếu thu ra PDF.',
  cashbook:
    'Ghi thu và cọc từ khách dài hạn ở trang Giao dịch khách dài hạn. Trang này không tạo khoản chi trực tiếp (chi đi qua Đề nghị chi).',
  assets: 'Quản lý Tài sản: thêm, sửa tài sản và vật tư, chuyển vị trí, thay thế, thanh lý.',
  'assets.catalog':
    'Quản lý Danh mục sản phẩm: thêm, sửa mẫu tài sản và vật tư dùng để chọn khi mua hàng hoặc nhập đồ có sẵn. Người có quyền Tài sản hoặc Mua hàng vẫn xem được danh mục để chọn.',
  purchasing:
    'Quản lý Mua hàng: lập, sửa lô mua, ghi khoản chi và phân bổ. Được chi tiền mặt cho khoản mua tài sản mà không cần quyền Quỹ tiền mặt, nhưng không xem được số dư quỹ. Nhận hàng vào kho cần thêm quyền Sửa tài sản.',
  incidents:
    'Báo sự cố ở các cơ sở được cấp và được chọn làm người thực hiện, người theo dõi. Xem và sửa từng sự cố theo tên trong sự cố, không theo quyền này: người thực hiện xem, sửa, đổi trạng thái và xoá; người theo dõi chỉ xem và trao đổi. Không có tên thì không xem được, kể cả quản trị viên và người báo.',
  contacts:
    'Thêm, sửa liên hệ thợ và nhà cung cấp, kể cả số tài khoản ngân hàng. Không có quyền này vẫn thấy tên, số điện thoại trong sự cố nhưng không thấy số tài khoản.',
  maintenance: 'Lập, sửa các việc bảo trì định kỳ và nhật ký đã làm (kèm ảnh) ở các cơ sở được cấp.',
  'tasks.create':
    'Tạo và giao việc ở trang Công việc. Xem và sửa từng việc theo tên trong việc, không theo quyền này: người thực hiện xem, sửa, đổi trạng thái và xoá; người theo dõi chỉ xem và trao đổi. Không có tên thì không xem được, kể cả quản trị viên và người giao.',
  housekeeping: 'Xếp, sửa lịch dọn phòng ở các cơ sở được cấp. Người có quyền Khách hàng cũng mở được trang này.',
  operating_cash: 'Xem số dư và ghi thu, chi trong Quỹ tiền mặt của khách ngắn hạn.',
  users:
    'Xem danh sách người dùng, tạo và sửa vai trò (mẫu quyền); chỉ cấp được quyền chính mình đang có. Thêm, sửa, khoá người dùng và đặt mật khẩu cho người khác là việc của quản trị viên.',
  templates: 'Soạn, sửa mẫu hợp đồng, phụ lục, biên bản bằng trình soạn trong ứng dụng.',
  import:
    'Nhập từ Excel: cơ sở và phòng, khách thuê, hợp đồng thuê, số dư cọc, công nợ, chỉ số điện nước, tài sản; chỉ nhập vào các cơ sở được cấp.',
  settings:
    'Mở trang Cài đặt: Telegram và người duyệt, mẫu ca, ngày lễ, quy chuẩn vi phạm, chấm công theo vị trí, loại phí, tiện ích… Danh mục dùng chung mọi cơ sở chỉ người có phạm vi tất cả cơ sở mới sửa được.',
  audit:
    'Xem toàn bộ Nhật ký thay đổi (ai sửa gì, lúc nào). Không có quyền này vẫn xem được lịch sử từng dòng ở các trang mình có quyền.',
  finance_cash: 'Xem và nạp, rút Quỹ kế toán.',
}
const VIEW_DESCRIPTIONS: Partial<Record<ViewPermission, string>> = {
  'facilities:view': 'Xem thông tin các cơ sở được cấp, không sửa được.',
  'rooms:view': 'Xem danh sách và chi tiết phòng ở các cơ sở được cấp, không sửa được.',
  'hr_staff:view': 'Xem hồ sơ nhân viên, không sửa được; số tài khoản ngân hàng hiện đã che, chỉ còn 4 số cuối.',
  'hr_timesheet.schedule:view':
    'Xem lịch làm việc và ngày nghỉ, không sửa được. Không thấy loại công và giờ chấm công thực tế.',
  'hr_timesheet.attendance:view':
    'Xem bảng chấm công, ngày nghỉ, tăng ca; không sửa, không duyệt yêu cầu sửa chấm công.',
  'hr_payroll:view': 'Xem bảng lương, thực chi, ứng lương, vi phạm; không sửa được.',
  'payment_requests:view': 'Xem mọi phiếu Đề nghị chi ở các cơ sở được cấp, trừ phiếu nội bộ.',
  'customers:view':
    'Xem hồ sơ khách hàng ở các cơ sở được cấp, không sửa được. Số passport, CCCD hiện đã che và không xem được ảnh giấy tờ.',
  'users:view': 'Xem danh sách người dùng và vai trò, không sửa được.',
  'settings:view': 'Xem trang Cài đặt, không sửa được.',
  'incidents:view':
    'Mở được trang Sự cố nhưng không xem được sự cố nào: chỉ người có tên trong sự cố mới xem được, và chỉ người có quyền Sửa sự cố hoặc quản trị viên mới được chọn vào sự cố.',
}
const DELETE_DESCRIPTIONS: Record<DeletePermission, string> = {
  'rooms:delete': 'Xoá phòng, kể cả xoá nhiều phòng cùng lúc; xoá kèm dữ liệu gắn với phòng. Cần có quyền Sửa phòng.',
  'customers:delete': 'Xoá hồ sơ khách hàng tạo nhầm (chưa gắn chứng từ nào). Cần có quyền Sửa khách hàng.',
  'contracts:delete':
    'Xoá hợp đồng; mỗi lần sửa hay xoá đều được chụp lại để xem lịch sử và khôi phục. Cần có quyền Sửa hợp đồng.',
  'meters:delete': 'Xoá chỉ số đã ghi. Cần có quyền Sửa chỉ số.',
  'invoices:delete': 'Xoá hoá đơn. Cần có quyền Sửa hoá đơn.',
  'cashbook:delete': 'Xoá giao dịch thu, cọc của khách dài hạn. Cần có quyền Sửa thu chi.',
  'assets:delete': 'Xoá tài sản và vật tư. Cần có quyền Sửa tài sản.',
  'assets.catalog:delete': 'Xoá mẫu danh mục chưa được dùng. Cần có quyền Sửa danh mục.',
  'purchasing:delete': 'Xoá lô mua hàng và khoản chi của lô. Cần có quyền Sửa mua hàng.',
  'contacts:delete': 'Xoá liên hệ. Cần có quyền Sửa liên hệ.',
  'maintenance:delete': 'Xoá việc bảo trì định kỳ. Cần có quyền Sửa bảo trì định kỳ.',
  'housekeeping:delete': 'Xoá lịch dọn phòng. Cần có quyền Sửa dọn phòng.',
  'operating_cash:delete': 'Xoá khoản ghi trong Quỹ tiền mặt. Cần có quyền Sửa quỹ tiền mặt.',
}
/** Mô tả từng quyền, dùng ở bảng phân quyền. Quyền Xem không có mô tả riêng thì dùng câu chung. */
export const PERMISSION_DESCRIPTIONS: Record<Permission, string> = Object.fromEntries(
  PERMISSIONS.map((p) => [
    p,
    (USE_DESCRIPTIONS as Record<string, string>)[p] ??
      (DELETE_DESCRIPTIONS as Record<string, string>)[p] ??
      VIEW_DESCRIPTIONS[p as ViewPermission] ??
      `${PERMISSION_LABELS[p]}: chỉ xem, không thêm, sửa hay xoá được.`,
  ]),
) as Record<Permission, string>

import { ForbiddenError, NotFoundError } from './errors'

export { ForbiddenError, NotFoundError }

export type AccessContext = {
  userId: string
  email: string
  fullName: string
  permissions: Set<Permission>
  facilityIds: Set<string>
  /** Tổng số cơ sở trong hệ thống lúc nạp quyền; thiếu thì không biết ai thấy tất cả toà. */
  facilityCount?: number
  /**
   * Được gán "tất cả cơ sở", kể cả cơ sở mở sau này. Chưa bật cho ai khi chưa chốt cách cấp phạm vi tương lai:
   * thiếu thì dùng quy tắc cũ (số toà được gán ≥ số toà đang có).
   */
  allFacilities?: boolean
  /** Nơi cấp từng quyền (vai trò nào) để hiện trên thẻ quyền hiệu lực; không có khi quyền được chỉnh tạm. */
  permissionSources?: ReadonlyMap<Permission, string[]>
  /** Mã quyền được mở trên mọi cơ sở (phạm vi "Tất cả dòng" của bảng quyền); phạm vi cơ sở chung không đổi. */
  allRows?: ReadonlySet<Permission>
  /** Hành động bị cấm theo bảng quyền vai trò: `bảng.cột` hoặc `bảng.+add`. */
  denied?: ReadonlySet<string>
  /** Mốc "đã đọc tất cả thông báo" nạp kèm hồ sơ (null là chưa bấm); bỏ trống thì câu đếm tự đọc. */
  notificationsReadAllAt?: string | null
  /** Quyền quản trị toàn hệ thống. */
  /** Mức ghi đè Quỹ kế toán theo bảng quyền vai trò; bỏ trống thì đi theo quyền Chi tiền. */
  financeCash?: 'none' | 'view' | 'edit'
  isAdmin: boolean
  /** Có giá trị khi quản trị viên đang xem thử như tài khoản khác (mọi thay đổi bị huỷ, không lưu). */
  sandbox?: { realUserId: string; realName: string }
  /** Soi quyền: chỉ gắn khi đang xem thử, nhận từng lần kiểm quyền. */
  trace?: (entry: AccessTraceEntry) => void
}

export type AccessCheckKind = 'view' | 'do' | 'delete'
export type AccessTraceReason = 'admin' | 'granted' | 'missing_permission' | 'out_of_scope'
export type AccessTraceEntry = {
  permission: Permission
  kind: AccessCheckKind
  /** Không có: hỏi không kèm cơ sở; null: bản ghi Chung hoặc mất cơ sở. */
  facilityId?: string | null
  allowed: boolean
  reason: AccessTraceReason
  /** Nơi cấp quyền đang dùng (vai trò nào). */
  sources: string[]
}

/** Mã quyền đang kiểm (xem thì tính cả mã Xem) có được mở trên mọi cơ sở không. */
function wide(ctx: AccessContext, perm: Permission, view = false): boolean {
  if (ctx.allRows?.has(perm)) return true
  const code = view ? VIEW_PERMISSION_OF[perm as UsePermission] : undefined
  return code !== undefined && !!ctx.allRows?.has(code)
}

function inScope(ctx: AccessContext, facilityId: string, perm: Permission, view = false): boolean {
  return ctx.isAdmin || ctx.facilityIds.has(facilityId) || wide(ctx, perm, view)
}

/** Khách thuê mất cơ sở (cơ sở bị xoá) không thuộc phạm vi cơ sở nào: chỉ admin thấy. Dùng làm id cơ sở khi kiểm quyền. */
export const NO_FACILITY = '00000000-0000-0000-0000-000000000000'
export const facilityKey = (facilityId: string | null): string => facilityId ?? NO_FACILITY

/** Quản trị viên, hoặc người được gán đủ mọi cơ sở đang có: được thấy và thao tác khoản chung (không thuộc cơ sở nào). */
export function seesAllFacilities(ctx: AccessContext): boolean {
  if (ctx.isAdmin || ctx.allFacilities) return true
  return ctx.facilityCount !== undefined && ctx.facilityCount > 0 && ctx.facilityIds.size >= ctx.facilityCount
}

function holds(ctx: AccessContext, perm: Permission): boolean {
  return ctx.isAdmin || ctx.permissions.has(perm)
}

function holdsView(ctx: AccessContext, perm: UsePermission): boolean {
  const view = VIEW_PERMISSION_OF[perm]
  return holds(ctx, perm) || (view !== undefined && holds(ctx, view))
}

function holdsDelete(ctx: AccessContext, perm: UsePermission): boolean {
  const del = DELETE_PERMISSION_OF[perm]
  return del !== undefined && (ctx.isAdmin || (holds(ctx, perm) && holds(ctx, del)))
}

/** Quyết định một lần kiểm quyền và ghi lại cho Soi quyền. Mọi hàm kiểm công khai đi qua đây đúng một lần. */
function decide(
  ctx: AccessContext,
  permission: Permission,
  kind: AccessCheckKind,
  facilityId: string | null | undefined,
  scoped: boolean,
  granted: boolean,
): boolean {
  const allowed = ctx.isAdmin ? granted : scoped && granted
  if (ctx.trace) {
    const related =
      kind === 'view'
        ? [permission, VIEW_PERMISSION_OF[permission as UsePermission]]
        : kind === 'delete'
          ? [permission, DELETE_PERMISSION_OF[permission as UsePermission]]
          : [permission]
    const sources = [...new Set(related.flatMap((p) => (p ? (ctx.permissionSources?.get(p) ?? []) : [])))]
    const reason = ctx.isAdmin ? 'admin' : !scoped ? 'out_of_scope' : granted ? 'granted' : 'missing_permission'
    ctx.trace({ permission, kind, facilityId, allowed, reason, sources })
  }
  return allowed
}

const assigned = (ctx: AccessContext, perm: Permission, facilityId?: string, view = false) =>
  facilityId === undefined || ctx.facilityIds.has(facilityId) || wide(ctx, perm, view)

export function can(ctx: AccessContext, perm: Permission, facilityId?: string): boolean {
  return decide(ctx, perm, 'do', facilityId, assigned(ctx, perm, facilityId), holds(ctx, perm))
}

/** Xem được: có quyền Xem hoặc quyền Sửa của mục đó (quyền Sửa đã gồm Xem). Ghi dữ liệu vẫn dùng `can` / `assertCan`. */
export function canView(ctx: AccessContext, perm: UsePermission, facilityId?: string): boolean {
  return decide(ctx, perm, 'view', facilityId, assigned(ctx, perm, facilityId, true), holdsView(ctx, perm))
}

/** Danh mục dùng chung mọi cơ sở (loại phí, đơn vị, loại đồng hồ, tiện ích): cần quyền Cài đặt và phạm vi tất cả cơ sở. */
export function assertGlobalSettings(ctx: AccessContext): void {
  assertCan(ctx, 'settings')
  if (facilityScope(ctx) !== 'all') throw new ForbiddenError('Danh mục dùng chung chỉ quản trị sửa được')
}

export function assertCanView(ctx: AccessContext, perm: UsePermission, facilityId?: string): void {
  const allowed = canView(ctx, perm, facilityId)
  if (facilityId !== undefined && !inScope(ctx, facilityId, perm, true)) throw new NotFoundError()
  if (!allowed) throw new ForbiddenError()
}

/** Quyền người dùng có trong nhóm, tính cả quyền Xem được suy ra từ quyền Sửa. Dùng khi kiểm tra có được cấp quyền đó cho người khác không. */
export function holdsPermission(ctx: AccessContext, perm: Permission): boolean {
  if (ctx.isAdmin || ctx.permissions.has(perm)) return true
  const use = (Object.keys(VIEW_PERMISSION_OF) as UsePermission[]).find((u) => VIEW_PERMISSION_OF[u] === perm)
  return use !== undefined && ctx.permissions.has(use)
}

/** Ném NotFoundError khi cơ sở ngoài phạm vi (không lộ sự tồn tại), ForbiddenError khi thiếu nhóm quyền. */
export function assertCan(ctx: AccessContext, perm: Permission, facilityId?: string): void {
  const allowed = can(ctx, perm, facilityId)
  if (facilityId !== undefined && !inScope(ctx, facilityId, perm)) throw new NotFoundError()
  if (!allowed) throw new ForbiddenError()
}

/** Cơ sở được thấy; truyền `perm` ở truy vấn đọc để tính cả phạm vi "Tất cả dòng" của bảng đó. */
export function facilityScope(ctx: AccessContext, perm?: UsePermission): string[] | 'all' {
  return ctx.isAdmin || (perm && wide(ctx, perm, true)) ? 'all' : [...ctx.facilityIds]
}

/** Số passport/CCCD và ảnh giấy tờ chỉ người có quyền Khách hàng tại cơ sở đó xem được. */
export function canViewTenantIdentity(ctx: AccessContext, facilityId: string): boolean {
  return can(ctx, 'customers', facilityId)
}

/** "012345678901" → "•••••8901" */
export function maskId(s: string | null | undefined): string {
  if (!s) return ''
  return '•••••' + s.slice(-4)
}

export function canDelete(ctx: AccessContext, perm: UsePermission, facilityId?: string): boolean {
  return decide(ctx, perm, 'delete', facilityId, assigned(ctx, perm, facilityId), holdsDelete(ctx, perm))
}

export function assertCanDelete(ctx: AccessContext, perm: UsePermission, facilityId?: string): void {
  const allowed = canDelete(ctx, perm, facilityId)
  if (facilityId !== undefined && !inScope(ctx, facilityId, perm)) throw new NotFoundError()
  if (!allowed) throw new ForbiddenError()
}

// ---------------------------------------------------------------------------
// Quyết định theo bản ghi, có chính sách tường minh cho bản ghi không thuộc cơ sở nào
// ---------------------------------------------------------------------------

/**
 * Bản ghi không có cơ sở (khoản Chung, hồ sơ mất cơ sở):
 * - `all_facilities`: cần quyền hành động và phạm vi tất cả cơ sở;
 * - `admin_only`: chỉ quản trị viên.
 */
export type NullFacilityPolicy = 'all_facilities' | 'admin_only'

function recordInScope(ctx: AccessContext, facilityId: string | null, nullPolicy: NullFacilityPolicy): boolean {
  if (ctx.isAdmin) return true
  if (facilityId === null) return nullPolicy === 'all_facilities' && seesAllFacilities(ctx)
  return ctx.facilityIds.has(facilityId)
}

export function canOnRecord(
  ctx: AccessContext,
  perm: Permission,
  facilityId: string | null,
  nullPolicy: NullFacilityPolicy,
): boolean {
  return decide(ctx, perm, 'do', facilityId, recordInScope(ctx, facilityId, nullPolicy), holds(ctx, perm))
}

export function canViewOnRecord(
  ctx: AccessContext,
  perm: UsePermission,
  facilityId: string | null,
  nullPolicy: NullFacilityPolicy,
): boolean {
  return decide(ctx, perm, 'view', facilityId, recordInScope(ctx, facilityId, nullPolicy), holdsView(ctx, perm))
}

export function canDeleteOnRecord(
  ctx: AccessContext,
  perm: UsePermission,
  facilityId: string | null,
  nullPolicy: NullFacilityPolicy,
): boolean {
  return decide(ctx, perm, 'delete', facilityId, recordInScope(ctx, facilityId, nullPolicy), holdsDelete(ctx, perm))
}

/** Ngoài phạm vi thì ném NotFoundError (không lộ sự tồn tại), thiếu quyền thì ForbiddenError. */
export function assertCanOnRecord(
  ctx: AccessContext,
  perm: Permission,
  facilityId: string | null,
  nullPolicy: NullFacilityPolicy,
): void {
  const allowed = canOnRecord(ctx, perm, facilityId, nullPolicy)
  if (!recordInScope(ctx, facilityId, nullPolicy)) throw new NotFoundError()
  if (!allowed) throw new ForbiddenError()
}

export function assertCanDeleteOnRecord(
  ctx: AccessContext,
  perm: UsePermission,
  facilityId: string | null,
  nullPolicy: NullFacilityPolicy,
): void {
  const allowed = canDeleteOnRecord(ctx, perm, facilityId, nullPolicy)
  if (!recordInScope(ctx, facilityId, nullPolicy)) throw new NotFoundError()
  if (!allowed) throw new ForbiddenError()
}

export const roleSourceLabel = (roleName: string) => `Vai trò ${roleName}`
/** Nguồn cấp của quyền đến từ quy tắc chỉnh riêng cho một người. */
export const USER_SOURCE_LABEL = 'Chỉnh riêng'
