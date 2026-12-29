// Cổng phía server của module platform: chỉ những gì nơi ngoài module đang dùng.
export { getAccessContext, getRealAccessContext, getSandboxContext, loadAccessContext } from './server/session'
export { isActiveUser } from './server/load-context'
export { resolveSandbox } from './server/sandbox/resolve'
export { effectiveCodes, roleRules, userRules } from './server/effective-codes'
export { assertNotSandbox } from './server/sandbox/guards'
export { xrayKey, xrayStore, type XrayEntry } from './server/sandbox/xray'
export {
  SANDBOX_COOKIE,
  SANDBOX_MAX_AGE_SEC,
  encodeSandboxCookie,
  parseSandboxCookie,
  type SandboxCookie,
} from './server/sandbox/state'
export {
  recordAudit,
  recordAuditBatch,
  listAuditLogs,
  listAuditUsers,
  listEntityAuditLogs,
  listTelegramDeliveries,
  type RecordAuditHistoryItem,
} from './server/audit'
export { fileAccessPermission, registerOwnerResolver, registerExportOwnerResolver } from './server/files/owners'
export {
  countPendingContractFiles,
  deleteFile,
  getDownloadInfo,
  getDownloadUrl,
  listFiles,
  purgeOwnerFiles,
} from './server/files/service'
export {
  registerReminderProvider,
  collectExtraReminders,
  type ExtraReminder,
  type ExtraReminderItem,
} from './server/reminders'
export { getSettings, readAppSetting, writeAppSetting, type Settings } from './server/settings/service'
export { bankAccountSchema } from './server/settings/schemas'
export { getStorage, type StorageAdapter } from './server/storage'
export { readTelegramPhotos, telegramPhotoCaption, TELEGRAM_MAX_PHOTOS } from './server/telegram-photos'
export { sendPrivateTelegram } from './server/telegram-private'
export { NOTIFICATION_PAGE_LIMIT } from './domain/notifications'
export {
  countUnreadNotifications,
  emitNotification,
  listNotifications,
  notificationScope,
  pruneNotifications,
  type NotificationInput,
} from './server/notifications/service'
export { registerDeactivationHandler, runDeactivationHandlers, type AfterDeactivate } from './server/deactivation'
export { RequirePermission } from './server/require-permission'
export {
  findUserByTelegramId,
  getUserTelegramId,
  syncTelegramUsername,
  linkTelegramAccount,
  unlinkTelegramAccount,
  type TelegramProfileMatch,
  type LinkTelegramResult,
} from './server/telegram'
export { listShareDestinations, shareRecordToTelegram } from './server/telegram/share'
export {
  claimScheduledRule,
  deleteNotificationRule,
  deleteTelegramGroup,
  editTelegramMessage,
  sendTelegramPhotos,
  type TelegramPhoto,
  findTelegramGroup,
  getTelegramBotUsername,
  listActiveScheduledRules,
  getMemberTemplate,
  listEnabledEventTypes,
  listNotificationRules,
  listTelegramGroups,
  listTelegramRecipients,
  markScheduledRuleResult,
  migrateTelegramChat,
  renameTelegramDestinations,
  saveMemberTemplate,
  saveNotificationRule,
  sendTelegramGroupMessage,
  sendTestGroupMessage,
  sendToRuleTargets,
  toggleNotificationRule,
  upsertTelegramGroup,
  upsertTelegramGroupFromWebhook,
  type TelegramGroupRow,
  type TelegramNotificationRuleRow,
  type TelegramRecipient,
} from './server/telegram-notifications'
export { dispatchNotification, dispatchRuleNotification, dispatchTelegramEvent } from './server/notifications/dispatch'
export {
  devTableNames,
  devTableSchema,
  readDevTable,
  insertDevRow,
  updateDevRow,
  deleteDevRow,
} from './server/dev-tables/service'
export {
  registerWorkflowHandler,
  workflowHandler,
  type ApprovalRow as WorkflowApprovalRow,
  type RequestExtras,
  type WorkflowNotice,
} from './server/workflows/registry'
export {
  assertWorkflowUnlocked,
  cancelApproval,
  decideApproval,
  submitApproval,
  type SubmitInput,
  canDecideRow,
  decideRecord,
  pendingApproval,
  withdrawRecord,
  recordGates,
  recordApproverIds,
  recordDecided,
  recordStates,
  pendingSteps,
  reannounceStep,
  reviseApproval,
} from './server/workflows/service'
export {
  assertNoWorkflow,
  requireEntry,
  approverFilter,
  needsWorkflow,
  requireApprover,
  waitingStep,
  requireWorkflow,
} from './server/workflows/gate'
export { announceWorkflowStep, replaceStepMessages, WORKFLOW_CALLBACK_PREFIX } from './server/workflows/telegram'
export { telegramWorkflowCallback, telegramWorkflowReply } from './server/workflows/webhook'
export {
  getWorkflowRequest,
  listWorkflowRequests,
  recordSteps,
  type WorkflowRequest,
  type WorkflowStep,
} from './server/workflows/feed'
export { roleGrants } from './server/effective-codes'
export { deleteWorkflowRule, getWorkflowAdmin, saveWorkflowRule, type WorkflowAdmin } from './server/workflows/admin'
