import { toast } from 'sonner'

/** Kết quả là "đã gửi duyệt" thì báo nhẹ nhàng và trả `true`: nơi gọi đóng hộp thoại như khi xong. */
export function approvalSent(r: { ok: boolean; error?: string; sent?: boolean }): boolean {
  if (r.ok || !r.sent) return false
  toast.info(r.error, { duration: 8000 })
  return true
}
