'use client'

import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Msg, useRun } from '@/components/use-run'
import { setPaymentApproverAction } from '../server/approvers/actions'
import type { Approver } from '../server/approvers/service'

export function ApproverDialog({ people }: { people: Approver[] }) {
  const { pending, error, ok, run } = useRun()
  return (
    <Dialog>
      <DialogTrigger render={<Button variant="outline" />}>Người duyệt chi</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Người duyệt chi</DialogTitle>
          <DialogDescription>Người được chọn duyệt được phiếu thuộc cơ sở họ được giao.</DialogDescription>
        </DialogHeader>
        <div className="max-h-[60vh] overflow-y-auto">
          {people.map((p) => (
            <label key={p.id} className="flex items-center gap-2 border-t border-border/60 py-2 first:border-t-0">
              <Checkbox
                checked={p.isAdmin || p.own || p.viaRoles.length > 0}
                disabled={pending || p.isAdmin || p.viaRoles.length > 0}
                onCheckedChange={(v) => run(() => setPaymentApproverAction({ userId: p.id, approve: v === true }))}
              />
              <span className="flex-1 text-sm">{p.name}</span>
              <span className="text-xs text-muted-foreground">
                {p.isAdmin ? 'Quản trị viên' : p.viaRoles.join(', ')}
              </span>
            </label>
          ))}
        </div>
        <Msg error={error} ok={ok} />
      </DialogContent>
    </Dialog>
  )
}
