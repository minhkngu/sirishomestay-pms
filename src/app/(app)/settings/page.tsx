import { redirect } from 'next/navigation'
import { db } from '@/db/client'
import { can, canView, type AccessContext } from '@/domain/access'
import { getCheckinSettings, listHolidays } from '@/modules/hr-attendance'
import { listViolationRules } from '@/modules/hr-payroll'
import { listShiftTemplatesForSettings } from '@/modules/hr-schedule'
import { RequirePermission, getAccessContext, getSettings } from '@/modules/platform'
import {
  listFacilities,
  listAmenities,
  listFeeDefaults,
  listFeeTypes,
  listFeeUnits,
  listFeeTypePrices,
} from '@/modules/facilities'
import { listAssetCategories } from '@/modules/assets'
import { listMeterTypes } from '@/modules/meters'
import { listCashCategories } from '@/modules/short-term'
import { CatalogSection } from './catalog-section'
import { GeneralBankSection } from './general-bank-section'
import { HrSection } from './hr-section'

/** Đường cũ của từng mục cài đặt trước khi gom tab. */
const MOVED: Record<string, string> = {
  bank: '/settings#bank',
  index: '/settings',
  general: '/settings',
  fees: '/settings?tab=catalog#fees',
  'meter-types': '/settings?tab=catalog#meter-types',
  amenities: '/settings?tab=catalog#amenities',
  'asset-categories': '/settings?tab=catalog#asset-categories',
  'short-term-cash': '/settings?tab=catalog#short-term-cash',
}

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; sub?: string }>
}) {
  const [{ tab, sub }, ctx] = await Promise.all([searchParams, getAccessContext()])
  if (tab === 'approval') redirect('/workflows/telegram?sub=approval')
  if (tab === 'telegram') redirect(`/workflows/telegram${sub ? `?sub=${encodeURIComponent(sub)}` : ''}`)
  if (tab && MOVED[tab]) redirect(MOVED[tab])
  if (!canView(ctx, 'settings') && canView(ctx, 'templates')) redirect('/templates')
  return (
    <RequirePermission perm="settings">
      {tab === 'catalog' ? <Catalog ctx={ctx} /> : tab === 'hr' ? <Hr ctx={ctx} sub={sub} /> : <General />}
    </RequirePermission>
  )
}

/* Mỗi tab chỉ đọc đúng dữ liệu của nó. */

async function General() {
  return <GeneralBankSection settings={await getSettings(db)} />
}

async function Catalog({ ctx }: { ctx: AccessContext }) {
  const [facilities, units, feeTypes, prices, defaults, amenities, meterTypes, assetCategories, cashCategories] =
    await Promise.all([
      listFacilities(db, ctx),
      listFeeUnits(db),
      listFeeTypes(db, ctx, { includeArchived: true }),
      listFeeTypePrices(db, ctx),
      listFeeDefaults(db, ctx),
      listAmenities(db, ctx, { includeArchived: true }),
      listMeterTypes(db),
      listAssetCategories(db, ctx, { includeInactive: true }),
      ctx.isAdmin ? listCashCategories(db, ctx, { includeInactive: true }) : null,
    ])
  return (
    <CatalogSection
      fees={{
        defaults,
        units,
        feeTypes,
        prices,
        facilities: facilities.map((f) => ({ id: f.id, name: f.name })),
      }}
      meterTypes={meterTypes.map((t) => ({ id: t.id, name: t.name, unit: t.unit, isSystem: t.isSystem }))}
      amenities={amenities.map((a) => ({ id: a.id, name: a.name, isActive: a.isActive }))}
      assetCategories={assetCategories.map((c) => ({
        id: c.id,
        name: c.name,
        group: c.group,
        codePrefix: c.codePrefix,
        sortOrder: c.sortOrder,
        isActive: c.isActive,
      }))}
      cashCategories={cashCategories}
    />
  )
}

async function Hr({ ctx, sub }: { ctx: AccessContext; sub?: string }) {
  const [shiftTemplates, checkinSettings, holidays, violationRules] = await Promise.all([
    listShiftTemplatesForSettings(db, ctx),
    getCheckinSettings(db),
    listHolidays(db, ctx),
    listViolationRules(db, ctx),
  ])
  return (
    <HrSection
      initialSub={sub}
      shiftTemplates={shiftTemplates.map(({ id, name, startTime, endTime, active }) => ({
        id,
        name,
        startTime,
        endTime,
        active,
      }))}
      checkinSettings={checkinSettings}
      holidays={holidays}
      violationRules={violationRules}
      canEdit={can(ctx, 'settings')}
    />
  )
}
