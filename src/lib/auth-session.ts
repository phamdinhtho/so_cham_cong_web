/**
 * `temp_token` giữa 2 bước đăng nhập thiết bị lạ: `/login` (nhận temp_token)
 * → `/verify-device` (đổi nó lấy cookie session).
 *
 * Dùng `sessionStorage` chứ không query param: temp_token đổi được ra session,
 * để nó trong URL là lọt vào history/log/referrer. Cũng không dùng cookie vì
 * server không cần đọc giá trị này — chỉ 2 trang phía client trao nhau, và tự
 * mất khi đóng tab.
 */
export const DEVICE_VERIFICATION_STORAGE_KEY = 'scc-device-verification'

/**
 * Nhánh duyệt-qua-app của `POST /auth/login` —
 * `../../../specs/login_approval_via_app/design.api.md` REQ-1.
 *
 * Chỉ có khi client gửi `supports_login_approval: true` **và** tài khoản có app đủ điều
 * kiện. Vắng ⇒ lượt này đi đường OTP email như trước.
 */
export interface LoginApprovalHandoff {
  request_id: string
  /** Mã đối chiếu 4 chữ số — hiện trên web để mắt người so với app. */
  verify_code: string
  expires_at: string
  /** Nhịp hỏi lại do SERVER quyết. Không hardcode ở client. */
  poll_after_seconds: number
}

export interface DeviceVerificationHandoff {
  temp_token: string
  masked_email: string | null
  /** Vắng = nhánh OTP email (mọi handoff ghi trước 2026-09-07 đều vắng). */
  approval?: LoginApprovalHandoff | null
}

function readFromStorage(): DeviceVerificationHandoff | null {
  try {
    const raw = sessionStorage.getItem(DEVICE_VERIFICATION_STORAGE_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      typeof (parsed as DeviceVerificationHandoff).temp_token === 'string'
    ) {
      return parsed as DeviceVerificationHandoff
    }
    return null
  } catch {
    return null
  }
}

export function writeDeviceVerificationHandoff(handoff: DeviceVerificationHandoff): void {
  try {
    sessionStorage.setItem(DEVICE_VERIFICATION_STORAGE_KEY, JSON.stringify(handoff))
    snapshot = handoff
  } catch {
    /* Safari private mode */
  }
}

/**
 * Snapshot cache cho `useSyncExternalStore`.
 *
 * BẮT BUỘC phải cache: `getSnapshot` mà trả về object MỚI mỗi lần gọi sẽ làm
 * React re-render vô hạn (nó so sánh bằng `Object.is`). `undefined` = chưa đọc
 * lần nào.
 */
let snapshot: DeviceVerificationHandoff | null | undefined

/** Không bao giờ đổi trong 1 lượt xem trang → subscribe là no-op. */
export function subscribeDeviceVerification(): () => void {
  return () => {}
}

export function getDeviceVerificationSnapshot(): DeviceVerificationHandoff | null {
  if (snapshot === undefined) snapshot = readFromStorage()
  return snapshot
}

/**
 * Snapshot phía server: luôn `null` vì server không có `sessionStorage`. React
 * dùng giá trị này lúc SSR + hydrate nên không lệch hydration, rồi tự re-render
 * bằng snapshot phía client.
 */
export function getServerDeviceVerificationSnapshot(): DeviceVerificationHandoff | null {
  return null
}

export function clearDeviceVerificationHandoff(): void {
  snapshot = null
  try {
    sessionStorage.removeItem(DEVICE_VERIFICATION_STORAGE_KEY)
  } catch {
    /* Safari private mode */
  }
}
