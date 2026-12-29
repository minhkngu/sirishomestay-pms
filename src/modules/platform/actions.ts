// Cổng server action của module platform (không có 'use server' ở file cổng).

export { listRecordAuditHistoryAction } from './server/audit-actions'
export { cancelWorkflowAction, decideWorkflowAction } from './server/workflows/actions'
export { deleteFileAction } from './server/files/actions'
export { markAllNotificationsReadAction, markNotificationReadAction } from './server/notifications/actions'
export { updateSettingsAction } from './server/settings/actions'
export {
  deleteTelegramGroupAction,
  deleteTelegramRuleAction,
  listTelegramShareDestinationsAction,
  saveTelegramGroupAction,
  saveMemberTemplateAction,
  saveTelegramRuleAction,
  shareRecordToTelegramAction,
  testTelegramGroupAction,
  toggleTelegramRuleAction,
} from './server/telegram/actions'
