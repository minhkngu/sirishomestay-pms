'use client'

import { useRef, useState } from 'react'
import { StatusChip } from '@/components/status-chip'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { WORKFLOW_TEMPLATE_MAX } from '@/domain/telegram-template'
import {
  previewWorkflowTemplate,
  stripTelegramPreviewHtml,
  workflowTemplateOf,
} from '@/lib/telegram/workflow-templates'

/** Tin người duyệt sẽ nhận, kèm hai nút của tin. */
function MessagePreview({ text }: { text: string }) {
  return (
    <div className="space-y-1.5 rounded-lg bg-muted/40 p-3">
      <p className="rounded-lg border border-border/70 bg-card p-3 text-[13px] leading-relaxed break-words whitespace-pre-line text-foreground">
        {text}
      </p>
      <div aria-hidden className="grid grid-cols-2 gap-1.5">
        {['Duyệt', 'Từ chối'].map((label) => (
          <span
            key={label}
            className="rounded-md border border-border/70 bg-card py-1.5 text-center text-xs font-medium text-muted-foreground"
          >
            {label}
          </span>
        ))}
      </div>
    </div>
  )
}

/** Mẫu tin chờ duyệt của một bước: xem trước tin thật, bấm "Sửa mẫu" để đổi. Lưu cùng nút Lưu của popup. */
export function WorkflowTemplateField({
  tableKey,
  actionKey,
  value,
  onChange,
  known,
}: {
  tableKey: string
  actionKey: string
  /** Rỗng là dùng mẫu mặc định. */
  value: string
  onChange: (next: string) => void
  /** Phần đã biết của bước đang soạn, để xem trước sát tin thật. */
  known?: Parameters<typeof previewWorkflowTemplate>[3]
}) {
  const meta = workflowTemplateOf(tableKey, actionKey)
  const [open, setOpen] = useState(false)
  // Người dùng xoá hết ô thì để trống cho gõ lại, không chèn mẫu mặc định vào ngay.
  const [cleared, setCleared] = useState(false)
  const ref = useRef<HTMLTextAreaElement>(null)
  const focused = useRef(false)
  const shown = value || (cleared ? '' : meta.defaultTemplate)
  const isCustom = Boolean(value.trim()) && value.trim() !== meta.defaultTemplate
  const preview = stripTelegramPreviewHtml(previewWorkflowTemplate(tableKey, actionKey, value, known))

  const edit = (next: string) => {
    setCleared(next === '')
    onChange(next)
  }

  /** Chèn biến đúng chỗ con trỏ; chưa bấm vào ô lần nào thì chèn cuối. */
  const insert = (key: string) => {
    const el = ref.current
    const token = `{{${key}}}`
    const start = focused.current && el ? el.selectionStart : shown.length
    const end = focused.current && el ? el.selectionEnd : shown.length
    const next = shown.slice(0, start) + token + shown.slice(end)
    if (next.length > WORKFLOW_TEMPLATE_MAX) return
    edit(next)
    requestAnimationFrame(() => {
      el?.focus()
      el?.setSelectionRange(start + token.length, start + token.length)
    })
  }

  return (
    <div className="@container space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-foreground">
          Mẫu tin chờ duyệt
          <StatusChip tone={isCustom ? 'info' : 'muted'}>{isCustom ? 'Mẫu riêng' : 'Mặc định'}</StatusChip>
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 max-sm:h-10"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? 'Thu gọn' : 'Sửa mẫu'}
        </Button>
      </div>

      {!open ? (
        <MessagePreview text={preview} />
      ) : (
        <div className="grid grid-cols-1 gap-3 @xl:grid-cols-[minmax(0,1fr)_15.5rem] @xl:items-start">
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap gap-1.5">
              {meta.variables.map((v) => (
                <button
                  key={v.key}
                  type="button"
                  title={`{{${v.key}}}`}
                  className="h-7 rounded-md border border-border/70 bg-card px-2 text-xs font-medium text-foreground transition-colors hover:bg-muted/60"
                  onClick={() => insert(v.key)}
                >
                  + {v.label}
                </button>
              ))}
            </div>
            <Textarea
              ref={ref}
              aria-label="Mẫu tin"
              rows={6}
              maxLength={WORKFLOW_TEMPLATE_MAX}
              className="border-border/80 bg-card font-mono text-xs leading-relaxed md:text-xs"
              value={shown}
              onFocus={() => (focused.current = true)}
              onChange={(e) => edit(e.target.value)}
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs leading-relaxed text-muted-foreground">
                {
                  'Chỉ áp cho tin Telegram, chuông web tự hiện bản rút gọn. Hỗ trợ <b>đậm</b>, <i>nghiêng</i>, <u>gạch chân</u>.'
                }
              </p>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={!value && !cleared}
                onClick={() => {
                  setCleared(false)
                  onChange('')
                }}
              >
                Khôi phục mặc định
              </Button>
            </div>
          </div>
          <div className="min-w-0 space-y-1">
            <p className="text-xs font-medium text-muted-foreground">Tin gửi người duyệt (dữ liệu mẫu)</p>
            <MessagePreview text={preview} />
          </div>
        </div>
      )}
    </div>
  )
}
