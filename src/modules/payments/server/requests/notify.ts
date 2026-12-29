/**
 * Tin chờ duyệt, duyệt, từ chối đi qua Telegram chung của quy trình duyệt. Ở đây chỉ còn phần nội dung riêng của
 * phiếu chi và hai tin về tiền: Đã duyệt · Chờ chi và Đã chi (ứng lương gửi cùng hai sự kiện này).
 */
import { and, desc, eq, inArray } from 'drizzle-orm'
import { facilities, paymentRequestEvents, paymentRequests, userProfiles } from '@/db'
import type { DB } from '@/db/client'
import { NO_FACILITY, type AccessContext } from '@/domain/access'
import { formatVND } from '@/domain/money'
import { buildTelegramDeepLink } from '@/lib/telegram/inline'
import { renderTelegramTemplate, TELEGRAM_EVENT_META } from '@/lib/telegram/notifications'
import { getFinanceCashByRequest } from '@/modules/cashbook'
import {
  announceWorkflowStep,
  dispatchTelegramEvent,
  emitNotification,
  getTelegramBotUsername,
  getUserTelegramId,
  loadAccessContext,
  pendingApproval,
  readTelegramPhotos,
  sendTelegramGroupMessage,
  sendTelegramPhotos,
  telegramPhotoCaption,
  type WorkflowApprovalRow,
  type WorkflowNotice,
} from '@/modules/platform'
import {
  facilityIdsOf,
  groupLabels,
  isLump,
  noticeLines,
  PAID_METHOD_LABELS,
  PAID_RECEIPT_KIND,
  paidMethodOf,
  surchargeText,
} from '../../domain/payment-request'
import type { PaymentRequestRow } from './service'

/** Tin chỉ liệt kê chừng này khoản; còn lại xem trong phiếu. Không bao giờ gửi số tài khoản. */
const LISTED = 10

async function requestOf(db: DB, id: string) {
  const [row] = await db.select().from(paymentRequests).where(eq(paymentRequests.id, id))
  return row as PaymentRequestRow | undefined
}

async function variablesOf(db: DB, row: PaymentRequestRow, heading = '') {
  const ids = facilityIdsOf(row.data)
  const places = ids.length
    ? await db.select({ name: facilities.name }).from(facilities).where(inArray(facilities.id, ids))
    : []
  const [creator] = await db
    .select({ name: userProfiles.fullName })
    .from(userProfiles)
    .where(eq(userProfiles.id, row.createdBy))
  return {
    tieu_de_tin: heading,
    ma: row.code,
    noi_dung: row.title,
    loai: groupLabels(row.data.lines),
    co_so: places.map((p) => p.name).join(', ') || 'Không theo cơ sở',
    cac_khoan: [
      noticeLines(row.data.lines, LISTED, isLump(row.data)),
      row.data.surcharge ? `➕ ${surchargeText(row.data.surcharge, row.data.surchargeNote)}` : '',
      isLump(row.data) || row.data.surcharge ? `💰 Tổng: ${formatVND(row.amount)} ₫` : '',
    ]
      .filter(Boolean)
      .join('\n'),
    nguoi_nhan: row.payee,
    so_tien: `${formatVND(row.amount)} ₫`,
    nguoi_gui: creator?.name ?? '',
    ghi_chu: row.note,
  }
}

/** Phần riêng của tin chờ duyệt: biến từng khoản, người nhận, ghi chú và ảnh chứng từ. */
export async function pendingNotice(db: DB, approval: WorkflowApprovalRow): Promise<WorkflowNotice> {
  const row = await requestOf(db, approval.recordId!)
  if (!row) return {}
  const variables = await variablesOf(db, row)
  const sender = await loadAccessContext(db, row.createdBy)
  const media = sender ? await readTelegramPhotos(db, sender, 'payment_request', row.id) : { photos: [], extra: 0 }
  // `loai` để nguyên là tên mục như mọi nút; loại khoản của phiếu đi tên riêng.
  const { ma, noi_dung, loai, co_so, cac_khoan, nguoi_nhan, so_tien, nguoi_gui, ghi_chu } = variables
  return {
    variables: { ma, noi_dung, loai_khoan: loai, co_so, cac_khoan, nguoi_nhan, so_tien, nguoi_gui, ghi_chu },
    photos: media.photos,
    photoCaption: telegramPhotoCaption(`${row.code} · ${row.title}`, media.extra),
  }
}

type Media = Awaited<ReturnType<typeof readTelegramPhotos>>

/** Một tin về tiền: vào nhóm theo Thông báo tự động của sự kiện (phiếu nội bộ thì không) và nhắn riêng người gửi. */
async function sendMoneyNotice(
  db: DB,
  row: PaymentRequestRow,
  eventType: 'payment_approved' | 'payment_paid',
  variables: Record<string, string>,
  media: Media,
  caption: string,
  actorId: string,
) {
  const text = renderTelegramTemplate(TELEGRAM_EVENT_META[eventType].defaultTemplate, variables)
  const photoCaption = telegramPhotoCaption(caption, media.extra)
  const url = buildTelegramDeepLink(getTelegramBotUsername(), `pay_${row.id}`)
  const replyMarkup = { inline_keyboard: url ? [[{ text: 'Mở phiếu', url }]] : [] }
  // Trên web lọc theo mọi cơ sở của phiếu; phiếu chung chỉ có tổng thì chỉ người thấy mọi cơ sở.
  const places = facilityIdsOf(row.data)
  const web = {
    href: `/payments/${row.id}`,
    facilityIds: places.length || !isLump(row.data) ? places : [NO_FACILITY],
    internal: row.data.internal === true,
    sourceKey: `${eventType}:${row.id}`,
    actorId,
  }
  await dispatchTelegramEvent(db, {
    eventType,
    facilityId: row.facilityId,
    text,
    variables,
    replyMarkup,
    photos: media.photos,
    photoCaption,
    web,
    // Phiếu nội bộ không đăng vào nhóm.
    ...(row.data.internal ? { telegram: false as const } : {}),
  })
  await emitNotification(db, { ...web, eventType, text, recipientUserIds: [row.createdBy] })
  const chat = await getUserTelegramId(db, row.createdBy)
  if (!chat) return
  if (media.photos.length) await sendTelegramPhotos(chat, media.photos, { caption: photoCaption })
  await sendTelegramGroupMessage(db, chat, text, { replyMarkup, protectContent: true })
}

/** Phiếu vừa vào Chờ chi: duyệt xong bước cuối (`approvedByName`), hoặc không bước nào phải duyệt. */
export async function notifyPaymentApproved(
  db: DB,
  id: string,
  actor: AccessContext,
  approvedByName?: string,
): Promise<void> {
  const row = await requestOf(db, id)
  if (!row) return
  const variables = {
    ...(await variablesOf(db, row, 'ĐÃ DUYỆT · CHỜ CHI')),
    nguoi_duyet: approvedByName ?? 'Không cần duyệt',
  }
  // Ảnh đọc bằng quyền người lập, như tin chờ duyệt.
  const sender = await loadAccessContext(db, row.createdBy)
  const media = await readTelegramPhotos(db, sender ?? actor, 'payment_request', row.id)
  await sendMoneyNotice(db, row, 'payment_approved', variables, media, `${row.code} · ${row.title}`, actor.userId)
}

/** Phiếu vừa được xác nhận đã chi: chỉ kèm biên nhận người chi đính, người nhận tin đã xem chứng từ từ lúc chờ chi. */
export async function notifyPaymentPaid(db: DB, id: string, actor: AccessContext): Promise<void> {
  const row = await requestOf(db, id)
  if (!row) return
  const [cash, [paid]] = await Promise.all([
    getFinanceCashByRequest(db, [row.id]),
    db
      .select({ note: paymentRequestEvents.note })
      .from(paymentRequestEvents)
      .where(and(eq(paymentRequestEvents.requestId, row.id), eq(paymentRequestEvents.action, 'paid')))
      .orderBy(desc(paymentRequestEvents.createdAt))
      .limit(1),
  ])
  const base = await variablesOf(db, row, 'ĐÃ CHI')
  const variables = {
    ...base,
    hinh_thuc: PAID_METHOD_LABELS[paidMethodOf(cash.get(row.id) ?? 0, row.amount)],
    nguoi_chi: actor.fullName,
    ghi_chu: [base.ghi_chu, paid?.note].filter(Boolean).join('\n'),
  }
  const media = await readTelegramPhotos(
    db,
    actor,
    'payment_request',
    row.id,
    (file) => (file.meta as { kind?: string } | null)?.kind === PAID_RECEIPT_KIND,
  )
  await sendMoneyNotice(db, row, 'payment_paid', variables, media, `Biên nhận ${row.code} · ${row.title}`, actor.userId)
}

/** Lưu phiếu xong: còn bước chờ duyệt thì gửi tin duyệt, không thì báo Chờ chi. */
export async function announceSaved(db: DB, id: string, actor: AccessContext): Promise<void> {
  const waiting = await pendingApproval(db, 'payment_requests', 'pay', id)
  await (waiting ? announceWorkflowStep(db, waiting.id) : notifyPaymentApproved(db, id, actor))
}
