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

/**
 * Phần API của Google Identity Services mà file này dùng — khai tối thiểu, không `any`.
 *
 * 🔴 **`prompt()` CỐ Ý không có trong khai báo này.** Đó là API One Tap, và dùng nó là
 * nguyên nhân gốc của bug nút treo (T20 — xem `docs/adr/004-google-identity-services.md`
 * § "Cập nhật 2026-08-03"). Bỏ nó khỏi type nghĩa là muốn quay lại One Tap thì **phải sửa
 * type trước**, tức phải đọc tới dòng này. Đừng thêm lại chỉ để "cho đủ".
 */
interface GoogleIdentityApi {
  accounts: {
    id: {
      initialize: (config: {
        client_id: string
        callback: (response: { credential?: string }) => void
        auto_select?: boolean
        ux_mode?: 'popup' | 'redirect'
      }) => void
      renderButton: (parent: HTMLElement, options: GoogleButtonOptions) => void
    }
  }
}

/**
 * `GsiButtonConfiguration` — tập giá trị hợp lệ lấy từ tài liệu chính thức của Google
 * (`developers.google.com/identity/gsi/web/reference/js-reference`, đọc 2026-08-03).
 * Chỉ `type` là bắt buộc.
 */
interface GoogleButtonOptions {
  type: 'standard' | 'icon'
  theme?: 'outline' | 'filled_blue' | 'filled_black' | 'outline_dark'
  size?: 'large' | 'medium' | 'small'
  shape?: 'rectangular' | 'pill' | 'circle' | 'square'
  locale?: string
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
 * Để **Google tự render** nút đăng nhập vào `parent`, và gọi `onCredential` với ID token
 * khi người dùng đăng nhập xong.
 *
 * Thay cho `getGoogleIdToken()` cũ (T20, 2026-08-03). Chẩn đoán đầy đủ:
 * `docs/adr/004-google-identity-services.md` § "Cập nhật 2026-08-03".
 *
 * ## 🔴 Vì sao KHÔNG trả `Promise<string | null>` như bản cũ
 *
 * Bản cũ hứa một điều Google **không** cung cấp: biết được lúc người dùng huỷ. Nó dựa vào
 * `isNotDisplayed()` — hàm FedCM **đã tắt**, và guide migration của Google nói thẳng
 * *"remove any code that depends on the display moment related methods"* mà **không** đưa
 * hàm thay thế (đọc 2026-08-03). Một Promise "sẽ settle khi huỷ" là lời hứa không giữ được,
 * và nó đã treo nút ở "Đang đăng nhập…" cho tới khi tải lại trang.
 *
 * 🟢 **Cách chữa không phải là tìm tín hiệu huỷ tốt hơn — mà là không cần tín hiệu đó nữa.**
 * Ở đây cú bấm thuộc về **nút của Google**, không phải nút của ta, nên **không có trạng thái
 * "đang chờ" nào được bật lúc bấm** ⇒ không có gì phải tắt khi người dùng đóng popup. Huỷ =
 * không có gì xảy ra, đúng REQ-5, và **không thể treo**.
 *
 * ⚠️ Hệ quả phải chấp nhận: `QuickLogin` **chỉ** bật "Đang đăng nhập…" sau khi ID token đã
 * về (tức trong lúc gọi `POST /bff/auth/google`). Khoảng thời gian popup Google đang mở thì
 * giao diện đứng yên ở Idle. Đó là **cố ý** — xem ghi chú ở `QuickLogin.tsx`.
 *
 * ⚠️ **Đừng dùng `click_listener` để bật "đang chờ".** Nó có thật trong
 * `GsiButtonConfiguration`, và dùng nó sẽ dựng lại **đúng cái bug vừa sửa**: bật cờ lúc bấm
 * rồi chờ một tín hiệu huỷ không tồn tại để tắt.
 *
 * 📌 Cũng **không** dựa vào `error_callback`: nó **không có** trong bảng `IdConfiguration`
 * của tài liệu chính thức (kiểm 2026-08-03). Thiết kế trên không cần tới nó.
 *
 * @param parent Phần tử Google render nút vào. Nội dung cũ bị xoá trước khi render.
 * @param onCredential Nhận ID token để gửi lên `POST /bff/auth/google`.
 * @param locale Mã ngôn ngữ cho nhãn/tooltip nút (`vi` / `en`).
 * @throws {SocialNotConfiguredError} khi thiếu `NEXT_PUBLIC_GOOGLE_CLIENT_ID`.
 */
export async function mountGoogleButton(
  parent: HTMLElement,
  onCredential: (idToken: string) => void,
  locale?: string,
): Promise<void> {
  if (!GOOGLE_CLIENT_ID) {
    // Chưa cấu hình phía web. Ném lỗi RIÊNG để `QuickLogin` xử lý y như mã
    // `SOCIAL_001` của backend (→ trạng thái "sắp ra mắt"), thay vì báo lỗi kỹ thuật.
    throw new SocialNotConfiguredError('google')
  }

  await loadGoogleIdentityServices()
  const google = window.google
  if (!google?.accounts?.id) throw new Error('GSI unavailable after load')

  google.accounts.id.initialize({
    client_id: GOOGLE_CLIENT_ID,
    callback: (response) => {
      // Không có `credential` thì không có gì để gửi lên — im lặng, đúng REQ-5.
      if (response.credential) onCredential(response.credential)
    },
    // ⚠️ `auto_select: false` là bắt buộc theo ADR 004: tự chọn tài khoản sẽ đăng nhập
    // người dùng mà họ không hề bấm gì.
    auto_select: false,
    // Popup, **không** redirect — `design.web.md` chốt "Google chạy hoàn toàn trong /login".
    ux_mode: 'popup',
  })

  // Idempotent. `QuickLogin` mount lại khi đổi ngôn ngữ hoặc back/forward; không dọn thì
  // `renderButton` **xếp thêm** một nút nữa bên dưới nút cũ chứ không thay thế.
  parent.replaceChildren()

  google.accounts.id.renderButton(parent, {
    type: 'icon',
    shape: 'square',
    // ⚠️ Nút này KHÔNG hiển thị (từ 2026-08-04): `QuickLogin` phóng to nó trong suốt phủ
    // cả ô để lấy vùng bấm — xem `.googleHit` trong `QuickLogin.module.css`. Nên `theme`
    // không còn là quyết định thị giác; giữ `outline` chỉ vì cần MỘT giá trị ổn định.
    theme: 'outline',
    // `large` = 40px. Kích thước gốc này là ĐẦU VÀO của phép `scale(6)` bên CSS
    // (40 × 6 = 240px, phủ mọi bề ngang ô hiện có ~118-127px) — đổi size thì phải
    // tính lại hệ số scale, đừng đổi một mình.
    size: 'large',
    ...(locale ? { locale } : {}),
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
