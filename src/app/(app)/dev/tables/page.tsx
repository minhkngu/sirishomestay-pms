import { notFound } from 'next/navigation'
import { db } from '@/db/client'
import { devTableNames, devTableSchema, getAccessContext, readDevTable } from '@/modules/platform'
import { DevTables } from '@/modules/platform/ui'
import { DEV_VALUE_LABELS } from './value-labels'

export default async function DevTablesPage({
  searchParams,
}: {
  searchParams: Promise<{
    mode?: string
    tab?: string
    table?: string
    q?: string
    col?: string
    val?: string
    page?: string
    hide?: string
  }>
}) {
  const ctx = await getAccessContext()
  if (!ctx.isAdmin) notFound()
  const sp = await searchParams
  const names = devTableNames(ctx)
  const query = {
    mode: sp.mode === 'db' ? ('db' as const) : sp.mode === 'cluster' ? ('cluster' as const) : ('menu' as const),
    tab: sp.tab === 'relations' ? ('relations' as const) : ('data' as const),
    table: sp.table && names.includes(sp.table) ? sp.table : 'payment_requests',
    q: sp.q ?? '',
    col: sp.col ?? '',
    val: sp.val ?? '',
    hide: sp.hide ?? '',
  }
  const data = await readDevTable(db, ctx, { ...query, page: sp.page })
  return (
    <div className="space-y-3">
      <DevTables
        query={query}
        names={names}
        data={data}
        incoming={devTableSchema(ctx, query.table).incoming}
        valueLabels={DEV_VALUE_LABELS}
      />
    </div>
  )
}
