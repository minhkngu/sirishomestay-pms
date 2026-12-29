'use client'

import { RailTabs } from '@/components/rail-tabs'
import { CategorySettings, type AssetCategoryRow } from '@/modules/assets/ui'
import { AmenitySettings, FeeSettings, type AmenityRow } from '@/modules/facilities/ui'
import { MeterTypeSettings, type MeterTypeRow } from '@/modules/meters/ui'
import type { CashCategoryRow } from '@/modules/short-term'
import { CashCategorySettings } from '@/modules/short-term/ui'

type FeeProps = Parameters<typeof FeeSettings>[0]

/** Năm danh mục vận hành; mục lục ghi số đang dùng của từng loại. */
export function CatalogSection({
  fees,
  meterTypes,
  amenities,
  assetCategories,
  cashCategories,
}: {
  fees: FeeProps
  meterTypes: MeterTypeRow[]
  amenities: AmenityRow[]
  assetCategories: AssetCategoryRow[]
  /** `null` khi không phải quản trị viên. */
  cashCategories: CashCategoryRow[] | null
}) {
  return (
    <RailTabs
      label="Danh mục"
      items={[
        {
          value: 'fees',
          label: 'Phí dịch vụ',
          meta: fees.feeTypes.filter((f) => f.isActive).length,
          content: <FeeSettings {...fees} />,
        },
        {
          value: 'meter-types',
          label: 'Loại đồng hồ',
          meta: meterTypes.length,
          content: <MeterTypeSettings types={meterTypes} />,
        },
        {
          value: 'amenities',
          label: 'Tiện ích phòng',
          meta: amenities.filter((a) => a.isActive).length,
          content: <AmenitySettings amenities={amenities} />,
        },
        {
          value: 'asset-categories',
          label: 'Loại tài sản',
          meta: assetCategories.filter((a) => a.isActive).length,
          content: <CategorySettings categories={assetCategories} />,
        },
        ...(cashCategories
          ? [
              {
                value: 'short-term-cash',
                label: 'Nhóm thu chi quỹ',
                meta: cashCategories.filter((a) => a.isActive).length,
                content: <CashCategorySettings categories={cashCategories} />,
              },
            ]
          : []),
      ]}
    />
  )
}
