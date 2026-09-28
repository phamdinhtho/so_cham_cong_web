/**
 * Phần THUẦN của đăng nhập web bằng quét mã QR (`LoginQrPanel`) —
 * `../../../specs/login_approval_via_app/design.web.md` mục "Đợt QR".
 *
 * Tách khỏi component để test được: repo không có test render React, nên mọi luật quyết định
 * (phase kế tiếp, khi nào tự làm mới mã, đồng hồ đếm ngược) nằm ở đây.
 */

export type QrPhase = 'creating' | 'pending' | 'scanned' | 'approved' | 'denied' | 'expired' | 'disabled'

/** Trạng thái backend trả ở `POST /qr-logins/status`. */
export type QrServerStatus = 'pending' | 'scanned' | 'approved' | 'denied' | 'expired'

/**
 * Số lần tự làm mới tối đa sau mã đầu: mã đầu + 4 lần = 5 mã × 2 phút ≈ 10 phút. Sau đó dừng ở
 * nút "Tạo mã mới": trang bị bỏ quên không được tạo mã vô hạn (mỗi mã là một hàng DB và ăn hạn mức
 * 60 mã/15 phút/IP), và người đã rời đi ~10 phút thì việc bấm nút là tín hiệu "tôi quay lại rồi".
 */
export const MAX_AUTO_REFRESHES = 4

export interface PhaseDecision {
  phase: QrPhase
  /** Có hẹn lượt poll kế tiếp không. `approved` dừng vì việc tiếp theo là `claim`, không phải hỏi lại. */
  keepPolling: boolean
}

/**
 * Trạng thái server → phase của màn hình.
 *
 * 🔴 `scanned` **không** dừng vòng poll (khác `LoginApprovalWait`, chỉ có `pending` rồi tới trạng thái cuối):
 * người dùng đã quét nhưng chưa bấm Xác nhận, web vẫn phải chờ.
 */
export function pickPhaseFromStatus(status: QrServerStatus): PhaseDecision {
  switch (status) {
    case 'pending':
      return { phase: 'pending', keepPolling: true }
    case 'scanned':
      return { phase: 'scanned', keepPolling: true }
    case 'approved':
      return { phase: 'approved', keepPolling: false }
    case 'denied':
      return { phase: 'denied', keepPolling: false }
    case 'expired':
      return { phase: 'expired', keepPolling: false }
  }
}

export interface AutoRefreshInput {
  phase: QrPhase
  /** Số lần đã tự làm mới kể từ lần bấm tay gần nhất (bấm tay đặt lại về 0). */
  autoRefreshes: number
  /** `document.visibilityState === 'visible'`. */
  visible: boolean
}

/**
 * Có tự tạo mã mới không (REQ-12.1).
 *
 * Chỉ khi mã `expired`, tab đang hiện, và chưa chạm trần. Tab ẩn thì KHÔNG: người dùng không nhìn thấy
 * ảnh QR, làm mới chỉ tốn hạn mức. Quay lại tab mà mã đã chết → điều kiện này thành đúng và làm mới ngay.
 */
export function shouldAutoRefresh({ phase, autoRefreshes, visible }: AutoRefreshInput): boolean {
  return phase === 'expired' && visible && autoRefreshes < MAX_AUTO_REFRESHES
}

/** Số giây còn lại tới `expiresAt`, không bao giờ âm. `now` truyền vào (ms) để test không phụ thuộc đồng hồ. */
export function secondsLeft(expiresAt: string | Date, now: number): number {
  const target = expiresAt instanceof Date ? expiresAt.getTime() : new Date(expiresAt).getTime()
  if (Number.isNaN(target)) return 0
  return Math.max(0, Math.ceil((target - now) / 1000))
}
