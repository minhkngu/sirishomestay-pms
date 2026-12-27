import { notFound } from 'next/navigation'
import { db } from '@/db/client'
import { devTableNames, devTableSchema, getAccessContext, readDevTable } from '@/modules/platform'
import { DevTables } from '@/modules/platform/ui'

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
  }>
}) {
  const ctx = await getAccessContext()
  if (!ctx.isAdmin) notFound()
  const sp = await searchParams
  const names = devTableNames(ctx)
  const query = {
    mode: sp.mode === 'db' ? ('db' as const) : ('menu' as const),
    tab: sp.tab === 'relations' ? ('relations' as const) : ('data' as const),
    table: sp.table && names.includes(sp.table) ? sp.table : 'payment_requests',
    q: sp.q ?? '',
    col: sp.col ?? '',
    val: sp.val ?? '',
  }
  const data = await readDevTable(db, ctx, { ...query, page: sp.page })
  return (
    <div className="space-y-3">
      <h1 className="text-xl font-semibold">Bảng dữ liệu (dev)</h1>
      <p className="text-[13px] text-muted-foreground">
        Chỉ quản trị viên. Sửa ở đây ghi thẳng vào database, bỏ qua quy tắc nghiệp vụ của từng màn.
      </p>
      <DevTables query={query} names={names} data={data} incoming={devTableSchema(ctx, query.table).incoming} />
    </div>
  )
}
