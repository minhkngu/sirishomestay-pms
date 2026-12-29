import { db } from '@/db/client'
import { can, type AccessContext } from '@/domain/access'
import { listFacilities } from '@/modules/facilities'
import { getCorrectionNotice } from '@/modules/hr-attendance'
import {
  RequirePermission,
  getAccessContext,
  getTelegramBotUsername,
  listNotificationRules,
  listTelegramGroups,
  listTelegramRecipients,
} from '@/modules/platform'
import { TelegramTabs } from './telegram-tabs'

export default async function TelegramPage({ searchParams }: { searchParams: Promise<{ sub?: string }> }) {
  const [{ sub }, ctx] = await Promise.all([searchParams, getAccessContext()])
  return (
    <RequirePermission perm="settings">
      <Telegram ctx={ctx} sub={sub} />
    </RequirePermission>
  )
}

async function Telegram({ ctx, sub }: { ctx: AccessContext; sub?: string }) {
  const canEdit = can(ctx, 'settings')
  const [groups, rules, people, facilities, correctionNotice] = await Promise.all([
    listTelegramGroups(db, ctx),
    listNotificationRules(db, ctx),
    listTelegramRecipients(db, ctx),
    listFacilities(db, ctx),
    getCorrectionNotice(db),
  ])
  return (
    <TelegramTabs
      initialSub={sub}
      groups={groups}
      rules={rules}
      people={people}
      facilities={facilities.map((f) => ({ id: f.id, name: f.name }))}
      botUsername={getTelegramBotUsername()}
      correctionNotice={correctionNotice}
      canEdit={canEdit}
    />
  )
}
