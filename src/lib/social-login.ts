/**
 * Lấy ID token Google phía client + dựng URL redirect Zalo.
 *
 * Contract: `specs/social_login/design.web.md`. Quyết định nạp script bên thứ ba:
 * `docs/adr/004-google-identity-services.md`.
 *
 * ⚠️ File này chỉ chạy phía **client** (`QuickLogin` là Client Component). Không import
 * vào Server Component — nó chạm `window`/`document`.
 */

const GSI_SRC = 'https://accounts.google.com/gsi/client'
const GSI_SCRIPT_ID = 'google-identity-services'

/** Rỗng = tính năng tắt → nút hiện "sắp ra mắt" (REQ-12.1), không báo lỗi. */
export const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? ''
export const ZALO_APP_ID = process.env.NEXT_PUBLIC_ZALO_APP_ID ?? ''

/** Phần API của Google Identity Services mà file này dùng — khai tối thiểu, không `any`. */
interface GoogleIdentityApi {
  accounts: {
    oauth2: {
      initTokenClient: unknown
    }
    id: {
      initialize: (config: {
        client_id: string
        callback: (response: { credential?: string }) => void
        auto_select?: boolean
        cancel_on_tap_outside?: boolean
      }) => void
      prompt: (listener?: (notification: PromptNotification) => void) => void
      cancel: () => void
    }
  }
}

interface PromptNotification {
  isNotDisplayed: () => boolean
  isSkippedMoment: () => boolean
  isDismissedMoment: () => boolean
  getNotDisplayedReason?: () => string
  getSkippedReason?: () => string
  getDismissedReason?: () => string
}

declare global {
  interface Window {
    google?: GoogleIdentityApi
  }
}

/**
 * Nạp script GSI **một lần**.
 *
 * ⚠️ Idempotent là yêu cầu thật, không phải cẩn thận thừa: `QuickLogin` mount lại khi đổi
 * ngôn ngữ hoặc back/forward, và chèn thẻ `<script>` thứ hai sẽ khiến GSI khởi tạo lại và
 * callback bị gọi nhiều lần cho một lần đăng nhập.
 *
 * Cache cả Promise (không chỉ cờ boolean): hai lần bấm nhanh liên tiếp trước khi script tải
 * xong phải cùng chờ MỘT lần nạp, không tạo hai thẻ.
 */
let gsiPromise: Promise<void> | null = null

function loadGoogleIdentityServices(): Promise<void> {
  if (typeof window === 'undefined') return Promise.reject(new Error('not in browser'))
  if (window.google?.accounts?.id) return Promise.resolve()
  if (gsiPromise) return gsiPromise

  gsiPromise = new Promise<void>((resolve, reject) => {
    const existing = document.getElementById(GSI_SCRIPT_ID) as HTMLScriptElement | null
    if (existing) {
      existing.addEventListener('load', () => resolve())
      existing.addEventListener('error', () => reject(new Error('GSI failed to load')))
      return
    }

    const script = document.createElement('script')
    script.id = GSI_SCRIPT_ID
    script.src = GSI_SRC
    script.async = true
    script.defer = true
    script.onload = () => resolve()
    script.onerror = () => {
      // Nạp lỗi (mất mạng, bị chặn bởi extension/CSP) → cho phép thử lại lần sau.
      gsiPromise = null
      reject(new Error('GSI failed to load'))
    }
    document.head.appendChild(script)
  })

  return gsiPromise
}

/**
 * Mở hộp thoại chọn tài khoản Google và trả về **ID token**.
 *
 * @returns ID token, hoặc `null` khi người dùng **huỷ** — huỷ KHÔNG phải lỗi (REQ-5).
 *
 * ⚠️ **Không đặt timeout rồi báo lỗi.** Người dùng mở hộp thoại xong đi làm việc khác là ca
 * bình thường; báo lỗi lúc đó là báo sai. Hàm này resolve khi Google gọi callback hoặc khi
 * Google báo hộp thoại bị đóng/không hiện được.
 */
export async function getGoogleIdToken(): Promise<string | null> {
  if (!GOOGLE_CLIENT_ID) {
    // Chưa cấu hình phía web. Ném lỗi RIÊNG để `QuickLogin` xử lý y như mã
    // `SOCIAL_001` của backend (→ trạng thái "sắp ra mắt"), thay vì báo lỗi kỹ thuật.
    throw new SocialNotConfiguredError('google')
  }

  await loadGoogleIdentityServices()
  const google = window.google
  if (!google?.accounts?.id) throw new Error('GSI unavailable after load')

  return new Promise<string | null>((resolve) => {
    let settled = false
    const finish = (value: string | null) => {
      if (settled) return
      settled = true
      resolve(value)
    }

    google.accounts.id.initialize({
      client_id: GOOGLE_CLIENT_ID,
      callback: (response) => finish(response.credential ?? null),
      // ⚠️ `auto_select: false` là bắt buộc theo ADR 004: One Tap tự chọn tài khoản sẽ
      // đăng nhập người dùng mà họ không hề bấm gì.
      auto_select: false,
      cancel_on_tap_outside: true,
    })

    google.accounts.id.prompt((notification) => {
      // Hộp thoại không hiện được hoặc bị người dùng bỏ qua/đóng → coi là HUỶ, không lỗi.
      if (
        notification.isNotDisplayed() ||
        notification.isSkippedMoment() ||
        notification.isDismissedMoment()
      ) {
        finish(null)
      }
    })
  })
}

/**
 * URL để redirect sang Zalo (REQ-11).
 *
 * Web **không** đổi `code` sang access token — việc đó cần `ZALO_APP_SECRET` và nằm ở
 * backend (`POST /auth/zalo/callback`). Xem `design.web.md` § "Zalo trên web".
 */
export function buildZaloAuthUrl(redirectUri: string, state: string): string {
  if (!ZALO_APP_ID) throw new SocialNotConfiguredError('zalo')

  const params = new URLSearchParams({
    app_id: ZALO_APP_ID,
    redirect_uri: redirectUri,
    state,
  })
  return `https://oauth.zaloapp.com/v4/permission?${params.toString()}`
}

/**
 * Nhà cung cấp chưa được cấu hình **phía web** (thiếu biến `NEXT_PUBLIC_*`).
 *
 * Tách thành lớp lỗi riêng để `QuickLogin` xử lý giống hệt mã `SOCIAL_001`/`SOCIAL_002` của
 * backend: hiện nút ở trạng thái "sắp ra mắt" (REQ-12.1), **không** báo lỗi kỹ thuật cho
 * người dùng — với họ, "chưa bật" và "chưa bật" là một, dù thiếu env ở web hay ở backend.
 */
export class SocialNotConfiguredError extends Error {
  constructor(public readonly provider: 'google' | 'zalo') {
    super(`${provider} sign-in is not configured on the web app`)
    this.name = 'SocialNotConfiguredError'
  }
}
