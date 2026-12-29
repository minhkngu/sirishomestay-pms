// Cổng phía server của module users: chỉ những gì nơi ngoài module đang dùng.
export { listUsers, userNamesByIds } from './server/users/queries'
export { listRoles, createRole, updateRole, deleteRole, type RoleRow } from './server/roles/service'
export { listRoleTableRules, listUserTableRules, type SavedRules } from './server/table-permissions/service'
export { TABLES } from './domain/advanced-permissions'
