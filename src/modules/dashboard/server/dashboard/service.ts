import { incidentMemberCondition } from '@/modules/leasing'
import { listDueMaintenance } from '@/modules/maintenance'
import { and, asc, eq, gte, inArray, isNotNull, isNull, lt, lte, ne, sql } from 'drizzle-orm'
import {
  addenda,
  depositContracts,
  depositEntries,
  facilities,
  files,
  incidents,
  invoiceLines,
  invoices,
  leaseOccupants,
  leases,
  meterReadings,
  meters,
  payments,
  rooms,
  tenants,
} from '@/db'
import type { DB } from '@/db/client'
import { can, facilityScope, type AccessContext, canView } from '@/domain/access'
import { addDays, hourVN, todayVN } from '@/domain/dates'
import { buildReminders, type Reminder, type Snapshot } from '../../domain/reminders'
import { collectExtraReminders, getSettings } from '@/modules/platform'
import { getTomorrowUnnotifiedCount, listCashFundOverview } from '@/modules/short-term'

export type ExpiringVisa = {
  tenantId: string
  name: string
  facilityName: string
  visaExpiry: string
  daysLeft: number
}

function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((Date.parse(toIso + 'T00:00:00Z') - Date.parse(fromIso + 'T00:00:00Z')) / 86400000)
}

/** Ánh xạ tenantId -> facilityId cho khách đang ở (đứng tên hoặc ở cùng hợp đồng thuê hiệu lực). */
async function activeStayingFacilityByTenant(
  db: DB,
  activeLeaseRows: { leaseId: string; tenantId: string; facilityId: string }[],
): Promise<Map<string, string>> {
  const byTenant = new Map<string, string>()
  if (activeLeaseRows.length === 0) return byTenant
  const facilityByLease = new Map<string, string>()
  for (const row of activeLeaseRows) {
    facilityByLease.set(row.leaseId, row.facilityId)
    if (!byTenant.has(row.tenantId)) byTenant.set(row.tenantId, row.facilityId)
  }
  const occupants = await db
    .select({ leaseId: leaseOccupants.leaseId, tenantId: leaseOccupants.tenantId })
    .from(leaseOccupants)
    .where(
      inArray(
        leaseOccupants.leaseId,
        activeLeaseRows.map((x) => x.leaseId),
      ),
    )
  for (const occ of occupants) {
    const fid = facilityByLease.get(occ.leaseId)
    if (fid && !byTenant.has(occ.tenantId)) byTenant.set(occ.tenantId, fid)
  }
  return byTenant
}

/** Khách nước ngoài đang ở có visa hết hạn trong ngưỡng cảnh báo (kể cả đã hết hạn), sắp xếp tăng dần. */
export async function getExpiringVisas(
  db: DB,
  ctx: AccessContext,
  today?: string,
  now?: Date,
): Promise<ExpiringVisa[]> {
  if (!canView(ctx, 'customers')) return []
  const scope = facilityScope(ctx, 'customers')
  if (scope !== 'all' && scope.length === 0) return []
  const base = today ?? todayVN(now)
  const [{ visaWarningDays }, activeLeaseRows, facilityRows] = await Promise.all([
    getSettings(db),
    db
      .select({ leaseId: leases.id, tenantId: leases.tenantId, facilityId: rooms.facilityId })
      .from(leases)
      .innerJoin(rooms, eq(rooms.id, leases.roomId))
      .where(and(eq(leases.status, 'active'), scope === 'all' ? undefined : inArray(rooms.facilityId, scope))),
    db.select({ id: facilities.id, name: facilities.name }).from(facilities),
  ])
  const stayingMap = await activeStayingFacilityByTenant(db, activeLeaseRows)
  if (stayingMap.size === 0) return []
  const facilityNameById = new Map(facilityRows.map((f) => [f.id, f.name]))
  const rows = await db
    .select({ id: tenants.id, name: tenants.fullName, visaExpiry: tenants.visaExpiry })
    .from(tenants)
    .where(
      and(
        inArray(tenants.id, [...stayingMap.keys()]),
        eq(tenants.kind, 'foreign'),
        isNotNull(tenants.visaExpiry),
        lte(tenants.visaExpiry, addDays(base, visaWarningDays)),
      ),
    )
    .orderBy(asc(tenants.visaExpiry), asc(tenants.fullName))
  return rows.map((r) => ({
    tenantId: r.id,
    name: r.name ?? '',
    facilityName: facilityNameById.get(stayingMap.get(r.id) ?? '') ?? '',
    visaExpiry: r.visaExpiry!,
    daysLeft: daysBetween(base, r.visaExpiry!),
  }))
}

export type DashboardStats = { occupied: number; vacant: number; deposited: number; overdueDebt: number }

/** Dải số liệu + các thẻ nhắc việc theo quyền và cơ sở của người dùng. */
async function extraReminderCards(db: DB, ctx: AccessContext, today: string): Promise<Reminder[]> {
  return (await collectExtraReminders(db, ctx, today)).map((r) => ({
    ...r,
    kind: r.kind as Reminder['kind'],
    count: r.items.length,
  }))
}

export async function getDashboard(
  db: DB,
  ctx: AccessContext,
  today = todayVN(),
): Promise<{ stats: DashboardStats; reminders: Reminder[] }> {
  const scope = facilityScope(ctx)
  if (scope !== 'all' && scope.length === 0)
    // Chưa gắn cơ sở nào: vẫn có thẻ riêng của người dùng (vd. việc được giao), các provider tự kiểm quyền.
    return {
      stats: { occupied: 0, vacant: 0, deposited: 0, overdueDebt: 0 },
      reminders: await extraReminderCards(db, ctx, today),
    }
  const inScope = (col: Parameters<typeof inArray>[0]) => (scope === 'all' ? undefined : inArray(col, scope))
  const month = today.slice(0, 7),
    monthStart = `${month}-01`,
    monthEnd = addDays(
      `${new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 1)).toISOString().slice(0, 7)}-01`,
      -1,
    )
  const wantBilling = can(ctx, 'invoices'),
    wantTenants = can(ctx, 'customers')
  const [settings, facilityRows, activeLeases, roomRows] = await Promise.all([
    getSettings(db),
    db.select().from(facilities).where(inScope(facilities.id)),
    db
      .select({
        l: leases,
        roomCode: rooms.code,
        facilityId: rooms.facilityId,
        tenantName: sql<string>`coalesce(${tenants.fullName}, ${tenants.companyName}, '')`,
      })
      .from(leases)
      .innerJoin(rooms, eq(rooms.id, leases.roomId))
      .innerJoin(tenants, eq(tenants.id, leases.tenantId))
      .where(and(eq(leases.status, 'active'), inScope(rooms.facilityId))),
    db
      .select({ id: rooms.id })
      .from(rooms)
      .where(and(eq(rooms.isActive, true), inScope(rooms.facilityId))),
  ])
  // Các nhánh dưới không phụ thuộc nhau nên chạy song song; pool tự xếp hàng khi hết kết nối.
  const leaseIds = activeLeases.map((x) => x.l.id)

  async function loadTerminated() {
    if (!leaseIds.length) return new Set<string>()
    const rows = await db
      .select({ id: addenda.leaseId })
      .from(addenda)
      .where(and(eq(addenda.type, 'termination'), inArray(addenda.leaseId, leaseIds)))
    return new Set(rows.map((x) => x.id))
  }

  /** Chỉ hoá đơn quá hạn còn nợ: thẻ nhắc và số nợ không cần cả lịch sử hoá đơn. */
  async function loadOverdueInvoices(): Promise<Snapshot['invoices']> {
    if (!wantBilling) return []
    const total = sql<number>`coalesce((select sum(${invoiceLines.amount}) from ${invoiceLines} where ${invoiceLines.invoiceId} = ${invoices.id}), 0)::float8`
    const paid = sql<number>`coalesce((select sum(${payments.amount}) from ${payments} where ${payments.invoiceId} = ${invoices.id}), 0)::float8`
    return db
      .select({
        id: invoices.id,
        code: invoices.code,
        facilityId: invoices.facilityId,
        dueDate: invoices.dueDate,
        roomId: leases.roomId,
        tenantName: sql<string>`coalesce(${tenants.fullName}, ${tenants.companyName}, '')`,
        total,
        paid,
      })
      .from(invoices)
      .innerJoin(leases, eq(leases.id, invoices.leaseId))
      .innerJoin(tenants, eq(tenants.id, leases.tenantId))
      .where(
        and(
          eq(invoices.status, 'approved'),
          lt(invoices.dueDate, today),
          inScope(invoices.facilityId),
          sql`${total} > ${paid}`,
        ),
      )
  }

  async function loadVisas(): Promise<Snapshot['visas']> {
    if (!wantTenants) return []
    const stayingMap = await activeStayingFacilityByTenant(
      db,
      activeLeases.map((x) => ({ leaseId: x.l.id, tenantId: x.l.tenantId, facilityId: x.facilityId })),
    )
    if (!stayingMap.size) return []
    const rows = await db
      .select({ id: tenants.id, name: tenants.fullName, v: tenants.visaExpiry })
      .from(tenants)
      .where(
        and(
          inArray(tenants.id, [...stayingMap.keys()]),
          eq(tenants.kind, 'foreign'),
          isNotNull(tenants.visaExpiry),
          lte(tenants.visaExpiry, addDays(today, settings.visaWarningDays)),
        ),
      )
    return rows.map((r) => ({
      tenantId: r.id,
      name: r.name ?? '',
      facilityId: stayingMap.get(r.id) ?? '',
      visaExpiry: r.v!,
    }))
  }

  async function loadMetersMissing(): Promise<Snapshot['metersMissing']> {
    const roomIds = activeLeases.map((x) => x.l.roomId)
    if (!can(ctx, 'meters') || !roomIds.length) return []
    const ms = await db
      .select({ id: meters.id, roomId: meters.roomId })
      .from(meters)
      .where(and(inArray(meters.roomId, roomIds), eq(meters.utility, 'electric'), sql`${meters.removedOn} is null`))
    if (!ms.length) return []
    const reads = await db
      .select({ id: meterReadings.meterId })
      .from(meterReadings)
      .where(
        and(
          inArray(
            meterReadings.meterId,
            ms.map((m) => m.id),
          ),
          eq(meterReadings.period, month),
          eq(meterReadings.kind, 'monthly'),
        ),
      )
    const done = new Set(reads.map((r) => r.id))
    return ms
      .filter((m) => !done.has(m.id))
      .map((m) => {
        const a = activeLeases.find((x) => x.l.roomId === m.roomId)!
        return { roomId: m.roomId, roomCode: a.roomCode, facilityId: a.facilityId }
      })
  }

  async function loadLeasesWithInvoice() {
    if (!wantBilling || !leaseIds.length) return new Set<string>()
    const rows = await db
      .select({ id: invoices.leaseId })
      .from(invoices)
      .where(
        and(
          inArray(invoices.leaseId, leaseIds),
          lte(invoices.periodStart, monthEnd),
          gte(invoices.periodEnd, monthStart),
        ),
      )
    return new Set(rows.map((x) => x.id))
  }

  async function loadOpenIncidents(): Promise<Snapshot['incidents']> {
    if (!can(ctx, 'incidents')) return []
    return db
      .select({
        id: incidents.id,
        title: incidents.title,
        facilityId: incidents.facilityId,
        priority: incidents.priority,
        status: incidents.status,
        roomId: incidents.roomId,
      })
      .from(incidents)
      .where(
        and(
          ne(incidents.status, 'done'),
          inScope(incidents.facilityId),
          // Chỉ đếm sự cố người xem có tên: chỉ những cái đó mới mở được.
          incidentMemberCondition(ctx.userId),
        ),
      )
  }

  async function loadPendingDeposits(): Promise<Snapshot['pendingDeposits']> {
    if (!wantBilling) return []
    const rows = await db
      .select({ e: depositEntries, leaseCode: leases.code, leaseRoom: rooms.facilityId, roomId: leases.roomId })
      .from(depositEntries)
      .innerJoin(leases, eq(leases.id, depositEntries.leaseId))
      .innerJoin(rooms, eq(rooms.id, leases.roomId))
      .where(and(eq(depositEntries.status, 'pending'), eq(leases.status, 'active'), inScope(rooms.facilityId)))
    return rows.map((r) => ({
      entryId: r.e.id,
      leaseId: r.e.leaseId,
      label: `${r.leaseCode} · ${r.e.type === 'refund' ? 'hoàn cọc' : 'thu cọc'}`,
      facilityId: r.leaseRoom,
      roomId: r.roomId,
      amount: r.e.amount,
    }))
  }

  async function loadPhotos(): Promise<Snapshot['photos']> {
    if (!ctx.isAdmin) return []
    const rows = await db
      .select({ facilityId: files.facilityId, deleteAfter: files.deleteAfter, name: files.name })
      .from(files)
      .where(
        and(
          isNotNull(files.deleteAfter),
          isNull(files.deletionRequestedAt),
          gte(files.deleteAfter, today),
          lte(files.deleteAfter, addDays(today, 7)),
        ),
      )
    return rows.map((f) => ({ facilityId: f.facilityId ?? '', deleteAfter: f.deleteAfter!, name: f.name }))
  }

  const [
    terminated,
    invoiceRows,
    visas,
    metersMissing,
    leasesWithInvoice,
    openIncidents,
    pendingDeposits,
    photos,
    housekeepingTomorrowUnnotified,
    cash,
    maintenance,
    pendingDepositRooms,
    extra,
  ] = await Promise.all([
    loadTerminated(),
    loadOverdueInvoices(),
    loadVisas(),
    loadMetersMissing(),
    loadLeasesWithInvoice(),
    loadOpenIncidents(),
    loadPendingDeposits(),
    loadPhotos(),
    hourVN() >= settings.housekeepingReminderHour ? getTomorrowUnnotifiedCount(db, ctx, today) : 0,
    can(ctx, 'operating_cash') ? listCashFundOverview(db, ctx) : null,
    listDueMaintenance(db, ctx, { withinDays: 7, today }),
    db.select({ r: depositContracts.roomId }).from(depositContracts).where(eq(depositContracts.status, 'pending')),
    extraReminderCards(db, ctx, today),
  ])
  const overdueDebt = invoiceRows.reduce((n, i) => n + i.total - i.paid, 0)
  const facilitySnap = facilityRows.map((f) => ({
    id: f.id,
    name: f.name,
    expectedInvoiceDay: f.expectedInvoiceDay,
    leasesWithoutInvoice: wantBilling
      ? activeLeases.filter((x) => x.facilityId === f.id && x.l.startDate <= monthEnd && !leasesWithInvoice.has(x.l.id))
          .length
      : 0,
  }))

  const snapshot: Snapshot = {
    invoices: invoiceRows,
    visas,
    metersMissing,
    facilities: facilitySnap,
    incidents: openIncidents,
    pendingDeposits,
    photos,
    housekeepingTomorrowUnnotified,
    maintenance,
    cashAdvances: (cash?.advances ?? [])
      .filter((t) => t.reimbursedAt === null)
      .map((t) => ({
        id: t.id,
        label: `${t.advancedByName ?? 'Nhân viên'} ứng${t.categoryName ? ` · ${t.categoryName}` : ''}`,
        amount: t.amount,
        occurredOn: t.occurredOn,
        facilityId: t.facilityId,
      })),
    cashPending: (cash?.pendingBoxOrChange ?? []).map((t) => ({
      id: t.id,
      label: `${t.guestName ?? 'Thu tiền mặt'}${t.roomCode ? ` · phòng ${t.roomCode}` : ''}`,
      boxAmount: t.fundStatus === 'in_box' ? t.amount : 0,
      changeDue: t.changeReturnedAt === null ? t.changeDueAmount : 0,
      facilityId: t.facilityId,
      roomId: t.roomId,
    })),
    leases: can(ctx, 'contracts')
      ? activeLeases.map((x) => ({
          id: x.l.id,
          code: x.l.code,
          facilityId: x.facilityId,
          roomCode: x.roomCode,
          roomId: x.l.roomId,
          tenantName: x.tenantName,
          endDate: x.l.endDate,
          signStatus: x.l.signStatus,
          followedUp: terminated.has(x.l.id),
        }))
      : [],
  }
  const occupiedIds = new Set(activeLeases.map((x) => x.l.roomId))
  const depositRooms = new Set(pendingDepositRooms.map((x) => x.r))
  const deposited = roomRows.filter((r) => !occupiedIds.has(r.id) && depositRooms.has(r.id)).length
  return {
    stats: {
      occupied: roomRows.filter((r) => occupiedIds.has(r.id)).length,
      deposited,
      vacant: roomRows.length - roomRows.filter((r) => occupiedIds.has(r.id)).length - deposited,
      overdueDebt,
    },
    reminders: [...buildReminders(snapshot, ctx, today, settings), ...extra],
  }
}
