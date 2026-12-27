'use server'

import '@/modules/registrations'

import { db } from '@/db/client'
import { assertCanView } from '@/domain/access'
import { INCIDENT_STATUS_LABELS } from '@/domain/incident-labels'
import { toActionResult } from '@/lib/action-result'
import { listContactLinks } from '@/modules/contacts'
import { listIncidentMembers, listIncidents } from '@/modules/leasing'
import { getAccessContext } from '@/modules/platform'
import { listCashLinkHistory } from '@/modules/short-term'

/** Sự cố có thể gắn vào khoản chi Sửa chữa, kèm các lần đã chi; chỉ tải khi mở hộp ghi chi. */
export async function loadCashIncidentsAction() {
  const ctx = await getAccessContext()
  return toActionResult(async () => {
    assertCanView(ctx, 'short_term_cash')
    const rows = await listIncidents(db, ctx, {})
    const ids = rows.map((i) => i.id)
    const [contacts, members, history] = await Promise.all([
      listContactLinks(db, 'incident', ids),
      listIncidentMembers(db, ids),
      listCashLinkHistory(db, ctx, { incidentIds: ids, assetIds: [] }),
    ])
    return {
      history,
      incidents: rows.map((i) => ({
        id: i.id,
        title: i.title,
        facilityId: i.facilityId,
        roomId: i.roomId,
        assigneeIds: members.get(i.id)?.assignee ?? [],
        status: INCIDENT_STATUS_LABELS[i.status],
        contacts: (contacts.get(i.id) ?? []).map((c) => ({ id: c.id, name: c.name })),
      })),
    }
  })
}
