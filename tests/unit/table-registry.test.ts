import { describe, expect, it } from 'vitest'
import { NAV_ITEMS } from '@/components/app-shell/nav'
import { TABLE_DEFS } from '@/core/table-registry'
import { PERMISSIONS } from '@/domain/access'
import { TABLES } from '@/modules/users/domain/advanced-permissions'

describe('TableRegistry', () => {
  it('mỗi mục menu đúng một khai báo, cùng thứ tự', () => {
    expect(TABLE_DEFS.map((d) => d.key)).toEqual(NAV_ITEMS.map((n) => n.id))
  })

  it('phạm vi dòng và quyền xoá khớp bảng quyền', () => {
    for (const table of TABLES) {
      const def = TABLE_DEFS.find((d) => d.key === table.key)!
      expect([def.rowModel, !!def.supportsDelete], table.key).toEqual([table.rows, !!table.remove])
    }
  })

  it('Lương chỉ còn điểm Tạo khoản Ứng lương; Mua hàng chỉ còn Tạo lô & Chi/Nhập kho', () => {
    const payroll = TABLE_DEFS.find((d) => d.key === 'hr_payroll')!
    expect(payroll.workflowPoints.map((p) => p.actionKey)).toEqual(['create_advance'])
    const purchasing = TABLE_DEFS.find((d) => d.key === 'purchasing')!
    expect(purchasing.workflowPoints.map((p) => p.actionKey)).toEqual(['create', 'spend'])
  })

  it('điểm gắn duyệt không trùng, quyền người làm bước sau có thật', () => {
    for (const def of TABLE_DEFS) {
      const actions = def.workflowPoints.map((p) => p.actionKey)
      expect(new Set(actions).size, def.key).toBe(actions.length)
      for (const point of def.workflowPoints) if (point.nextActor) expect(PERMISSIONS).toContain(point.nextActor)
    }
  })
})
