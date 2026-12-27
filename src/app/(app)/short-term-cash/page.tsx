import { notFound } from 'next/navigation'
import { db } from '@/db/client'
import { can, canDelete, assertCanView, canView, seesAllFacilities } from '@/domain/access'
import { todayVN } from '@/domain/dates'
import { listFacilities, listRooms } from '@/modules/facilities'
import { getAccessContext } from '@/modules/platform'
import {
  listActiveStaysForHousekeeping,
  listCashCategories,
  listCashFundOverview,
  listCashFundStaff,
  listCashLinkHistory,
  listGuestCredits,
} from '@/modules/short-term'
import { listIncidents } from '@/modules/leasing'
import { IncidentPeek } from '@/modules/leasing/ui'
import { deletePurchaseSpendAction, spendOnPurchaseAction } from '@/modules/purchasing/actions'
import { PurchaseSpendPopup } from './purchase-spend-popup'
import { listPurchases } from '@/modules/purchasing'
import { CashFundPage } from '@/modules/short-term/ui'
import { loadCashIncidentsAction } from './actions'
import { PurchasePopup } from './purchase-popup'

export default async function ShortTermCashPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; focus?: string }>
}) {
  const ctx = await getAccessContext()
  try {
    assertCanView(ctx, 'short_term_cash')
  } catch {
    notFound()
  }

  const sp = await searchParams
  const month = sp.month === 'all' ? 'all' : /^\d{4}-\d{2}$/.test(sp.month ?? '') ? sp.month! : todayVN().slice(0, 7)

  const [overview, credits, categories, facs, rooms, stays, staff, purchaseRows] = await Promise.all([
    listCashFundOverview(db, ctx, { month }),
    listGuestCredits(db, ctx),
    listCashCategories(db, ctx, { includeInactive: true }),
    listFacilities(db, ctx),
    listRooms(db, ctx, {}),
    listActiveStaysForHousekeeping(db, ctx),
    listCashFundStaff(db, ctx),
    canView(ctx, 'purchasing')
      ? // Phần khoản chi mua hàng lỗi thì chỉ mất liên kết mua hàng, quỹ tiền mặt vẫn dùng được.
        listPurchases(db, ctx, {}).catch((e) => {
          console.error('[short-term-cash] không tải được danh sách mua hàng', e)
          return []
        })
      : Promise.resolve([]),
  ])

  // Danh sách sự cố để chọn chỉ tải khi mở hộp ghi chi; bảng chỉ cần tên của sự cố đã gắn.
  const linkedIds = [...new Set(overview.transactions.flatMap((t) => (t.incidentId ? [t.incidentId] : [])))]
  const incidentTitles: Record<string, string> =
    canView(ctx, 'incidents') && linkedIds.length
      ? Object.fromEntries((await listIncidents(db, ctx, { ids: linkedIds })).map((i) => [i.id, i.title]))
      : {}
  const purchaseOptions = purchaseRows.map((p) => ({
    purchaseId: p.id,
    label: `${p.code} · ${p.name}`,
    facilityId: p.facilityId,
    roomId: null,
    remaining: p.summary.remaining,
  }))
  const linkHistory = await listCashLinkHistory(db, ctx, {
    incidentIds: [],
    assetIds: purchaseOptions.map((p) => p.purchaseId),
  })

  return (
    <CashFundPage
      focusId={sp.focus}
      month={month}
      overview={overview}
      credits={credits}
      categories={categories}
      facilities={facs.map((f) => ({ id: f.id, code: f.code, name: f.name, commonLocations: f.commonLocations }))}
      rooms={rooms.map((r) => ({ id: r.id, code: r.code, facilityId: r.facilityId }))}
      stays={stays}
      canPickCustomer={canView(ctx, 'tenants')}
      staff={staff}
      currentUserId={ctx.userId}
      deleteFacilityIds={facs.filter((f) => canDelete(ctx, 'short_term_cash', f.id)).map((f) => f.id)}
      canDeleteGlobal={seesAllFacilities(ctx) && canDelete(ctx, 'short_term_cash')}
      editFacilityIds={facs.filter((f) => can(ctx, 'short_term_cash', f.id)).map((f) => f.id)}
      canEditGlobal={seesAllFacilities(ctx) && can(ctx, 'short_term_cash')}
      canViewPurchases={canView(ctx, 'purchasing')}
      canEditPurchases={can(ctx, 'purchasing')}
      canDeletePurchases={canDelete(ctx, 'purchasing')}
      incidentTitles={incidentTitles}
      loadIncidents={canView(ctx, 'incidents') ? loadCashIncidentsAction : undefined}
      purchases={purchaseOptions}
      linkHistory={linkHistory}
      onSpendPurchase={spendOnPurchaseAction}
      PurchaseLink={PurchasePopup}
      PurchaseSpendEditor={PurchaseSpendPopup}
      onDeletePurchaseSpend={deletePurchaseSpendAction}
      IncidentLink={IncidentPeek}
    />
  )
}
