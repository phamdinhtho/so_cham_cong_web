/**
 * O6b (`org_device_binding` REQ-3) — định danh "thiết bị" của trình duyệt:
 * UUID bền trong `localStorage`, sinh lần đầu dùng. Xoá localStorage = máy
 * "mới" → lần chấm sau thành chờ duyệt; chấp nhận (web spoofing dễ hơn app,
 * lớp này chỉ nâng giá gian lận — người duyệt vẫn là chốt cuối).
 */

const KEY = 'scc-device-id'

export function getWebDeviceId(): string {
  if (typeof window === 'undefined') return ''
  let id = window.localStorage.getItem(KEY)
  if (!id) {
    id = crypto.randomUUID()
    window.localStorage.setItem(KEY, id)
  }
  return id
}
