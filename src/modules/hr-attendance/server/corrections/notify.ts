import { eq } from 'drizzle-orm'
import { hrEmployees } from '@/db'
import type { DB } from '@/db/client'
import type { AccessContext } from '@/domain/access'
import { formatDateVN } from '@/domain/dates'
import { renderTelegramTemplate, TELEGRAM_EVENT_META } from '@/lib/telegram/notifications'
import { readTelegramPhotos, telegramPhotoCaption } from '@/modules/platform'
import { CORRECTION_KIND_LABELS, CORRECTION_OWNER, dayTimesText, requestedTimesText } from '../../domain/correction'
import { getCorrectionNotice } from './notice'
import type { CorrectionRow } from './service'

const EVENT = 'attendance_request'

async function variablesOf(db: DB, row: CorrectionRow) {
  const [employee] = await db
    .select({ name: hrEmployees.fullName })
    .from(hrEmployees)
    .where(eq(hrEmployees.id, row.employeeId))
  return {
    nhan_vien: employee?.name ?? '',
    loai: CORRECTION_KIND_LABELS[row.kind],
    ngay_gio_sai: dayTimesText(row.wrongDay, row.oldStart, row.oldEnd),
    ngay_gio_dung: requestedTimesText(row.kind, row.day, row.actualStart, row.actualEnd),
    ca: row.shiftLabel,
    ly_do: row.reason,
  }
}

/** Nội dung đơn trên quy trình duyệt. */
export async function approvalOf(db: DB, row: CorrectionRow) {
  const v = await variablesOf(db, row)
  return {
    tableKey: 'hr_timesheet',
    actionKey: 'correction',
    recordId: row.id,
    title: `${v.nhan_vien}, ngày ${formatDateVN(row.day)}`,
    summary: [
      { label: 'Loại', value: v.loai },
      { label: 'Đang ghi', value: v.ngay_gio_sai },
      { label: 'Đề nghị', value: v.ngay_gio_dung },
      { label: 'Ca', value: v.ca },
      { label: 'Lý do', value: v.ly_do },
    ].filter((s) => s.value),
  }
}

/** Tin chờ duyệt theo mẫu đặt trong Cài đặt, kèm ảnh người gửi đính. */
export async function correctionNotice(db: DB, row: CorrectionRow, actor: AccessContext | null) {
  const variables = await variablesOf(db, row)
  const { template } = await getCorrectionNotice(db)
  const text = renderTelegramTemplate(template.trim() || TELEGRAM_EVENT_META[EVENT].defaultTemplate, variables)
  const { photos, extra } = actor
    ? await readTelegramPhotos(db, actor, CORRECTION_OWNER, row.id)
    : { photos: [], extra: 0 }
  return {
    text,
    photos,
    photoCaption: telegramPhotoCaption(`Ảnh kèm yêu cầu sửa chấm công của ${variables.nhan_vien}`, extra),
    event: { eventType: EVENT, variables },
  } as const
}
