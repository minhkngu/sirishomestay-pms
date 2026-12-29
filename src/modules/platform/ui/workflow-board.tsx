'use client'

import { PlusIcon as Plus } from '@phosphor-icons/react/ssr'
import { useRouter } from 'next/navigation'
import { Fragment, useState, useTransition, type ReactNode } from 'react'
import { toast } from 'sonner'
import { FormDialog } from '@/components/form-dialog'
import { ParamChips } from '@/components/list/param-chips'
import { SummaryStrip } from '@/components/list/summary-strip'
import { useListParam } from '@/components/list/use-list-params'
import { OptionSelect } from '@/components/option-select'
import { StatusChip } from '@/components/status-chip'
import { useConfirm } from '@/components/use-confirm'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { TABLE_DEFS, tableDef, type WorkflowPoint } from '@/core/table-registry'
import { formatVND } from '@/domain/money'
import { workflowTemplateOf } from '@/lib/telegram/workflow-templates'
import { cn } from '@/lib/utils'
import { emptyWorkflowRule, type WorkflowRuleInput } from '../domain/workflow-admin'
import { deleteWorkflowRuleAction, saveWorkflowRuleAction } from '../server/workflows/actions'
import type { WorkflowAdmin } from '../server/workflows/admin'
import { WorkflowTemplateField } from './workflow-template-field'

const withPoints = TABLE_DEFS.filter((t) => t.workflowPoints.length > 0)

const nextStep = (rules: WorkflowRuleInput[]) => [1, 2, 3].find((n) => rules.every((r) => r.stepOrder !== n))

export function WorkflowBoard({ data }: { data: WorkflowAdmin }) {
  const [draft, setDraft] = useState<WorkflowRuleInput | null>(null)
  const view = useListParam('xem') ?? 'all'
  const first = withPoints[0]
  const enabled = data.rules.filter((r) => r.enabled)
  const gated = (tableKey: string, actionKey: string) =>
    enabled.some((r) => r.tableKey === tableKey && r.actionKey === actionKey)
  const total = withPoints.reduce((n, t) => n + t.workflowPoints.length, 0)
  const gatedCount = withPoints.reduce(
    (n, t) => n + t.workflowPoints.filter((p) => gated(t.key, p.actionKey)).length,
    0,
  )
  const adminOnly = enabled.filter((r) => !r.approverRoleIds.length && !r.approverUserIds.length).length
  const groups = withPoints
    .map((table) => ({
      table,
      points: table.workflowPoints.filter(
        (p) => (view !== 'gated' && view !== 'free') || gated(table.key, p.actionKey) === (view === 'gated'),
      ),
    }))
    .filter((g) => g.points.length)

  return (
    <div className="space-y-4">
      <div data-actions className="flex justify-end">
        <Button
          type="button"
          data-add
          onClick={() => setDraft(emptyWorkflowRule(first.key, first.workflowPoints[0].actionKey, 1))}
        >
          <Plus className="size-4" />
          Thêm quy tắc duyệt
        </Button>
      </div>
      <SummaryStrip
        items={[
          { label: 'Nút đang cần duyệt', value: String(gatedCount), unit: `/ ${total} nút` },
          { label: 'Bước đang tắt', value: String(data.rules.length - enabled.length), unit: 'bước' },
          { label: 'Chỉ quản trị viên duyệt', value: String(adminOnly), unit: 'bước' },
        ]}
      />
      <ParamChips
        param="xem"
        defaultValue="all"
        items={[
          { value: 'all', label: 'Tất cả', count: total },
          { value: 'gated', label: 'Cần duyệt', count: gatedCount },
          { value: 'free', label: 'Làm ngay', count: total - gatedCount },
        ]}
      />
      <div className="@container overflow-hidden rounded-2xl border border-border/80 bg-card">
        {groups.map(({ table, points }) => (
          <section
            key={table.key}
            aria-label={table.label}
            className="border-b border-border/70 last:border-b-0 @3xl:grid @3xl:grid-cols-[9rem_1fr]"
          >
            <h2 className="px-4 pt-3 text-sm font-semibold @3xl:py-4">{table.label}</h2>
            <div className="divide-y divide-border/50">
              {points.map((point) => (
                <Track key={point.actionKey} tableKey={table.key} point={point} data={data} onEdit={setDraft} />
              ))}
            </div>
          </section>
        ))}
        {!groups.length && (
          <p className="px-4 py-10 text-center text-sm text-muted-foreground">
            {view === 'gated'
              ? 'Chưa nút nào cần duyệt. Chọn "Làm ngay" rồi bấm "Thêm bước" ở nút muốn chặn.'
              : 'Nút nào cũng đang cần duyệt.'}
          </p>
        )}
      </div>
      {draft && <RuleDialog initial={draft} data={data} pickPoint={!draft.id} onClose={() => setDraft(null)} />}
    </div>
  )
}

/** Khối quy trình của một bảng, đặt dưới bảng quyền; bảng không có nút gắn duyệt thì không hiện gì. */
export function TableWorkflows({ tableKey, data }: { tableKey: string; data: WorkflowAdmin }) {
  const [draft, setDraft] = useState<WorkflowRuleInput | null>(null)
  const table = TABLE_DEFS.find((t) => t.key === tableKey)
  if (!table?.workflowPoints.length) return null
  return (
    // Nằm trong khung quyền của nơi gọi nên không tự đóng khung.
    <section className="@container">
      <h3 className="border-b border-border/50 px-4 py-3 text-sm font-semibold">
        Quy trình duyệt (chung cho mọi vai trò)
      </h3>
      <div className="divide-y divide-border/50">
        {table.workflowPoints.map((point) => (
          <Track key={point.actionKey} tableKey={table.key} point={point} data={data} onEdit={setDraft} />
        ))}
      </div>
      {draft && <RuleDialog initial={draft} data={data} onClose={() => setDraft(null)} />}
    </section>
  )
}

function conditionText(rule: WorkflowRuleInput, data: WorkflowAdmin) {
  const parts = [rule.minAmount ? `Từ ${formatVND(rule.minAmount)} ₫` : 'Mọi đơn']
  if (rule.facilityIds.length)
    parts.push(
      data.facilities
        .filter((f) => rule.facilityIds.includes(f.id))
        .map((f) => f.name)
        .join(', '),
    )
  if (rule.onlyNonInternal) parts.push('trừ đơn nội bộ')
  const template = rule.telegramTemplate.trim()
  if (template && template !== workflowTemplateOf(rule.tableKey, rule.actionKey).defaultTemplate)
    parts.push('Mẫu tin riêng')
  return parts.join(' · ')
}

function approverText(rule: WorkflowRuleInput, data: WorkflowAdmin) {
  const names = [
    ...data.roles.filter((r) => rule.approverRoleIds.includes(r.id)).map((r) => r.name),
    ...data.people.filter((p) => rule.approverUserIds.includes(p.id)).map((p) => p.name),
  ]
  return names.join(', ') || 'Quản trị viên'
}

/** Đoạn ray nối hai mốc: dọc khi khung hẹp, ngang khi khung rộng. */
const railClass = 'ml-1 h-3 w-px @3xl:ml-0 @3xl:h-px @3xl:w-auto @3xl:min-w-4 @3xl:flex-1'

/** Đường ray của một nút: từ lúc gửi, qua các chốt duyệt nằm trên ray, tới lúc ghi vào bảng hoặc mở nút. */
function Track({
  tableKey,
  point,
  data,
  onEdit,
}: {
  tableKey: string
  point: WorkflowPoint
  data: WorkflowAdmin
  onEdit: (rule: WorkflowRuleInput) => void
}) {
  const rules = data.rules
    .filter((r) => r.tableKey === tableKey && r.actionKey === point.actionKey)
    .sort((a, b) => a.stepOrder - b.stepOrder)
  const free = nextStep(rules)
  const gated = rules.some((r) => r.enabled)
  // Màu đường ray cho biết nút có bị chặn hay không.
  const line = gated ? 'bg-primary/60' : 'bg-foreground/20'
  const rail = <span aria-hidden className={cn(railClass, line)} />
  const dot = (
    <span aria-hidden className={cn('size-2.25 shrink-0 rounded-full', gated ? 'bg-primary' : 'bg-foreground/35')} />
  )
  /** Chưa có bước nào: khung hẹp chỉ cần tên nút và nút "Thêm bước". */
  const bare = !rules.length && 'hidden @3xl:flex'
  const outcome = point.effect === 'enter_table' ? 'Ghi vào bảng' : 'Mở nút'
  return (
    <div className="flex flex-col gap-2 px-4 py-3 @3xl:grid @3xl:grid-cols-[13rem_1fr_7rem] @3xl:items-center @3xl:gap-4">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 @3xl:block @3xl:space-y-1">
        <p className="text-sm">{point.label}</p>
        {gated ? (
          <StatusChip tone="info">Cần duyệt</StatusChip>
        ) : (
          <p className="text-xs text-muted-foreground">Làm ngay</p>
        )}
      </div>
      <div className="flex min-w-0 flex-col items-start @3xl:flex-row @3xl:items-center @3xl:gap-1">
        <span className={cn('flex items-center gap-1.5 text-xs text-muted-foreground', bare)}>
          {dot}
          Gửi
        </span>
        {rules.map((rule) => (
          <Fragment key={rule.id}>
            {rail}
            <button
              type="button"
              className={cn(
                'flex max-w-full items-start gap-2 rounded-xl border px-2.5 py-2 text-left text-xs transition-colors duration-150 ease-base hover:border-primary/50 hover:bg-accent/60 @3xl:max-w-64',
                rule.enabled ? 'border-primary bg-primary/10' : 'border-dashed border-border text-muted-foreground',
              )}
              onClick={() => onEdit(rule)}
            >
              <span
                aria-hidden
                className={cn(
                  'grid size-5 shrink-0 place-items-center rounded-full text-xs font-semibold tabular-nums',
                  rule.enabled ? 'bg-primary text-primary-foreground' : 'border border-border',
                )}
              >
                {rule.stepOrder}
              </span>
              <span className="min-w-0">
                <span className="block text-[13px] font-medium">
                  <span className="sr-only">Bước {rule.stepOrder}: </span>
                  {rule.stepName}
                  {!rule.enabled && <span className="font-normal"> (đang tắt)</span>}
                </span>
                <span className="block text-muted-foreground">{approverText(rule, data)}</span>
                <span className="block text-muted-foreground">{conditionText(rule, data)}</span>
              </span>
            </button>
          </Fragment>
        ))}
        <span aria-hidden className={cn(railClass, line, bare && 'hidden @3xl:block')} />
        {free && (
          <>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className={cn('order-last text-muted-foreground @3xl:order-none', rules.length > 0 && 'mt-1 @3xl:mt-0')}
              aria-label={`Thêm bước duyệt cho ${tableDef(tableKey).label}: ${point.label}`}
              onClick={() => onEdit(emptyWorkflowRule(tableKey, point.actionKey, free))}
            >
              <Plus className="size-4" />
              Thêm bước
            </Button>
            <span aria-hidden className={cn('hidden h-px w-4 shrink-0 @3xl:block', line)} />
          </>
        )}
        <span
          className={cn(
            'flex items-center gap-1.5 text-xs text-muted-foreground @3xl:hidden',
            !rules.length && 'hidden',
          )}
        >
          {dot}
          {outcome}
        </span>
      </div>
      <p className="hidden items-center gap-1.5 text-xs font-medium @3xl:flex">
        {dot}
        {outcome}
      </p>
    </div>
  )
}

function Tick({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string
  /** Diễn giải dưới nhãn: bật thì chuyện gì xảy ra. */
  hint?: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5 py-1">
      <Checkbox className="mt-0.5" checked={checked} onCheckedChange={(v) => onChange(v === true)} />
      <span className="min-w-0">
        <span className="block">{label}</span>
        {hint && <span className="block text-xs leading-relaxed text-muted-foreground">{hint}</span>}
      </span>
    </label>
  )
}

function TickList({
  title,
  items,
  value,
  onChange,
}: {
  title: string
  items: { id: string; name: string }[]
  value: string[]
  onChange: (value: string[]) => void
}) {
  return (
    <div className="rounded-xl border border-border">
      <p className="flex justify-between border-b border-border/70 px-3 py-1.5 text-xs font-medium text-muted-foreground">
        {title}
        {value.length > 0 && <span className="tabular-nums">Đã chọn {value.length}</span>}
      </p>
      <div className="max-h-40 overflow-y-auto px-3 py-1">
        {items.map((item) => (
          <Tick
            key={item.id}
            label={item.name}
            checked={value.includes(item.id)}
            onChange={(on) => onChange(on ? [...value, item.id] : value.filter((x) => x !== item.id))}
          />
        ))}
      </div>
    </div>
  )
}

/** Một phần của biểu mẫu: bên trái nói phần này quyết định điều gì, bên phải là ô chọn; `wide` chiếm cả hàng. */
function Part({
  title,
  explain,
  wide,
  children,
}: {
  title: string
  explain: string
  wide?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="grid gap-3 border-t border-border/70 pt-4 sm:grid-cols-[12rem_1fr] sm:gap-5">
      <div className="space-y-1">
        <h3 className="font-medium">{title}</h3>
        <p className="text-xs leading-relaxed text-muted-foreground">{explain}</p>
      </div>
      <div className="min-w-0 space-y-2">{children}</div>
      {wide && <div className="min-w-0 sm:col-span-2">{wide}</div>}
    </section>
  )
}

/** Nút mà bấm chính là duyệt: người duyệt bấm là làm luôn (`requireApprover`). */
const DIRECT_POINTS = ['invoices.collect']
/** Nút mà tin chờ duyệt gửi kèm ảnh người gửi đính. */
const PHOTO_POINTS = ['payment_requests.pay', 'hr_timesheet.correction']

/** Đọc bước đang soạn thành câu thường, để người cài biết mình vừa đặt điều gì. */
function ruleSentence(rule: WorkflowRuleInput, point: WorkflowPoint, menu: string, data: WorkflowAdmin) {
  if (!rule.enabled) return `Bước này đang tắt nên không chặn đơn nào ở nút "${point.label}".`
  const when = [
    rule.minAmount ? `từ ${formatVND(rule.minAmount)} ₫` : '',
    rule.facilityIds.length
      ? `thuộc ${data.facilities
          .filter((f) => rule.facilityIds.includes(f.id))
          .map((f) => f.name)
          .join(', ')}`
      : '',
    rule.onlyNonInternal ? 'không phải đơn nội bộ' : '',
  ].filter(Boolean)
  const then = point.effect === 'enter_table' ? 'hệ thống tự ghi vào bảng' : `nút "${point.label}" mới làm được`
  return `Ở ${menu}, đơn "${point.label}"${when.length ? ` ${when.join(', ')}` : ''} phải chờ ${approverText(rule, data)} duyệt. Duyệt xong ${then}.`
}

function RuleDialog({
  initial,
  data,
  pickPoint,
  onClose,
}: {
  initial: WorkflowRuleInput
  data: WorkflowAdmin
  /** Cho đổi nút khi thêm từ nút chung ở đầu trang. */
  pickPoint?: boolean
  onClose: () => void
}) {
  const router = useRouter()
  const [draft, setDraft] = useState(initial)
  const [pending, start] = useTransition()
  const { ask, dialog: confirmDialog } = useConfirm()
  const table = tableDef(draft.tableKey)
  const point = table.workflowPoints.find((p) => p.actionKey === draft.actionKey)!
  const key = `${draft.tableKey}.${draft.actionKey}`
  /** Chỉ đề nghị chi có phiếu đánh dấu nội bộ. */
  const hasInternal = draft.tableKey === 'payment_requests'
  const change = (patch: Partial<WorkflowRuleInput>) => setDraft((d) => ({ ...d, ...patch }))
  const stepsOf = (tableKey: string, actionKey: string) =>
    data.rules.filter((r) => r.tableKey === tableKey && r.actionKey === actionKey)
  const run = (action: () => Promise<{ ok: true } | { ok: false; error: string }>, done: string) =>
    start(async () => {
      const result = await action()
      if (!result.ok) return void toast.error(result.error)
      toast.success(done)
      router.refresh()
      onClose()
    })

  return (
    <FormDialog
      title={draft.id ? `Sửa bước duyệt: ${point.label}` : 'Thêm quy tắc duyệt'}
      description="Một bước duyệt chặn một nút lại cho đến khi có người đồng ý."
      open
      onOpenChange={(v) => !v && onClose()}
    >
      <div className="space-y-4 text-sm">
        <p className="rounded-xl bg-accent px-3.5 py-3 leading-relaxed text-accent-foreground" aria-live="polite">
          {ruleSentence(draft, point, table.label, data)}
        </p>

        <Part title="Chặn nút nào" explain="Đơn đi qua các bước theo số thứ tự, tối đa 3 bước. Hết bước mới xong.">
          {pickPoint && (
            <div>
              <OptionSelect
                ariaLabel="Nút cần duyệt"
                className="w-full"
                options={withPoints.flatMap((t) =>
                  t.workflowPoints.map((p) => ({
                    value: `${t.key}.${p.actionKey}`,
                    label: `${t.label} · ${p.label}`,
                  })),
                )}
                value={key}
                onValueChange={(v) => {
                  const [tableKey, actionKey] = v.split('.')
                  // Mẫu tin theo nút: đổi nút thì bỏ mẫu đang soạn, kẻo mang biến của nút cũ sang.
                  change({
                    tableKey,
                    actionKey,
                    stepOrder: nextStep(stepsOf(tableKey, actionKey)) ?? 1,
                    telegramTemplate: '',
                  })
                }}
              />
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <OptionSelect
              ariaLabel="Thứ tự bước"
              className="w-28"
              options={[1, 2, 3].map((n) => ({ value: String(n), label: `Bước ${n}` }))}
              value={String(draft.stepOrder)}
              onValueChange={(v) => change({ stepOrder: Number(v) })}
            />
            <Input
              aria-label="Tên bước"
              placeholder="Tên bước, ví dụ Quản lý duyệt"
              className="min-w-48 flex-1"
              value={draft.stepName}
              onChange={(e) => change({ stepName: e.target.value })}
            />
          </div>
          <Tick
            label="Đang bật"
            hint="Tắt thì giữ nguyên cài đặt nhưng không chặn đơn nào."
            checked={draft.enabled}
            onChange={(enabled) => change({ enabled })}
          />
        </Part>

        <Part
          title="Đơn nào phải duyệt"
          explain="Đơn phải khớp mọi điều kiện. Đơn không khớp thì làm ngay, không chờ ai."
        >
          {point.hasAmount && (
            <label className="block space-y-1">
              <span className="block">Từ số tiền (₫)</span>
              <Input
                placeholder="Mọi mức tiền"
                inputMode="numeric"
                className="w-64"
                value={draft.minAmount ? formatVND(draft.minAmount) : ''}
                onChange={(e) => change({ minAmount: Number(e.target.value.replace(/\D/g, '')) })}
              />
              <span className="block text-xs text-muted-foreground">
                Để trống là mọi mức tiền. Đơn không rõ số tiền vẫn phải duyệt.
              </span>
            </label>
          )}
          <TickList
            title="Chỉ áp cho cơ sở"
            items={data.facilities}
            value={draft.facilityIds}
            onChange={(facilityIds) => change({ facilityIds })}
          />
          <p className="text-xs text-muted-foreground">
            Không chọn là mọi cơ sở. Đã chọn thì đơn không gắn cơ sở sẽ không qua bước này.
          </p>
          {(hasInternal || draft.onlyNonInternal) && (
            <Tick
              label="Bỏ qua đơn nội bộ"
              hint="Phiếu đánh dấu nội bộ không phải qua bước này."
              checked={draft.onlyNonInternal}
              onChange={(onlyNonInternal) => change({ onlyNonInternal })}
            />
          )}
        </Part>

        <Part
          title="Ai được duyệt"
          explain="Một người bất kỳ trong danh sách bấm là qua bước. Đổi danh sách thì áp ngay cho đơn đang chờ."
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <TickList
              title="Theo vai trò"
              items={data.roles}
              value={draft.approverRoleIds}
              onChange={(approverRoleIds) => change({ approverRoleIds })}
            />
            <TickList
              title="Theo từng người"
              items={data.people}
              value={draft.approverUserIds}
              onChange={(approverUserIds) => change({ approverUserIds })}
            />
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Quản trị viên luôn duyệt được; chưa chọn ai thì chỉ quản trị viên duyệt. Không ai tự duyệt đơn mình gửi, trừ
            quản trị viên.
          </p>
          {DIRECT_POINTS.includes(key) ? (
            <p className="text-xs leading-relaxed text-muted-foreground">
              Ở nút này bấm chính là duyệt: người có tên trong mọi bước bấm là làm luôn, không phải gửi.
            </p>
          ) : (
            <Tick
              label="Người duyệt tự lập thì bỏ qua bước này"
              hint="Người lập đơn có tên trong danh sách trên (hoặc là quản trị viên) thì đơn không dừng ở bước này."
              checked={draft.bypassForApprovers}
              onChange={(bypassForApprovers) => change({ bypassForApprovers })}
            />
          )}
        </Part>

        <Part
          title="Báo tin"
          explain="Tin hiện trên chuông web; người đã liên kết Telegram nhận thêm trên Telegram."
          wide={
            draft.notifyApprovers && (
              <div className="space-y-1.5">
                <WorkflowTemplateField
                  key={key}
                  tableKey={draft.tableKey}
                  actionKey={draft.actionKey}
                  value={draft.telegramTemplate}
                  onChange={(telegramTemplate) => change({ telegramTemplate })}
                  known={{
                    loai: table.label,
                    buoc: draft.stepName.trim() || undefined,
                    so_tien: point.hasAmount ? undefined : '',
                  }}
                />
                {PHOTO_POINTS.includes(key) && (
                  <p className="text-xs text-muted-foreground">Tin gửi kèm ảnh đính kèm của đơn (nếu có).</p>
                )}
              </div>
            )
          }
        >
          <Tick
            label="Báo người duyệt khi có đơn chờ"
            hint="Tin có nút Duyệt, Từ chối. Tắt thì đơn chỉ nằm ở trang Duyệt."
            checked={draft.notifyApprovers}
            onChange={(notifyApprovers) => change({ notifyApprovers })}
          />
          {draft.notifyApprovers && (
            <div className="space-y-2 pl-6.5">
              <label className="block space-y-1">
                <span className="block text-xs text-muted-foreground">Đăng thêm vào nhóm (đơn nội bộ không đăng)</span>
                <OptionSelect
                  ariaLabel="Nhóm nhận tin duyệt"
                  className="w-64"
                  options={[
                    { value: '', label: 'Không chọn nhóm' },
                    ...data.groups.map((g) => ({ value: g.id, label: g.label })),
                  ]}
                  value={draft.telegramGroupId ?? ''}
                  onValueChange={(id) => change({ telegramGroupId: id || null })}
                />
              </label>
            </div>
          )}
          <Tick
            label="Báo người làm bước sau khi duyệt xong"
            hint="Sau bước cuối, nhắc người có quyền làm việc tiếp theo. Người gửi thì luôn được báo kết quả."
            checked={draft.notifyNextActor}
            onChange={(notifyNextActor) => change({ notifyNextActor })}
          />
        </Part>

        <div className="sticky bottom-0 flex justify-between gap-2 border-t border-border/70 bg-popover pt-3 pb-0.5">
          {draft.id ? (
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() =>
                ask({
                  title: `Xoá bước "${initial.stepName}"?`,
                  onConfirm: () => run(() => deleteWorkflowRuleAction(initial.id!), 'Đã xoá bước duyệt'),
                })
              }
            >
              Xoá bước
            </Button>
          ) : (
            <span />
          )}
          <Button type="button" disabled={pending} onClick={() => run(() => saveWorkflowRuleAction(draft), 'Đã lưu')}>
            Lưu
          </Button>
        </div>
      </div>
      {confirmDialog}
    </FormDialog>
  )
}
