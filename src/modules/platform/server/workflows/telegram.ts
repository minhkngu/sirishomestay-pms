/** Một bộ Telegram cho mọi quy trình: nút `wf:a:<id>` và `wf:r:<id>`. */
import { canDecideRow } from './service'
import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { facilities, recordApprovals, userProfiles, workflowRules } from '@/db'
import type { DB } from '@/db/client'
import { tableDef, workflowPoint } from '@/core/table-registry'
import { canDecideStep } from '@/core/workflow-rules'
import { can, type AccessContext, type Permission } from '@/domain/access'
import { ForbiddenError, NotFoundError, ValidationError } from '@/domain/errors'
import { formatVND } from '@/domain/money'
import { buildTelegramDeepLink } from '@/lib/telegram/inline'
import { loadAccessContexts } from '../load-context'
import { emitNotification } from '../notifications/service'
import { getUserTelegramId } from '../telegram'
import {
  editTelegramMessage,
  findTelegramGroup,
  getTelegramBotUsername,
  sendTelegramGroupMessage,
  sendTelegramPhotos,
} from '../telegram-notifications'
import { dispatchTelegramEvent } from '../notifications/dispatch'
import { workflowHandler, type ApprovalRow } from './registry'
import { canSeeRow, loadActors, stepApprovers } from './store'

export const WORKFLOW_CALLBACK_PREFIX = 'wf:'

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

async function variablesOf(db: DB, row: ApprovalRow): Promise<Record<string, string>> {
  const [[facility], [requester]] = await Promise.all([
    row.facilityId
      ? db.select({ name: facilities.name }).from(facilities).where(eq(facilities.id, row.facilityId))
      : Promise.resolve([]),
    db.select({ name: userProfiles.fullName }).from(userProfiles).where(eq(userProfiles.id, row.requesterId)),
  ])
  return {
    tieu_de: [row.code, row.title].filter(Boolean).join(' · '),
    so_tien: row.amount === null ? '' : `${formatVND(row.amount)} ₫`,
    co_so: facility?.name ?? '',
    nguoi_gui: requester?.name ?? '',
    buoc: row.stepName,
    loai: tableDef(row.tableKey).label,
  }
}

function textOf(template: string, v: Record<string, string>): string {
  if (template) return escape(template).replace(/\{\{(\w+)\}\}/g, (_, key: string) => escape(v[key] ?? ''))
  return [
    `⏳ <b>${escape(v.loai)} · chờ ${escape(v.buoc)}</b>`,
    escape(v.tieu_de),
    v.so_tien && `💰 ${escape(v.so_tien)}`,
    v.co_so && `🏠 ${escape(v.co_so)}`,
    `👤 ${escape(v.nguoi_gui)}`,
  ]
    .filter(Boolean)
    .join('\n')
}

/** Trang mở đơn, như ở trang Duyệt. */
const requestHref = (row: ApprovalRow) => workflowHandler(row).href?.(row) ?? `/approvals/requests/${row.id}`

/** Gửi tin chờ duyệt của một bước: nhóm của quy tắc và từng người duyệt được thấy đơn. */
export async function announceWorkflowStep(db: DB, id: string): Promise<void> {
  const [row] = await db.select().from(recordApprovals).where(eq(recordApprovals.id, id))
  if (!row || row.status !== 'pending' || !row.ruleId) return
  const [rule] = await db.select().from(workflowRules).where(eq(workflowRules.id, row.ruleId))
  if (!rule?.notifyApprovers) return
  const notice = (await workflowHandler(row).notice?.(db, row)) ?? {}
  const body = notice.text ?? textOf(rule.telegramTemplate, await variablesOf(db, row))
  const text = notice.detail ? `${body}\n\n${notice.detail}` : body
  const openUrl = buildTelegramDeepLink(getTelegramBotUsername(), `wf_${row.id}`)
  const replyMarkup = {
    inline_keyboard: [
      [
        { text: '✅ Duyệt', callback_data: `${WORKFLOW_CALLBACK_PREFIX}a:${row.id}` },
        { text: '❌ Từ chối', callback_data: `${WORKFLOW_CALLBACK_PREFIX}r:${row.id}` },
      ],
      ...(openUrl ? [[{ text: 'Mở đơn', url: openUrl }]] : []),
    ],
  }
  const candidates = await stepApprovers(db, rule)
  const [contexts, actors] = await Promise.all([
    loadAccessContexts(
      db,
      candidates.map((user) => user.id),
    ),
    loadActors(db, candidates),
  ])
  const approvers = candidates.filter((user) => {
    const ctx = contexts.get(user.id)
    return !!ctx && canSeeRow(ctx, row) && canDecideStep(rule, actors.get(user.id)!, row.requesterId)
  })
  await emitNotification(db, {
    eventType: 'workflow_step',
    kind: 'approval',
    tableKey: row.tableKey,
    href: requestHref(row),
    text: body,
    internal: row.internal,
    recipientUserIds: approvers.map((user) => user.id),
    actorId: row.requesterId,
  })
  const messages: ApprovalRow['telegramMessages'] = []
  const send = async (chatId: string, messageThreadId?: number | null, protectContent = true) => {
    if (notice.photos?.length)
      await sendTelegramPhotos(chatId, notice.photos, {
        messageThreadId,
        caption: notice.photoCaption,
        protectContent,
      })
    const sent = await sendTelegramGroupMessage(db, chatId, text, { replyMarkup, messageThreadId, protectContent })
    if (sent.ok && sent.messageId) messages.push({ chatId: sent.chatId, messageId: sent.messageId })
  }
  // Đơn nội bộ không đăng vào nhóm.
  if (rule.telegramGroupId && !row.internal) {
    const group = await findTelegramGroup(db, rule.telegramGroupId)
    if (group) await send(group.chatId, group.messageThreadId, !group.allowForward)
  } else if (notice.event && !row.internal) {
    const { photos, photoCaption } = notice
    const sent = await dispatchTelegramEvent(db, {
      ...notice.event,
      text,
      replyMarkup,
      photos,
      photoCaption,
      web: false,
    })
    messages.push(...sent.messages)
  }
  for (const user of approvers) if (user.telegramUserId) await send(user.telegramUserId)
  await db.update(recordApprovals).set({ telegramMessages: messages }).where(eq(recordApprovals.id, id))
}

const resultLine = (row: ApprovalRow, actor: AccessContext) =>
  row.status === 'approved'
    ? `✅ ${escape(actor.fullName)} đã duyệt`
    : row.status === 'rejected'
      ? `❌ ${escape(actor.fullName)} từ chối: ${escape(row.rejectReason ?? '')}`
      : `🗑 ${escape(actor.fullName)} đã rút đơn`

const summaryOf = (row: ApprovalRow, actor: AccessContext) =>
  `<b>${escape(tableDef(row.tableKey).label)} · ${escape(row.title)}</b>\n${resultLine(row, actor)}`

/** Sửa tin chờ của một bước thành kết quả, bỏ nút. */
export async function closeWorkflowMessages(db: DB, row: ApprovalRow, actor: AccessContext): Promise<void> {
  const [current] = await db
    .select({ messages: recordApprovals.telegramMessages })
    .from(recordApprovals)
    .where(eq(recordApprovals.id, row.id))
  for (const message of current?.messages ?? [])
    if (!message.userId) await editTelegramMessage(message.chatId, message.messageId, summaryOf(row, actor))
}

/** Đổi tin chờ của một bước thành một dòng, bỏ nút: đơn vừa được sửa, đổi số hoặc gửi lại. */
export async function replaceStepMessages(row: ApprovalRow, line: string): Promise<void> {
  const text = `<b>${escape(tableDef(row.tableKey).label)} · ${escape(row.title)}</b>\n${escape(line)}`
  for (const message of row.telegramMessages)
    if (!message.userId) await editTelegramMessage(message.chatId, message.messageId, text)
}

/** Kết quả cuối: báo người gửi; bật `notify_next_actor` thì nhắc người làm bước sau. */
export async function announceWorkflowResult(db: DB, row: ApprovalRow, actor: AccessContext): Promise<void> {
  const web = { kind: 'approval', tableKey: row.tableKey, internal: row.internal, actorId: actor.userId } as const
  await emitNotification(db, {
    ...web,
    eventType: 'workflow_result',
    href: requestHref(row),
    text: summaryOf(row, actor),
    recipientUserIds: [row.requesterId],
  })
  const requester = await getUserTelegramId(db, row.requesterId)
  if (requester && row.requesterId !== actor.userId)
    await sendTelegramGroupMessage(db, requester, summaryOf(row, actor), { protectContent: true })
  if (row.status !== 'approved' || !row.ruleId) return
  const [rule] = await db.select().from(workflowRules).where(eq(workflowRules.id, row.ruleId))
  if (!rule?.notifyNextActor) return
  const action = workflowPoint(row.tableKey, row.actionKey)?.label ?? row.actionKey
  const text = `➡️ <b>${escape(row.title)}</b> đã duyệt xong, chờ bạn: ${escape(action)}`
  const nextActors = workflowHandler(row).nextActors ?? defaultNextActors
  const userIds = await nextActors(db, row)
  await emitNotification(db, {
    ...web,
    eventType: 'workflow_next_actor',
    href: nextActorHref(row),
    text,
    recipientUserIds: userIds,
  })
  for (const userId of userIds) {
    const chat = await getUserTelegramId(db, userId)
    if (chat) await sendTelegramGroupMessage(db, chat, text, { protectContent: true })
  }
}

/** Bước sau làm ở đâu: chi tiền ở Đề nghị chi, còn lại ở trang của mục. */
function nextActorHref(row: ApprovalRow): string {
  if (row.tableKey === 'payment_requests' && row.recordId) return `/payments/${row.recordId}`
  if (row.actionKey === 'create_advance') return '/payments'
  return tableDef(row.tableKey).href
}

/** Người đang hoạt động, có quyền làm bước sau và thấy được đơn. */
export async function defaultNextActors(db: DB, row: ApprovalRow): Promise<string[]> {
  const permission = workflowPoint(row.tableKey, row.actionKey)?.nextActor ?? (row.tableKey as Permission)
  const users = await db.select({ id: userProfiles.id }).from(userProfiles).where(eq(userProfiles.isActive, true))
  const contexts = await loadAccessContexts(
    db,
    users.map((user) => user.id),
  )
  return users.flatMap(({ id }) => {
    const ctx = contexts.get(id)
    return ctx && can(ctx, permission) && canSeeRow(ctx, row) ? [id] : []
  })
}

const GONE = 'Đơn không còn chờ duyệt.'

async function messageOf(run: () => Promise<string>): Promise<{ text: string; alert: boolean }> {
  try {
    return { text: await run(), alert: false }
  } catch (error) {
    if (error instanceof NotFoundError) return { text: GONE, alert: true }
    if (error instanceof ValidationError || error instanceof ForbiddenError) return { text: error.message, alert: true }
    throw error
  }
}

type Decide = (db: DB, ctx: AccessContext, input: unknown) => Promise<unknown>

/** Nút trên Telegram. Từ chối thì hỏi lý do, chờ đúng người bấm trả lời. */
export function handleWorkflowCallback(
  decide: Decide,
  db: DB,
  ctx: AccessContext,
  data: string,
  sendPrompt: (subject: string) => Promise<number | null>,
  chatId: string,
) {
  const [, action, id] = data.split(':')
  return messageOf(async () => {
    if ((action !== 'a' && action !== 'r') || !z.uuid().safeParse(id).success) throw new NotFoundError()
    if (action === 'a') {
      await decide(db, ctx, { id, approve: true })
      return 'Đã duyệt'
    }
    const [row] = await db.select().from(recordApprovals).where(eq(recordApprovals.id, id))
    if (!row || row.status !== 'pending') throw new NotFoundError()
    if (!(await canDecideRow(db, ctx, row))) throw new ForbiddenError()
    const messageId = await sendPrompt(`đơn "${escape(row.title)}"`)
    if (!messageId) throw new ValidationError('Không gửi được tin hỏi lý do, hãy từ chối trong ứng dụng.')
    await db
      .update(recordApprovals)
      .set({ telegramMessages: [...row.telegramMessages, { chatId, messageId, userId: ctx.userId }] })
      .where(eq(recordApprovals.id, id))
    return 'Trả lời tin vừa gửi để ghi lý do'
  })
}

/** Tin trả lời lý do từ chối; `null` khi không phải câu trả lời mà quy trình đang chờ. */
export async function handleWorkflowReply(
  decide: Decide,
  db: DB,
  ctx: AccessContext,
  chatId: string,
  replyTo: number,
  reason: string,
): Promise<string | null> {
  const pending = await db
    .select({ id: recordApprovals.id, messages: recordApprovals.telegramMessages })
    .from(recordApprovals)
    .where(and(eq(recordApprovals.status, 'pending')))
  const match = pending.find((p) =>
    p.messages.some((m) => m.chatId === chatId && m.messageId === replyTo && m.userId === ctx.userId),
  )
  if (!match) return null
  const result = await messageOf(async () => {
    await decide(db, ctx, { id: match.id, approve: false, reason })
    return '❌ Đã từ chối.'
  })
  return result.text
}
