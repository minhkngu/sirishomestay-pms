'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { EmptyState } from '@/components/list/empty-state'
import { Pager } from '@/components/list/pager'
import { ParamChips } from '@/components/list/param-chips'
import { toolbarSearch } from '@/components/list/toolbar-style'
import { setListParams, useListParam, usePager } from '@/components/list/use-list-params'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { removeDiacritics } from '@/domain/text'
import {
  NOTIFICATION_FILTERS,
  NOTIFICATION_KINDS,
  NOTIFICATION_KIND_LABELS,
  NOTIFICATION_PAGE_LIMIT,
  type NotificationItem,
} from '../domain/notifications'
import { useNotifications } from './notification-provider'
import { NotificationRow } from './notification-row'

const searchable = (text: string) => removeDiacritics(text).toLowerCase()

/** Trang lịch sử: lọc theo trạng thái, nhóm và chữ ngay trên danh sách đã tải. */
export function NotificationHistory({ items }: { items: NotificationItem[] }) {
  const { count, version, markRead, markAllRead } = useNotifications()
  const router = useRouter()
  const [readIds, setReadIds] = useState<ReadonlySet<string>>(new Set())

  // Có tin mới thì nạp lại danh sách của server.
  const seen = useRef(version)
  useEffect(() => {
    if (seen.current === version) return
    seen.current = version
    router.refresh()
  }, [version, router])

  const state = useListParam('loc') ?? 'all'
  const kind = useListParam('nhom') ?? 'all'
  const query = useListParam('q') ?? ''
  const needle = searchable(query.trim())
  const rows = items
    .map((item) => (readIds.has(item.id) ? { ...item, read: true } : item))
    .filter(
      (item) =>
        (state !== 'unread' || !item.read) &&
        (state !== 'mine' || item.mine) &&
        (kind === 'all' || item.kind === kind) &&
        (!needle || searchable(`${item.title} ${item.body}`).includes(needle)),
    )
  const { pageRows, pager } = usePager(rows, 'notifications', `${state}:${kind}:${needle}`)

  const open = (item: NotificationItem) => {
    if (!item.read) {
      markRead(item.id)
      setReadIds((ids) => new Set(ids).add(item.id))
    }
    if (item.href) router.push(item.href)
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Thông báo"
        description={
          items.length >= NOTIFICATION_PAGE_LIMIT
            ? `Hiện ${NOTIFICATION_PAGE_LIMIT} tin gần nhất.`
            : 'Tin trong 90 ngày gần nhất, theo quyền và cơ sở của bạn.'
        }
        actions={
          <Button
            variant="outline"
            disabled={count === 0}
            onClick={() => {
              markAllRead()
              setReadIds(new Set(items.map((i) => i.id)))
            }}
          >
            Đọc tất cả
          </Button>
        }
      />
      <div className="flex flex-wrap items-center gap-2">
        <ParamChips param="loc" defaultValue="all" items={[...NOTIFICATION_FILTERS]} />
        <Input
          type="search"
          aria-label="Tìm thông báo"
          placeholder="Tìm theo tiêu đề, nội dung"
          defaultValue={query}
          onChange={(e) => setListParams({ q: e.target.value })}
          className={`${toolbarSearch} w-full md:ml-auto md:w-64`}
        />
      </div>
      <ParamChips
        param="nhom"
        defaultValue="all"
        items={[
          { value: 'all', label: 'Mọi nhóm' },
          ...NOTIFICATION_KINDS.map((k) => ({ value: k, label: NOTIFICATION_KIND_LABELS[k] })),
        ]}
      />
      {rows.length === 0 ? (
        <EmptyState title={items.length ? 'Không có tin khớp bộ lọc.' : 'Chưa có thông báo nào.'} />
      ) : (
        <div className="divide-y divide-border/60 overflow-hidden rounded-2xl border border-border/80 bg-card">
          {pageRows.map((item) => (
            <NotificationRow key={item.id} item={item} onOpen={open} />
          ))}
        </div>
      )}
      <Pager {...pager} />
    </div>
  )
}
