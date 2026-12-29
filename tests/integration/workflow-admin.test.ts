import { beforeEach, describe, expect, it } from 'vitest'
import { auditLogs, userProfiles, workflowRules } from '@/db'
import type { DB } from '@/db/client'
import type { AccessContext } from '@/domain/access'
import { NotFoundError, ValidationError } from '@/domain/errors'
import { workflowTemplateOf } from '@/lib/telegram/workflow-templates'
import { deleteWorkflowRule, getWorkflowAdmin, saveWorkflowRule } from '@/modules/platform'
import { emptyWorkflowRule } from '@/modules/platform/domain/workflow-admin'
import { createTestDb } from '../helpers/db'

const ctx = (userId: string, isAdmin: boolean): AccessContext => ({
  userId,
  email: 'a@x.com',
  fullName: 'A',
  permissions: new Set(),
  facilityIds: new Set(),
  isAdmin,
})

describe('cài quy trình duyệt', () => {
  let db: DB
  let admin: AccessContext
  const step = { ...emptyWorkflowRule('purchasing', 'spend', 1), stepName: 'Quản lý', minAmount: 500_000 }

  beforeEach(async () => {
    db = await createTestDb()
    await db.delete(workflowRules)
    const id = crypto.randomUUID()
    await db.insert(userProfiles).values({ id, email: 'a@x.com', fullName: 'A', isAdmin: true })
    admin = ctx(id, true)
  })

  it('thêm, sửa, xoá một bước; ghi nhật ký; kiểu duyệt lấy từ khai báo của nút', async () => {
    const id = await saveWorkflowRule(db, admin, step)
    await saveWorkflowRule(db, admin, { ...step, id, stepName: 'Giám đốc' })
    expect((await getWorkflowAdmin(db, admin)).rules).toMatchObject([{ id, stepName: 'Giám đốc', minAmount: 500_000 }])
    await deleteWorkflowRule(db, admin, id)
    expect((await getWorkflowAdmin(db, admin)).rules).toEqual([])
    expect(await db.select().from(auditLogs)).toHaveLength(3)
  })

  it('trùng thứ tự bước, nút lạ, thiếu tên bị từ chối', async () => {
    await saveWorkflowRule(db, admin, step)
    await expect(saveWorkflowRule(db, admin, step)).rejects.toThrow(/đã có bước 1/)
    await expect(saveWorkflowRule(db, admin, { ...step, actionKey: 'khong_co' })).rejects.toThrow(ValidationError)
    await expect(saveWorkflowRule(db, admin, { ...step, stepOrder: 2, stepName: ' ' })).rejects.toThrow(ValidationError)
  })

  it('mẫu tin có thẻ hỏng hoặc quá dài bị từ chối', async () => {
    for (const telegramTemplate of ['<b>thiếu đóng', '<script>x</script>', 'x'.repeat(2001)])
      await expect(saveWorkflowRule(db, admin, { ...step, telegramTemplate })).rejects.toThrow(ValidationError)
  })

  it('mẫu trùng mẫu mặc định lưu thành rỗng, mẫu riêng giữ nguyên', async () => {
    const { defaultTemplate } = workflowTemplateOf('purchasing', 'spend')
    const id = await saveWorkflowRule(db, admin, { ...step, telegramTemplate: ` ${defaultTemplate}\n` })
    expect((await getWorkflowAdmin(db, admin)).rules[0].telegramTemplate).toBe('')
    await saveWorkflowRule(db, admin, { ...step, id, telegramTemplate: '<b>{{ma}}</b> chờ mua' })
    expect((await getWorkflowAdmin(db, admin)).rules[0].telegramTemplate).toBe('<b>{{ma}}</b> chờ mua')
  })

  it('người không phải quản trị viên không đọc, ghi được', async () => {
    const other = ctx(admin.userId, false)
    await expect(getWorkflowAdmin(db, other)).rejects.toThrow(NotFoundError)
    await expect(saveWorkflowRule(db, other, step)).rejects.toThrow(NotFoundError)
    await expect(deleteWorkflowRule(db, other, crypto.randomUUID())).rejects.toThrow(NotFoundError)
  })
})
