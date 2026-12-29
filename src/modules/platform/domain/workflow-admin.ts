import { z } from 'zod'
import { validTelegramTags, WORKFLOW_TEMPLATE_MAX } from '@/domain/telegram-template'

const ids = z.array(z.uuid()).default([])

export const workflowRuleInput = z.object({
  id: z.uuid().optional(),
  tableKey: z.string().min(1, 'Chọn nút cần duyệt'),
  actionKey: z.string().min(1, 'Chọn nút cần duyệt'),
  stepOrder: z.number().int().min(1).max(3),
  stepName: z.string().trim().min(1, 'Nhập tên bước').max(60, 'Tên bước tối đa 60 ký tự'),
  enabled: z.boolean(),
  minAmount: z.number().int().min(0, 'Mức tiền không được âm'),
  facilityIds: ids,
  onlyNonInternal: z.boolean(),
  bypassForApprovers: z.boolean(),
  approverRoleIds: ids,
  approverUserIds: ids,
  notifyApprovers: z.boolean(),
  notifyNextActor: z.boolean(),
  telegramGroupId: z.uuid().nullable(),
  telegramTemplate: z
    .string()
    .max(WORKFLOW_TEMPLATE_MAX, `Mẫu tin tối đa ${WORKFLOW_TEMPLATE_MAX} ký tự`)
    .refine(validTelegramTags, 'Mẫu tin chỉ dùng được thẻ <b>, <i>, <u>, và thẻ mở phải có thẻ đóng'),
})

export type WorkflowRuleInput = z.infer<typeof workflowRuleInput>

export const emptyWorkflowRule = (tableKey: string, actionKey: string, stepOrder: number): WorkflowRuleInput => ({
  tableKey,
  actionKey,
  stepOrder,
  stepName: '',
  enabled: true,
  minAmount: 0,
  facilityIds: [],
  onlyNonInternal: false,
  bypassForApprovers: false,
  approverRoleIds: [],
  approverUserIds: [],
  notifyApprovers: true,
  notifyNextActor: false,
  telegramGroupId: null,
  telegramTemplate: '',
})
