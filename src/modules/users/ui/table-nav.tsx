'use client'

import { useState } from 'react'
import { NAV_ITEMS, NAV_SECTION_LABELS, NAV_SECTION_ORDER } from '@/components/app-shell/nav'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { removeDiacritics } from '@/domain/text'
import { cn } from '@/lib/utils'
import {
  TABLE_LEVEL_LABELS,
  TABLES,
  type FieldLevel,
  type TableLevel,
  type TableSpec,
} from '../domain/advanced-permissions'

const CHIP = 'rounded-md border px-1.5 py-px font-medium'

/** Mức quyền: xem là chip xám, được sửa mang màu thương hiệu, quản trị là mực đậm, không có thì chỉ chữ mờ. */
const TONE: Record<TableLevel | FieldLevel, string> = {
  none: 'text-muted-foreground',
  hidden: 'text-muted-foreground',
  view: cn(CHIP, 'border-border/80 bg-muted/60 text-foreground/80'),
  edit: cn(CHIP, 'border-primary/25 bg-accent text-accent-foreground'),
  manage: cn(CHIP, 'border-foreground/15 bg-foreground text-background'),
}

export function LevelMark({ level, label }: { level: TableLevel | FieldLevel; label: string }) {
  return <span className={cn('shrink-0 text-xs whitespace-nowrap', TONE[level])}>{label}</span>
}

/** Chấm nhận diện bảng đang chỉnh riêng cho một người. */
export function OwnDot() {
  return (
    <span title="Chỉnh riêng" className="inline-block size-1.5 shrink-0 rounded-full bg-primary">
      <span className="sr-only">Chỉnh riêng</span>
    </span>
  )
}

/** Thanh chọn một chạm, nền trung tính: mục đang chọn là ô trắng nổi trên rãnh xám. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  size = 'md',
  disabled,
  className,
}: {
  label: string
  value: T
  options: [T, string][]
  onChange: (value: T) => void
  size?: 'sm' | 'md'
  disabled?: boolean
  className?: string
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn('inline-flex shrink-0 rounded-lg border border-border/60 bg-muted/80 p-0.5', className)}
    >
      {options.map(([v, text]) => (
        <button
          key={v}
          type="button"
          aria-pressed={v === value}
          disabled={disabled}
          onClick={() => onChange(v)}
          className={cn(
            'rounded-md text-[13px] font-medium whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-60 max-md:h-11',
            size === 'sm' ? 'h-7 px-2.5' : 'h-[1.875rem] px-3',
            v === value
              ? 'bg-card font-semibold text-foreground shadow-xs'
              : 'text-foreground/70 hover:text-foreground',
          )}
        >
          {text}
        </button>
      ))}
    </div>
  )
}

export const navOf = (key: string) => NAV_ITEMS.find((i) => i.id === key)!

/** Các bảng nhóm theo mục menu, dùng chung cho cột chọn bảng và ma trận. */
export const TABLE_GROUPS = NAV_SECTION_ORDER.map((section) => ({
  section,
  label: NAV_SECTION_LABELS[section],
  tables: TABLES.filter((t) => navOf(t.key).section === section),
})).filter((g) => g.tables.length > 0)

const fold = (s: string) => removeDiacritics(s).toLowerCase().trim()

/**
 * Chọn bảng, nhóm theo mục menu: máy tính là danh sách có ô tìm, hẹp hơn là một ô chọn.
 * Mọi bảng cùng một mức thì ghi một lần ở đầu; bảng không có quyền chỉ mờ tên.
 */
export function TableNav({
  tableKey,
  onPick,
  levelOf,
  isOwn,
  className,
}: {
  tableKey: string
  onPick: (key: string) => void
  levelOf: (table: TableSpec) => TableLevel
  isOwn?: (table: TableSpec) => boolean
  className?: string
}) {
  const [query, setQuery] = useState('')
  const levels = new Map(TABLES.map((t) => [t.key, levelOf(t)]))
  const openCount = TABLES.filter((t) => levels.get(t.key) !== 'none').length
  const first = levels.get(TABLES[0].key)!
  const same = TABLES.every((t) => levels.get(t.key) === first) ? first : null
  const needle = fold(query)
  const shown = TABLE_GROUPS.map((g) => ({
    ...g,
    tables: g.tables.filter((t) => fold(`${navOf(t.key).label} ${g.label}`).includes(needle)),
  })).filter((g) => g.tables.length > 0)
  const mark = (t: TableSpec) => {
    const level = levels.get(t.key)!
    if (same) return null
    return level === 'none' ? (
      <span className="sr-only">{TABLE_LEVEL_LABELS.none}</span>
    ) : (
      <LevelMark level={level} label={TABLE_LEVEL_LABELS[level]} />
    )
  }
  return (
    <nav aria-label="Danh sách bảng" className={cn('p-2', className)}>
      <div className="space-y-2 pb-2 lg:sticky lg:-top-2 lg:z-10 lg:-mt-2 lg:bg-card lg:pt-2">
        <p className="flex flex-wrap items-center gap-1.5 px-2 text-xs text-muted-foreground">
          <span className="tabular-nums">
            {openCount}/{TABLES.length} bảng được mở
          </span>
          {same && same !== 'none' && <LevelMark level={same} label={`Tất cả: ${TABLE_LEVEL_LABELS[same]}`} />}
        </p>
        <Input
          type="search"
          aria-label="Tìm bảng"
          placeholder="Tìm bảng…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="h-8 text-[13px] max-lg:hidden"
        />
      </div>
      <div className="lg:hidden">
        <Select
          value={tableKey}
          onValueChange={(v) => onPick(v as string)}
          items={TABLES.map((t) => ({ value: t.key, label: navOf(t.key).label }))}
        >
          <SelectTrigger aria-label="Bảng" className="h-10 w-full justify-between">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {TABLE_GROUPS.map((g) => (
              <SelectGroup key={g.section}>
                <SelectLabel>{g.label}</SelectLabel>
                {g.tables.map((t) => (
                  <SelectItem key={t.key} value={t.key}>
                    {navOf(t.key).label}
                    {isOwn?.(t) && <OwnDot />}
                    {mark(t)}
                  </SelectItem>
                ))}
              </SelectGroup>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="max-lg:hidden">
        {shown.length === 0 && <p className="px-2 py-1.5 text-[13px] text-muted-foreground">Không có bảng phù hợp.</p>}
        {shown.map((g) => (
          <div key={g.section} className="pb-2">
            <p className="px-2 py-1 text-xs font-medium text-muted-foreground">{g.label}</p>
            {g.tables.map((t) => (
              <button
                key={t.key}
                type="button"
                aria-current={t.key === tableKey}
                onClick={() => onPick(t.key)}
                className={cn(
                  'flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-[13px]',
                  t.key === tableKey
                    ? 'bg-muted font-semibold text-foreground'
                    : cn('hover:bg-muted/60', levels.get(t.key) === 'none' ? 'text-muted-foreground' : 'font-medium'),
                )}
              >
                <span className="flex items-center gap-1.5">
                  {navOf(t.key).label}
                  {isOwn?.(t) && <OwnDot />}
                </span>
                {mark(t)}
              </button>
            ))}
          </div>
        ))}
      </div>
    </nav>
  )
}
