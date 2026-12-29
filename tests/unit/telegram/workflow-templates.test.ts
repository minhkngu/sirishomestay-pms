import { describe, expect, it } from 'vitest'
import {
  previewWorkflowTemplate,
  renderWorkflowTemplate,
  stripTelegramPreviewHtml,
  workflowTemplateOf,
} from '@/lib/telegram/workflow-templates'

const keys = (tableKey: string, actionKey: string) =>
  workflowTemplateOf(tableKey, actionKey).variables.map((v) => v.key)

describe('mẫu tin chờ duyệt của từng nút', () => {
  it('bốn nút giàu dữ liệu có biến và mẫu mặc định riêng, nút khác dùng mẫu chung', () => {
    expect(keys('hr_timesheet', 'correction')).toContain('ngay_gio_sai')
    expect(keys('hr_payroll', 'create_advance')).toContain('hinh_thuc')
    expect(keys('purchasing', 'spend')).toContain('mon_hang')
    expect(keys('payment_requests', 'pay')).toContain('cac_khoan')
    expect(workflowTemplateOf('hr_payroll', 'create_advance').defaultTemplate).toContain('YÊU CẦU ỨNG LƯƠNG')

    const chung = workflowTemplateOf('contracts', 'terminate')
    expect(workflowTemplateOf('operating_cash', 'spend_cash')).toEqual(chung)
    expect(chung.variables.map((v) => v.key)).toEqual(['loai', 'buoc', 'tieu_de', 'so_tien', 'co_so', 'nguoi_gui'])
  })

  it('giữ thẻ của mẫu, thoát ký tự trong giá trị, bỏ dòng chỉ có biến rỗng', () => {
    const text = renderWorkflowTemplate('<b>Chờ duyệt</b>\n{{tieu_de}}\n💰 {{so_tien}}\n📝 {{ghi_chu}}\nXem ngay', {
      tieu_de: 'Mua <A & B>',
      so_tien: '',
      ghi_chu: null,
    })
    expect(text).toBe('<b>Chờ duyệt</b>\nMua &lt;A &amp; B&gt;\nXem ngay')
  })

  it('dòng còn một biến có giá trị thì giữ', () => {
    expect(renderWorkflowTemplate('🏠 {{co_so}} · 💰 {{so_tien}}', { co_so: '', so_tien: '5 ₫' })).toBe('🏠  · 💰 5 ₫')
  })

  it('xem trước điền đủ dữ liệu mẫu, kể cả biến chung trong mẫu riêng', () => {
    const preview = previewWorkflowTemplate('hr_timesheet', 'correction')
    expect(preview).toContain('Nguyễn Thị Lan')
    expect(preview).not.toContain('{{')
    expect(previewWorkflowTemplate('payment_requests', 'pay', '{{tieu_de}} · {{so_tien}}')).not.toMatch(/^ ·/)
  })

  it('xem trước dạng chữ thường: bỏ thẻ và giải mã ký tự', () => {
    expect(stripTelegramPreviewHtml('<b>A &amp; &lt;B&gt;</b> <i>c</i> <u>d</u>')).toBe('A & <B> c d')
  })
})
