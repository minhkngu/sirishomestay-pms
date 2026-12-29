'use client'

import { usePathname, useSearchParams } from 'next/navigation'
import { LinkTabs } from '@/components/link-tabs'
import { SectionHead } from '@/components/section-head'
import { SPACES } from './nav-routes'

/** Thanh tab của không gian Nhân sự, Của tôi; với Quản trị là cả đầu trang. Đổi tab giữ tháng đang xem. */
export function SpaceTabs({ allowed }: { allowed: string[] }) {
  const pathname = usePathname()
  const params = useSearchParams()
  const month = params.get('month')
  const pathOf = (href: string) => href.split('?')[0]
  const isCurrent = (href: string) =>
    pathOf(href) === pathname && new URLSearchParams(href.split('?')[1]).get('tab') === params.get('tab')
  const space = SPACES.find((s) => s.tabs.some((tab) => pathOf(tab.href) === pathname))
  const tabs = space?.tabs.filter((tab) => allowed.includes(tab.href)) ?? []
  if (!space || (!space.grouped && tabs.length < 2)) return null
  const query = month && /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? `?month=${month}` : ''
  const links = tabs.map((tab) => ({
    href: tab.href.includes('?') ? tab.href : `${tab.href}${query}`,
    label: tab.label,
    current: isCurrent(tab.href),
  }))
  if (space.grouped) {
    const description = space.tabs.find((tab) => isCurrent(tab.href))?.hint
    return <SectionHead title={space.label} description={description} tabs={links} className="mb-5" />
  }
  return <LinkTabs label={space.label} className="mb-4" tabs={links} />
}
