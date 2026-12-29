'use client'

import { RailTabs } from '@/components/rail-tabs'
import type { CheckinSettings, Holiday } from '@/modules/hr-attendance'
import { CheckinSettingsForm } from '@/modules/hr-attendance/ui'
import { ShiftTemplateSettings, type ShiftTemplateSetting } from '@/modules/hr-schedule/ui'
import { HrSettings } from './hr-settings'

export function HrSection({
  initialSub,
  shiftTemplates,
  checkinSettings,
  holidays,
  violationRules,
  canEdit,
}: {
  initialSub?: string
  shiftTemplates: ShiftTemplateSetting[]
  checkinSettings: CheckinSettings
  holidays: Holiday[]
  violationRules: Parameters<typeof HrSettings>[0]['rules']
  canEdit: boolean
}) {
  return (
    <div className="max-w-5xl">
      <RailTabs
        label="Nhân sự"
        initial={initialSub}
        items={[
          {
            value: 'shifts',
            label: 'Ca làm việc',
            meta: shiftTemplates.filter((s) => s.active).length,
            content: <ShiftTemplateSettings templates={shiftTemplates} canEdit={canEdit} />,
          },
          {
            value: 'checkin',
            label: 'Chấm công',
            meta: `${checkinSettings.locations.length} địa điểm`,
            off: checkinSettings.locations.length === 0,
            content: <CheckinSettingsForm settings={checkinSettings} canEdit={canEdit} />,
          },
          {
            value: 'holidays',
            label: 'Ngày lễ',
            meta: holidays.length,
            content: <HrSettings section="holidays" holidays={holidays} rules={violationRules} canEdit={canEdit} />,
          },
          {
            value: 'rules',
            label: 'Quy chuẩn vi phạm',
            meta: violationRules.filter((r) => r.active).length,
            content: <HrSettings section="rules" holidays={holidays} rules={violationRules} canEdit={canEdit} />,
          },
        ]}
      />
    </div>
  )
}
