/** Danh sách đường dẫn thuần (không kéo icon React để E2E/Node dùng trực tiếp). */
export const NAV_ROUTES = [
  { href: '/', label: 'Nhắc việc' },
  { href: '/tasks', label: 'Công việc' },
  { href: '/approvals', label: 'Duyệt' },
  { href: '/facilities', label: 'Cơ sở' },
  { href: '/rooms', label: 'Phòng' },
  { href: '/payments', label: 'Đề nghị chi' },
  { href: '/cashbook', label: 'Giao dịch khách dài hạn' },
  { href: '/finance-cash', label: 'Quỹ kế toán' },
  { href: '/short-term-cash', label: 'Quỹ tiền mặt' },
  { href: '/tenants', label: 'Khách hàng' },
  { href: '/contracts', label: 'Hợp đồng' },
  { href: '/meters', label: 'Chỉ số' },
  { href: '/invoices', label: 'Hoá đơn' },
  { href: '/incidents', label: 'Sự cố' },
  { href: '/maintenance', label: 'Bảo trì định kỳ' },
  { href: '/assets', label: 'Tài sản' },
  { href: '/purchasing', label: 'Mua hàng' },
  { href: '/contacts', label: 'Liên hệ' },
  { href: '/housekeeping', label: 'Dọn phòng' },
  { href: '/hr', label: 'Nhân viên' },
  { href: '/hr/timesheet', label: 'Lịch & công' },
  { href: '/hr/payroll', label: 'Lương' },
  { href: '/my-schedule', label: 'Lịch & công của tôi' },
  { href: '/my-payroll', label: 'Lương của tôi' },
  { href: '/my-advances', label: 'Ứng lương của tôi' },
  { href: '/users', label: 'Người dùng' },
  {
    href: '/workflows',
    label: 'Quy trình duyệt',
    hint: 'Chọn nút nào phải chờ duyệt và ai được duyệt. Bấm vào một bước để sửa.',
  },
  { href: '/settings', label: 'Cài đặt' },
  { href: '/templates', label: 'Mẫu giấy tờ', hint: 'Mẫu hoá đơn, hợp đồng, phụ lục và biên bản soạn trong app.' },
  { href: '/import', label: 'Nhập dữ liệu' },
  { href: '/audit', label: 'Nhật ký', hint: 'Ai đã làm gì, lúc nào, và tin Telegram nào đã gửi.' },
  { href: '/dev/tables', label: 'Bảng dữ liệu (dev)' },
] as const

type SpaceTab = {
  /** Có thể kèm `?tab=` khi tab là một phần của trang. */
  href: string
  label: string
  /** Việc làm được ở tab, hiện dưới tên nhóm Quản trị. */
  hint?: string
  requires?: 'hr_timesheet.attendance' | 'settings' | 'templates' | 'audit' | 'import'
  adminOnly?: boolean
}

/**
 * Không gian Nhân sự, Của tôi, Quản trị: một mục menu, mỗi trang là một tab, giữ nguyên đường dẫn.
 * Tab đầu là đích của mục menu; `requires` chỉ cần khi tab đòi quyền hẹp hơn mục menu.
 * `grouped`: mục menu hiện khi mở được bất kỳ tab nào, nên mọi tab đều khai quyền của mình.
 */
export const SPACES: readonly { label: string; grouped?: boolean; tabs: readonly SpaceTab[] }[] = [
  {
    label: 'Quy trình & Telegram',
    grouped: true,
    tabs: [
      { href: '/workflows', label: 'Quy trình duyệt', adminOnly: true },
      {
        href: '/workflows/telegram',
        label: 'Thông báo & Telegram',
        hint: 'Chọn tin nào hiện trên web, tin nào gửi ra Telegram và lúc nào.',
        requires: 'settings',
      },
    ],
  },
  {
    label: 'Cài đặt hệ thống',
    grouped: true,
    tabs: [
      {
        href: '/settings',
        label: 'Chung & Ngân hàng',
        hint: 'Mức mặc định cho toàn công ty. Hợp đồng và cơ sở có thể đặt riêng.',
        requires: 'settings',
      },
      {
        href: '/settings?tab=catalog',
        label: 'Danh mục vận hành',
        hint: 'Các lựa chọn dùng khi lập phí, ghi công tơ, khai phòng, tài sản và quỹ.',
        requires: 'settings',
      },
      {
        href: '/settings?tab=hr',
        label: 'Nhân sự',
        hint: 'Ca làm, cách chấm công, ngày lễ và mức phạt dùng khi tính lương.',
        requires: 'settings',
      },
      { href: '/templates', label: 'Mẫu giấy tờ', requires: 'templates' },
    ],
  },
  {
    label: 'Dữ liệu & Giám sát',
    grouped: true,
    tabs: [
      { href: '/audit', label: 'Nhật ký', requires: 'audit' },
      {
        href: '/import',
        label: 'Nhập Excel',
        hint: 'Đưa dữ liệu từ file Excel vào hệ thống, xem trước rồi mới ghi.',
        requires: 'import',
      },
      {
        href: '/dev/tables',
        label: 'Bảng dữ liệu (DEV)',
        hint: 'Sửa ở đây ghi thẳng vào database, bỏ qua quy tắc nghiệp vụ của từng màn.',
        adminOnly: true,
      },
    ],
  },
  {
    label: 'Lịch & công',
    tabs: [
      { href: '/hr/timesheet', label: 'Ca & công' },
      { href: '/hr/leaves', label: 'Ngày nghỉ', requires: 'hr_timesheet.attendance' },
      { href: '/hr/overtime', label: 'Tăng ca', requires: 'hr_timesheet.attendance' },
    ],
  },
  {
    label: 'Lương',
    tabs: [
      { href: '/hr/payroll', label: 'Bảng tính' },
      { href: '/hr/payments', label: 'Thực chi' },
      { href: '/hr/advances', label: 'Ứng lương' },
      { href: '/hr/violations', label: 'Vi phạm' },
    ],
  },
  {
    label: 'Lịch & công của tôi',
    tabs: [
      { href: '/my-schedule', label: 'Chấm công' },
      { href: '/my-leaves', label: 'Ngày nghỉ' },
      { href: '/my-overtime', label: 'Tăng ca' },
    ],
  },
  {
    label: 'Lương của tôi',
    tabs: [
      { href: '/my-payroll', label: 'Phiếu lương' },
      { href: '/my-violations', label: 'Vi phạm' },
    ],
  },
]

/** Trang nằm dưới tab phụ của một không gian: menu tô sáng và ghim cũ quy về mục đầu. */
const MEMBER_ROUTES = SPACES.flatMap((space) =>
  space.tabs
    .slice(1)
    .filter((tab) => !tab.href.includes('?'))
    .map((tab) => ({ href: tab.href, label: tab.label, parent: space.tabs[0].href })),
)

/** Trang là tab phụ, chưa có trong `NAV_ROUTES`. */
export const SUB_ROUTES = MEMBER_ROUTES.filter((r) => !NAV_ROUTES.some((n) => n.href === r.href))

/** Mục menu cần tô sáng khi đang ở `pathname`. */
export function menuPathOf(pathname: string): string {
  const sub = MEMBER_ROUTES.find((r) => pathname === r.href || pathname.startsWith(`${r.href}/`))
  return sub ? sub.parent : pathname
}

/**
 * Đường cũ không còn mục menu riêng: mở tiếp về đích mới, giữ nguyên bộ lọc (query). Ghim, link Telegram và F5 cũ vẫn dùng được.
 * `/short-term-guests/new` và `/short-term-guests/[id]` vẫn là popup tạo và chi tiết lần ở, không nằm trong danh sách này.
 */
export const LEGACY_ROUTES: readonly { href: string; to: string }[] = [
  { href: '/short-term-guests', to: '/tenants' },
  { href: '/catalog', to: '/assets' },
  ...MEMBER_ROUTES.map((r) => ({ href: r.href, to: r.parent })),
]

/** Đổi đường dẫn đã lưu (ghim, ẩn mục) từ đường cũ sang đích mới. */
export function currentHref(href: string): string {
  return LEGACY_ROUTES.find((r) => r.href === href)?.to ?? href
}
