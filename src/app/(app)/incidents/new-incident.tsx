import { notFound } from 'next/navigation'
import { db } from '@/db/client'
import { assertCan, canView } from '@/domain/access'
import { listContacts } from '@/modules/contacts'
import { IncidentForm } from '@/modules/leasing/ui'
import { listAssignees, getRoomDetail } from '@/modules/leasing'
import { getAsset } from '@/modules/assets'
import { getAccessContext } from '@/modules/platform'
import { listFacilities, listRooms } from '@/modules/facilities'

export type NewIncidentSP = { room?: string; asset?: string }

/** Nội dung trang báo sự cố; dùng cho cả trang đầy đủ lẫn popup. */
export async function NewIncident({ sp, showHeading = true }: { sp: NewIncidentSP; showHeading?: boolean }) {
  const { room, asset } = sp
  const ctx = await getAccessContext()
  try {
    assertCan(ctx, 'incidents')
  } catch {
    notFound()
  }
  const [facilities, rooms, found] = await Promise.all([
    listFacilities(db, ctx),
    listRooms(db, ctx, {}),
    // Chỉ đọc đúng tài sản được mở sẵn; danh sách tài sản và sự cố cũ form tự tải khi bấm chọn.
    asset ? getAsset(db, ctx, asset).catch(() => undefined) : undefined,
  ])
  const contactOptions = canView(ctx, 'contacts')
    ? (await listContacts(db, ctx, {})).map((c) => ({ id: c.id, name: c.name, phone: c.phone, group: c.group }))
    : null
  const roomFacility = room ? (await getRoomDetail(db, ctx, room).catch(() => null))?.room.facilityId : undefined
  const preAsset =
    found && found.status !== 'disposed'
      ? {
          id: found.id,
          code: found.code,
          name: found.name,
          category: found.category,
          facilityId: found.facilityId,
          roomId: found.locationKind === 'room' ? found.locationId : null,
        }
      : undefined
  const initialRoom = room ?? preAsset?.roomId ?? undefined
  // Người chọn được làm thực hiện hoặc theo dõi, theo từng cơ sở
  const people = Object.fromEntries(
    await Promise.all(facilities.map(async (f) => [f.id, await listAssignees(db, ctx, f.id).catch(() => [])] as const)),
  )
  return (
    <div className="space-y-4">
      {showHeading && <h1 className="text-xl font-semibold">Báo sự cố</h1>}
      <IncidentForm
        facilities={facilities.map((f) => ({ id: f.id, name: f.name, commonLocations: f.commonLocations }))}
        rooms={rooms.map((r) => ({ id: r.id, code: r.code, facilityId: r.facilityId }))}
        peopleByFacility={people}
        currentUserId={ctx.userId}
        contactOptions={contactOptions}
        initial={{
          facilityId: roomFacility ?? preAsset?.facilityId,
          roomId: initialRoom,
          asset: preAsset,
        }}
      />
    </div>
  )
}
