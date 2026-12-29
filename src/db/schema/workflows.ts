import { sql } from 'drizzle-orm'
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'
import type { WorkflowEffect } from '@/core/table-registry'
import type { ApprovalStatusValue } from '@/core/workflow-rules'

/** Tin Telegram đã gửi; `userId` là tin hỏi lý do, chờ đúng người đó trả lời. */
export type WorkflowMessage = { chatId: string; messageId: number; userId?: string }

const uuidList = (name: string) =>
  uuid(name)
    .array()
    .notNull()
    .default(sql`'{}'`)

/** Quy tắc duyệt gắn vào một nút của một menu; mỗi bước duyệt một dòng. */
export const workflowRules = pgTable(
  'workflow_rules',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tableKey: text('table_key').notNull(),
    actionKey: text('action_key').notNull(),
    effectType: text('effect_type').$type<WorkflowEffect>().notNull(),
    stepOrder: integer('step_order').notNull().default(1),
    stepName: text('step_name').notNull(),
    enabled: boolean('enabled').notNull().default(true),
    /** 0 là mọi mức tiền. */
    minAmount: bigint('min_amount', { mode: 'number' }).notNull().default(0),
    /** Rỗng là mọi cơ sở. */
    facilityIds: uuidList('facility_ids'),
    onlyNonInternal: boolean('only_non_internal').notNull().default(false),
    bypassForApprovers: boolean('bypass_for_approvers').notNull().default(false),
    approverRoleIds: uuidList('approver_role_ids'),
    approverUserIds: uuidList('approver_user_ids'),
    notifyApprovers: boolean('notify_approvers').notNull().default(true),
    notifyNextActor: boolean('notify_next_actor').notNull().default(false),
    telegramGroupId: uuid('telegram_group_id'),
    telegramTemplate: text('telegram_template').notNull().default(''),
    updatedBy: uuid('updated_by'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('workflow_rules_step_idx').on(t.tableKey, t.actionKey, t.stepOrder),
    check('workflow_rules_effect_check', sql`${t.effectType} in ('enter_table','unlock_action')`),
    check('workflow_rules_step_check', sql`${t.stepOrder} between 1 and 3`),
    check('workflow_rules_amount_check', sql`${t.minAmount} >= 0`),
  ],
).enableRLS()

/** Dấu duyệt của mọi menu: mỗi bước của một đơn là một dòng. */
export const recordApprovals = pgTable(
  'record_approvals',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** Chung cho mọi bước của một lần gửi. */
    requestId: uuid('request_id').notNull().defaultRandom(),
    /** Đơn nội bộ: các bước sau vẫn áp đúng điều kiện. */
    internal: boolean('internal').notNull().default(false),
    tableKey: text('table_key').notNull(),
    actionKey: text('action_key').notNull(),
    effectType: text('effect_type').$type<WorkflowEffect>().notNull(),
    /** `null` khi đơn kiểu `enter_table` chưa được ghi vào bảng đích. */
    recordId: uuid('record_id'),
    facilityId: uuid('facility_id'),
    amount: bigint('amount', { mode: 'number' }),
    ruleId: uuid('rule_id').references(() => workflowRules.id, { onDelete: 'set null' }),
    stepOrder: integer('step_order').notNull(),
    stepName: text('step_name').notNull(),
    title: text('title').notNull(),
    code: text('code').notNull().default(''),
    summary: jsonb('summary').$type<{ label: string; value: string }[]>().notNull().default([]),
    payload: jsonb('payload').$type<Record<string, unknown>>(),
    status: text('status').$type<ApprovalStatusValue>().notNull().default('pending'),
    requesterId: uuid('requester_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    decidedBy: uuid('decided_by'),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    rejectReason: text('reject_reason'),
    telegramMessages: jsonb('telegram_messages').$type<WorkflowMessage[]>().notNull().default([]),
  },
  (t) => [
    index('record_approvals_record_idx').on(t.tableKey, t.recordId),
    index('record_approvals_request_idx').on(t.requestId),
    index('record_approvals_status_idx').on(t.status, t.createdAt),
    uniqueIndex('record_approvals_one_pending_idx')
      .on(t.tableKey, t.actionKey, t.recordId)
      .where(sql`${t.status} = 'pending' and ${t.recordId} is not null`),
    check('record_approvals_status_check', sql`${t.status} in ('pending','approved','rejected','cancelled')`),
  ],
).enableRLS()
