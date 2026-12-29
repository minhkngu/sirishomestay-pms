'use client'

import { useState, type ReactNode } from 'react'
import { BankAccountFields, emptyBankAccount } from '@/components/bank-account/bank-account-fields'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Msg, useRun } from '@/components/use-run'
import { DueRulePreview } from '@/modules/leasing/ui'
import type { Settings } from '@/modules/platform'
import { updateSettingsAction } from '@/modules/platform/actions'

const card = 'scroll-mt-20 rounded-2xl border border-border/80 bg-card px-4 md:px-5'

/** Một cài đặt: bên trái tên và nó ảnh hưởng gì, bên phải ô nhập. */
function Row({
  title,
  hint,
  htmlFor,
  children,
}: {
  title: string
  hint: string
  htmlFor?: string
  children: ReactNode
}) {
  return (
    <div className="grid gap-x-8 gap-y-2 border-t border-border/60 py-4 first:border-t-0 md:grid-cols-[1fr_20rem]">
      <div className="space-y-1">
        {htmlFor ? <Label htmlFor={htmlFor}>{title}</Label> : <p className="text-sm font-medium">{title}</p>}
        <p className="max-w-prose text-[13px] text-muted-foreground">{hint}</p>
      </div>
      <div className="min-w-0 space-y-3">{children}</div>
    </div>
  )
}

export function GeneralBankSection({ settings }: { settings: Settings }) {
  return (
    <div className="max-w-4xl space-y-4">
      <section id="general" className={card}>
        <GeneralTab s={settings} />
      </section>
      <section id="bank" className={card}>
        <Row
          title="Tài khoản nhận tiền"
          hint="Dùng cho mã QR trên hoá đơn. Cơ sở có tài khoản riêng thì dùng tài khoản của cơ sở. Áp dụng ngay khi mở hoặc xuất hoá đơn sau khi lưu."
        >
          <BankAccountTab settings={settings} />
        </Row>
      </section>
    </div>
  )
}

function GeneralTab({ s }: { s: Settings }) {
  const { pending, error, ok, run } = useRun()
  const [visa, setVisa] = useState(String(s.visaWarningDays))
  const [contract, setContract] = useState(String(s.contractWarningDays))
  const [proration, setProration] = useState(s.proration)
  const [ruleKind, setRuleKind] = useState(s.dueRule.kind)
  const [day, setDay] = useState(String(s.dueRule.kind === 'day_of_next_month' ? s.dueRule.day : 5))
  const [invoiceDay, setInvoiceDay] = useState(String(s.dueRule.kind === 'day_of_invoice_month' ? s.dueRule.day : 5))
  const [after, setAfter] = useState(String(s.dueRule.kind === 'days_after_approval' ? s.dueRule.days : 5))
  const [retention, setRetention] = useState(String(s.photoRetentionDays))
  const dueRule: Settings['dueRule'] =
    ruleKind === 'day_of_invoice_month'
      ? { kind: 'day_of_invoice_month', day: Number(invoiceDay) }
      : ruleKind === 'day_of_next_month'
        ? { kind: 'day_of_next_month', day: Number(day) }
        : { kind: 'days_after_approval', days: Number(after) }
  return (
    <>
      <Row title="Cảnh báo visa trước (ngày)" htmlFor="visa" hint="Visa sắp hết trong số ngày này hiện ở Nhắc việc.">
        <Input id="visa" inputMode="numeric" value={visa} onChange={(e) => setVisa(e.target.value)} />
      </Row>
      <Row
        title="Cảnh báo hợp đồng sắp hết hạn trước (ngày)"
        htmlFor="contract"
        hint="Hợp đồng còn từng này ngày hiện ở Nhắc việc."
      >
        <Input id="contract" inputMode="numeric" value={contract} onChange={(e) => setContract(e.target.value)} />
      </Row>
      <Row
        title="Cách tính lẻ ngày"
        htmlFor="proration"
        hint="Dùng khi lập hoặc tính lại hoá đơn sau khi lưu. Hợp đồng có thể đặt riêng."
      >
        <Select
          value={proration}
          onValueChange={(v) => v && setProration(v as Settings['proration'])}
          items={[
            { value: 'actual_days', label: 'Chia số ngày thực của tháng' },
            { value: 'days_30', label: 'Chia 30' },
          ]}
        >
          <SelectTrigger id="proration" aria-label="Cách tính lẻ ngày" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="actual_days">Chia số ngày thực của tháng</SelectItem>
            <SelectItem value="days_30">Chia 30</SelectItem>
          </SelectContent>
        </Select>
      </Row>
      <Row
        title="Hạn thanh toán mặc định"
        hint="Cho hoá đơn lập hoặc duyệt sau khi lưu; hạn đã có giữ nguyên. Hợp đồng có thể đặt riêng."
      >
        <fieldset className="space-y-2">
          <legend className="sr-only">Hạn thanh toán mặc định</legend>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="radio"
              checked={ruleKind === 'day_of_invoice_month'}
              onChange={() => setRuleKind('day_of_invoice_month')}
            />{' '}
            Ngày{' '}
            <Input
              aria-label="Ngày của tháng hoá đơn"
              className="w-16"
              inputMode="numeric"
              value={invoiceDay}
              onChange={(e) => {
                setInvoiceDay(e.target.value)
                setRuleKind('day_of_invoice_month')
              }}
            />{' '}
            của chính tháng hoá đơn
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="radio"
              checked={ruleKind === 'day_of_next_month'}
              onChange={() => setRuleKind('day_of_next_month')}
            />{' '}
            Ngày{' '}
            <Input
              aria-label="Ngày của tháng sau"
              className="w-16"
              inputMode="numeric"
              value={day}
              onChange={(e) => setDay(e.target.value)}
            />{' '}
            của tháng sau
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="radio"
              checked={ruleKind === 'days_after_approval'}
              onChange={() => setRuleKind('days_after_approval')}
            />{' '}
            <Input
              aria-label="Số ngày sau khi duyệt"
              className="w-16"
              inputMode="numeric"
              value={after}
              onChange={(e) => setAfter(e.target.value)}
            />{' '}
            ngày sau khi duyệt
          </label>
          <DueRulePreview rule={dueRule} />
        </fieldset>
      </Row>
      <Row
        title="Giữ ảnh bàn giao sau thanh lý (ngày)"
        htmlFor="retention"
        hint="Hết hạn thì ảnh của hợp đồng đã thanh lý bị xoá. Tính cho hợp đồng thanh lý sau khi lưu."
      >
        <Input id="retention" inputMode="numeric" value={retention} onChange={(e) => setRetention(e.target.value)} />
      </Row>
      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border/60 py-3">
        <Msg error={error} ok={ok} />
        <Button
          disabled={pending}
          onClick={() =>
            run(() =>
              updateSettingsAction({
                visaWarningDays: Number(visa),
                contractWarningDays: Number(contract),
                proration,
                photoRetentionDays: Number(retention),
                dueRule,
              }),
            )
          }
        >
          Lưu
        </Button>
      </div>
    </>
  )
}

function BankAccountTab({ settings }: { settings: Settings }) {
  const { pending, error, ok, run } = useRun()
  const [account, setAccount] = useState(settings.bankAccount ?? emptyBankAccount)
  return (
    <div className="space-y-4">
      <BankAccountFields value={account} onChange={setAccount} prefix="shared-bank" />
      <Msg error={error} ok={ok} />
      <Button disabled={pending} onClick={() => run(() => updateSettingsAction({ bankAccount: account }))}>
        Lưu tài khoản
      </Button>
    </div>
  )
}
