/**
 * Ghi quy tắc bảng quyền (Tài chính và Duyệt) cho các vai trò chưa có, suy từ quyền đang giữ.
 * Không đổi quyền hiệu lực của ai. Mặc định chỉ in ra; thêm `--apply` để ghi.
 */
import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { roleFieldPermissions, roles, roleTablePermissions } from '../src/db'
import type { Permission } from '../src/domain/access'
import { ENFORCED_RULES } from '../src/domain/table-rules'
import { deriveRule, TABLES } from '../src/modules/users/domain/advanced-permissions'

try {
  process.loadEnvFile('.env.local')
} catch {
  /* không có .env.local: dùng biến môi trường hiện có */
}

async function main() {
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('Thiếu DATABASE_URL')
  const apply = process.argv.includes('--apply')
  const client = postgres(url, { prepare: false, max: 1 })
  const db = drizzle(client)
  await db.transaction(async (tx) => {
    const existing = await tx.select().from(roleTablePermissions)
    for (const role of await tx.select().from(roles)) {
      if (role.isSystem) continue
      for (const table of TABLES.filter((t) => ENFORCED_RULES[t.key])) {
        if (existing.some((r) => r.roleId === role.id && r.tableKey === table.key)) continue
        const { fields, ...rule } = deriveRule(table, {
          isAdmin: false,
          permissions: role.permissions as Permission[],
          facilityIds: [],
          allFacilities: false,
          facilityCount: 0,
          hasEmployee: true,
        })
        console.log(`${apply ? 'Ghi' : 'Sẽ ghi'}: ${role.name} / ${table.key} = ${rule.tableAccess}`)
        if (!apply) continue
        await tx.insert(roleTablePermissions).values({ roleId: role.id, tableKey: table.key, ...rule })
        await tx.insert(roleFieldPermissions).values(
          Object.entries(fields).map(([fieldKey, fieldAccess]) => ({
            roleId: role.id,
            tableKey: table.key,
            fieldKey,
            fieldAccess,
          })),
        )
      }
    }
  })
  await client.end()
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
