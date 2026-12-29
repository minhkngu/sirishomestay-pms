import { eq } from 'drizzle-orm'
import { roles, userFacilities, userProfiles, userRoles } from '@/db'
import type { Permission } from '@/domain/access'
import { createRoleWith } from './grant'
import type { SeedModule } from './types'

const USERS: { email: string; name: string; facilities: string[] | 'none'; perms: Permission[]; isAdmin?: boolean }[] =
  [
    {
      email: 'admin@siris.demo',
      name: 'Admin',
      facilities: 'none',
      isAdmin: true,
      perms: ['users', 'templates', 'import', 'settings', 'audit'],
    },
    {
      email: 'lan@siris.demo',
      name: 'Lan — Quản lý Thảo Điền',
      facilities: ['TD'],
      perms: ['customers', 'contracts', 'invoices', 'cashbook'],
    },
    { email: 'minh@siris.demo', name: 'Minh — Kế toán', facilities: ['TD', 'BT'], perms: ['invoices', 'cashbook'] },
    {
      email: 'hung@siris.demo',
      name: 'Hùng — Kỹ thuật Bình Thạnh',
      facilities: ['BT'],
      perms: ['meters', 'assets', 'assets.catalog', 'purchasing', 'incidents'],
    },
    {
      email: 'vy@siris.demo',
      name: 'Vy — Lễ tân Thảo Điền',
      facilities: ['TD'],
      perms: ['customers', 'contracts', 'meters'],
    },
  ]

const SAMPLE_ROLES: [string, Permission[]][] = [
  ['Kế toán', ['invoices', 'cashbook', 'meters']],
  ['Lễ tân ngắn hạn', ['customers', 'housekeeping', 'operating_cash']],
]

export const userSeed: SeedModule = {
  name: 'users',
  async isSeeded({ db }) {
    return (
      (await db.select({ id: userProfiles.id }).from(userProfiles).where(eq(userProfiles.isDemo, true)).limit(1))
        .length > 0
    )
  },
  async run({ db, auth, password, state }) {
    // Vai trò mẫu; chạy lại không tạo trùng
    const have = new Set((await db.select({ name: roles.name }).from(roles)).map((r) => r.name))
    for (const [name, permissions] of SAMPLE_ROLES) if (!have.has(name)) await createRoleWith(db, name, permissions)
    for (const u of USERS) {
      const id = await auth.createUser(u.email, password)
      state.userIds[u.email] = id
      await db
        .insert(userProfiles)
        .values({ id, email: u.email, fullName: u.name, isDemo: true, isAdmin: u.isAdmin ?? false })
      if (!u.isAdmin) {
        const roleId = await createRoleWith(db, `Riêng: ${u.name}`, u.perms)
        await db.insert(userRoles).values({ userId: id, roleId })
      }
      if (u.facilities !== 'none') {
        await db
          .insert(userFacilities)
          .values(u.facilities.map((code) => ({ userId: id, facilityId: state.facilityIds[code] })))
      }
    }
  },
}
