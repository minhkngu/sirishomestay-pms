import type { DB } from '@/db/client'
import type { AccessContext } from '@/domain/access'
import { decideApproval } from './service'
import { handleWorkflowCallback, handleWorkflowReply } from './telegram'

export const telegramWorkflowCallback = (
  db: DB,
  ctx: AccessContext,
  data: string,
  chatId: string,
  sendPrompt: (subject: string) => Promise<number | null>,
) => handleWorkflowCallback(decideApproval, db, ctx, data, sendPrompt, chatId)

export const telegramWorkflowReply = (db: DB, ctx: AccessContext, chatId: string, replyTo: number, reason: string) =>
  handleWorkflowReply(decideApproval, db, ctx, chatId, replyTo, reason)
