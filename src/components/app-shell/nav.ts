import { SPACES } from './nav-routes'
import { tableDef, type NavSection } from '@/core/table-registry'
import {
  WarningIcon as AlertTriangle,
  MoneyIcon as Banknote,
  BellRingingIcon as BellRing,
  StackIcon as Boxes,
  BuildingsIcon as Building2,
  CalendarCheckIcon as CalendarCheck,
  CalendarDotsIcon as CalendarDays,
  AddressBookIcon as Contact,
  ClipboardTextIcon as ClipboardList,
  CoinsIcon as Coins,
  CreditCardIcon as CreditCard,
  DatabaseIcon as Database,
  DoorOpenIcon as DoorOpen,
  FileTextIcon as FileText,
  FileArrowUpIcon as FileUp,
  GaugeIcon as Gauge,
  HandCoinsIcon as HandCoins,
  ClockCounterClockwiseIcon as History,
  IdentificationCardIcon as IdCard,
  ListChecksIcon as ListChecks,
  ReceiptIcon as Receipt,
  GearIcon as Settings,
  SealCheckIcon as BadgeCheck,
  ShoppingCartIcon as ShoppingCart,
  UsersIcon as Users,
  UserGearIcon as UserCog,
  FlowArrowIcon as Workflow,
  WalletIcon as Wallet,
  WrenchIcon as Wrench,
} from '@phosphor-icons/react/ssr'
import type { Icon } from '@phosphor-icons/react'
import { canView, type AccessContext, type UsePermission } from '@/domain/access'
import { canFinanceCash } from '@/domain/table-rules'

/** Tám nhóm điều hướng theo đề án; mã nhóm ổn định, tên hiển thị ở `NAV_SECTION_LABELS`. */
export type { NavSection }

export const NAV_SECTION_ORDER: NavSection[] = [
  'today',
  'rooms',
  'guests',
  'operations',
  'finance',
  'hr',
  'self',
  'admin',
]

export const NAV_SECTION_LABELS: Record<NavSection, string> = {
  today: 'Hôm nay',
  rooms: 'Phòng & cơ sở',
  guests: 'Khách & hợp đồng',
  operations: 'Vận hành',
  finance: 'Tài chính',
  hr: 'Nhân sự',
  self: 'Của tôi',
  admin: 'Quản trị',
}

export type NavItem = {
  /** Mã ổn định của mục: không đổi khi đổi tên hay đường dẫn, để ghim và ẩn mục không vỡ. */
  id: string
  href: string
  label: string
  /** Tên ngắn cho thanh dưới, dùng khi tên đầy đủ không vừa hai dòng. */
  tabLabel?: string
  icon: Icon
  section: NavSection
  requires?: UsePermission | UsePermission[]
  /** Chỉ quản trị viên thấy; không nằm trong bảng quyền vì không cấp được cho vai trò. */
  adminOnly?: boolean
  /** Tên trên thanh bên khi mục đứng đầu một nhóm trang; `label` vẫn là tên trang ở bảng quyền. */
  menuLabel?: string
}

/** Phần chỉ giao diện cần (biểu tượng, quyền mở); tên, đường dẫn, nhóm ở TableRegistry. */
const ENTRIES: Omit<NavItem, 'href' | 'label' | 'section'>[] = [
  { id: 'reminders', icon: BellRing },
  { id: 'tasks', icon: ListChecks },
  {
    id: 'approvals',
    icon: BadgeCheck,
    // Ai cũng thấy: người duyệt xem đơn cần xử lý, nhân viên xem lại các yêu cầu mình đã gửi.
  },
  { id: 'rooms', icon: DoorOpen, requires: 'rooms' },
  { id: 'facilities', icon: Building2, requires: 'facilities' },
  { id: 'customers', icon: Users, requires: 'customers' },
  { id: 'contracts', icon: FileText, requires: 'contracts' },
  { id: 'meters', icon: Gauge, requires: 'meters' },
  { id: 'invoices', icon: Receipt, requires: 'invoices' },
  {
    id: 'housekeeping',
    icon: CalendarCheck,
    requires: ['housekeeping', 'customers'],
  },
  {
    id: 'incidents',
    icon: AlertTriangle,
    requires: 'incidents',
  },
  {
    id: 'maintenance',
    icon: Wrench,
    requires: 'maintenance',
  },
  {
    id: 'assets',
    icon: Boxes,
    requires: ['assets', 'assets.catalog'],
  },
  {
    id: 'purchasing',
    icon: ShoppingCart,
    requires: 'purchasing',
  },
  { id: 'contacts', icon: Contact, requires: 'contacts' },
  { id: 'payment_requests', icon: CreditCard },
  {
    id: 'cashbook',
    tabLabel: 'Giao dịch',
    icon: Wallet,
    requires: 'cashbook',
  },
  {
    id: 'finance_cash',
    icon: Banknote,
    requires: 'payment_requests.pay',
  },
  {
    id: 'operating_cash',
    icon: Banknote,
    requires: 'operating_cash',
  },
  { id: 'hr_staff', icon: IdCard, requires: 'hr_staff' },
  {
    id: 'hr_timesheet',
    icon: CalendarDays,
    requires: ['hr_timesheet.schedule', 'hr_timesheet.attendance'],
  },
  {
    id: 'hr_payroll',
    icon: HandCoins,
    requires: 'hr_payroll',
  },
  {
    id: 'my_schedule',
    tabLabel: 'Lịch của tôi',
    icon: CalendarCheck,
  },
  { id: 'my_payroll', icon: Banknote },
  { id: 'my_advances', icon: Coins },
  { id: 'users', menuLabel: 'Người dùng & Quyền', tabLabel: 'Người dùng', icon: UserCog, requires: 'users' },
  { id: 'workflows', menuLabel: 'Quy trình & Telegram', tabLabel: 'Quy trình', icon: Workflow, adminOnly: true },
  { id: 'settings', menuLabel: 'Cài đặt hệ thống', tabLabel: 'Cài đặt', icon: Settings, requires: 'settings' },
  {
    id: 'templates',
    icon: ClipboardList,
    requires: 'templates',
  },
  { id: 'import', icon: FileUp, requires: 'import' },
  { id: 'audit', menuLabel: 'Dữ liệu & Giám sát', tabLabel: 'Giám sát', icon: History, requires: 'audit' },
  {
    id: 'dev_tables',
    icon: Database,
    adminOnly: true,
  },
]

export const NAV_ITEMS: NavItem[] = ENTRIES.map((entry) => {
  const { label, href, section } = tableDef(entry.id)
  return { ...entry, label, href, section }
})

/** Các mục "của tôi": chỉ hiện khi tài khoản đã liên kết hồ sơ nhân viên. */
export const MY_HR_PAGES = ['/my-schedule', '/my-payroll', '/my-advances']

/** Các đường dẫn menu mà tài khoản này thấy: dùng chung cho thanh bên, thanh dưới và bộ kiểm mốc quyền. */
export function navHrefsFor(ctx: AccessContext, hasEmployee: boolean): string[] {
  return NAV_ITEMS.filter((i) => {
    if (i.adminOnly) return ctx.isAdmin
    if (MY_HR_PAGES.includes(i.href)) return hasEmployee
    if (!i.requires) return true
    if (i.id === 'finance_cash') return canFinanceCash(ctx, 'view')
    const reqs = Array.isArray(i.requires) ? i.requires : [i.requires]
    return reqs.some((r) => canView(ctx, r))
  }).map((i) => i.href)
}

type Tab = (typeof SPACES)[number]['tabs'][number]

const canOpenTab = (ctx: AccessContext, tab: Tab) =>
  tab.adminOnly ? ctx.isAdmin : !tab.requires || canView(ctx, tab.requires)

/**
 * Thanh bên: trang của một nhóm Quản trị gom về mục đầu nhóm; mở được tab nào trong nhóm thì có mục đó.
 * `hrefs` là kết quả `navHrefsFor` (mọi trang mở được).
 */
export function menuHrefsFor(ctx: AccessContext, hrefs: readonly string[]): string[] {
  let menu = [...hrefs]
  for (const space of SPACES.filter((s) => s.grouped)) {
    const members = space.tabs.map((tab) => tab.href)
    menu = menu.filter((href) => !members.includes(href))
    if (space.tabs.some((tab) => canOpenTab(ctx, tab))) menu.push(members[0])
  }
  return menu
}

/** Các tab người này mở được trong những không gian đang có trên menu. */
export function spaceTabHrefs(ctx: AccessContext, menuHrefs: readonly string[]): string[] {
  return SPACES.filter((space) => menuHrefs.includes(space.tabs[0].href)).flatMap((space) =>
    space.tabs.filter((tab) => canOpenTab(ctx, tab)).map((tab) => tab.href),
  )
}
