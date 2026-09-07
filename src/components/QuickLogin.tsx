'use client'

import { useLocale, useTranslations } from 'next-intl'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ButtonSpinner } from '@/components/Spinner'
import { useRouter } from '@/i18n/navigation'
import { apiErrorCode } from '@/lib/api-errors'
import { http } from '@/lib/http'
import {
  buildZaloAuthUrl,
  GOOGLE_CLIENT_ID,
  mountGoogleButton,
  SocialNotConfiguredError,
  ZALO_APP_ID,
} from '@/lib/social-login'
import { FacebookMark, GoogleMark, ZaloMark } from './BrandMarks'
import { IconClock } from './icons'
import s from './QuickLogin.module.css'

/**
 * Hàng đăng nhập nhanh Google / Zalo / Facebook ở trang đăng nhập.
 *
 * Contract: `specs/social_login/design.web.md` (REQ-10 → REQ-12.1).
 * Quyết định nạp Google Identity Services: `docs/adr/004-google-identity-services.md`.
 *
 * ## Trạng thái từng nút
 *
 * - **Google/Zalo**: gọi API thật khi đã cấu hình. Chưa cấu hình (thiếu `NEXT_PUBLIC_*` ở
 *   web, hoặc backend trả `SOCIAL_001`/`SOCIAL_002`) → tự về trạng thái "sắp ra mắt"
 *   (REQ-12.1), **không** báo lỗi kỹ thuật.
 * - **Facebook**: luôn "sắp ra mắt" — backend chưa có `/auth/facebook` (REQ-9).
 *
 * ## 🔴 Ô Google KHÔNG phải `<button>` của ta (T20, 2026-08-03 · overlay 2026-08-04)
 *
 * Khi Google đã cấu hình, phần tử bấm thật của ô đầu tiên là **nút do Google render trong
 * iframe** (`mountGoogleButton`). Trước đó ta dùng nút của mình + One Tap `prompt()`, và nút
 * **treo vĩnh viễn** ở "Đang đăng nhập…" khi hộp thoại không hiện được — FedCM đã tắt
 * `isNotDisplayed()`, đường thoát duy nhất của ca đó. Chi tiết:
 * `docs/adr/004-google-identity-services.md` § "Cập nhật 2026-08-03".
 *
 * **Từ 2026-08-04 ô này nhìn Y HỆT 2 ô kia**: lớp nhìn là chip + `GoogleMark` của ta, còn
 * nút thật của Google được phóng to **trong suốt** phủ cả ô (`.googleHit`) — bấm bất kỳ đâu
 * trong ô là bấm vào nút thật. Trước đó nút của Google hiển thị trần, vùng bấm chỉ là hình
 * vuông 32px giữa ô — chủ dự án báo khó bấm.
 *
 * ⚠️ **Đừng bọc nút của Google trong `<button>` của mình**: lồng hai phần tử bấm được là sai
 * a11y, và cú bấm trong iframe không đi qua handler của ta. Lớp bọc hiện tại là `<div>`
 * KHÔNG-phải-control (không role, không tabindex) — nó chỉ mang giao diện; control thật và
 * duy nhất vẫn là nút trong iframe.
 */

type Provider = 'google' | 'zalo' | 'facebook'

/** Tham số `state` của luồng OAuth Zalo — chống CSRF, đối chiếu khi quay lại. */
const ZALO_STATE_KEY = 'socc.zalo.oauth.state'

export function QuickLogin() {
  const t = useTranslations('auth.quickLogin')
  const tErrors = useTranslations('errors')
  const router = useRouter()
  const locale = useLocale()
  /** Ô để Google render nút vào. `null` khi Google đang ở trạng thái "sắp ra mắt". */
  const googleSlotRef = useRef<HTMLDivElement | null>(null)

  const [notice, setNotice] = useState<string | null>(null)
  /** Nhà cung cấp đang xử lý. Chỉ khoá ĐÚNG nút đó, không khoá cả 3 (REQ § UI States). */
  const [pending, setPending] = useState<Provider | null>(null)
  /**
   * Nhà cung cấp bị phát hiện chưa cấu hình **lúc chạy** (backend trả `SOCIAL_00x`).
   * Gộp với việc thiếu `NEXT_PUBLIC_*` để ra `isComingSoon` bên dưới.
   */
  const [notConfigured, setNotConfigured] = useState<Provider[]>([])

  const providers = [
    { key: 'google' as const, label: t('google'), Mark: GoogleMark },
    { key: 'zalo' as const, label: t('zalo'), Mark: ZaloMark },
    { key: 'facebook' as const, label: t('facebook'), Mark: FacebookMark },
  ]

  /**
   * Facebook luôn "sắp ra mắt" (REQ-9). Google/Zalo "sắp ra mắt" khi thiếu biến env phía
   * web, hoặc khi backend đã trả mã "chưa cấu hình".
   *
   * ⚠️ Với người dùng, "chưa bật ở web" và "chưa bật ở backend" là **một** — nên gộp lại,
   * không phân biệt trong UI.
   */
  const isComingSoon = useCallback(
    (p: Provider) => {
      if (p === 'facebook') return true
      if (notConfigured.includes(p)) return true
      if (p === 'google') return !GOOGLE_CLIENT_ID
      return !ZALO_APP_ID
    },
    [notConfigured],
  )

  const comingSoon = useCallback(
    (label: string) => setNotice(t('comingSoon', { provider: label })),
    [t],
  )

  /**
   * Xử lý lỗi chung cho cả 2 nhà cung cấp.
   *
   * ⚠️ `SOCIAL_001`/`SOCIAL_002` **không** phải lỗi để báo — chúng nghĩa là "chưa bật", nên
   * chuyển nút về trạng thái "sắp ra mắt" (REQ-12.1). Đây là lý do 2 mã đó tồn tại riêng
   * thay vì dùng chung `COMMON_003`: dựa vào HTTP 503 thì không phân biệt được với
   * "backend đang sập", và đoán sai sẽ **che mất sự cố**.
   */
  const handleError = useCallback(
    (provider: Provider, label: string, error: unknown) => {
      if (error instanceof SocialNotConfiguredError) {
        setNotConfigured((prev) => (prev.includes(provider) ? prev : [...prev, provider]))
        comingSoon(label)
        return
      }
      const code = apiErrorCode(error)
      if (code === 'SOCIAL_001' || code === 'SOCIAL_002') {
        setNotConfigured((prev) => (prev.includes(provider) ? prev : [...prev, provider]))
        comingSoon(label)
        return
      }
      // Tài khoản bị khoá — dùng copy đã có trong namespace `errors`.
      if (code === 'AUTH_004' || code === 'USER_005') {
        setNotice(tErrors(code))
        return
      }
      setNotice(t('failed', { provider: label }))
    },
    [comingSoon, t, tErrors],
  )

  /**
   * Vào `(app)` sau khi đăng nhập xong (REQ-12).
   *
   * 🔴 `router.refresh()` là BẮT BUỘC, không phải cho chắc: cookie session vừa được set,
   * nhưng Server Component của `(app)` sẽ đọc payload RSC đã cache và thấy "chưa đăng nhập"
   * → đẩy ngược về `/login` dù vừa đăng nhập thành công. Lỗi này đã gặp, xem `LoginForm`.
   */
  const goToApp = useCallback(() => {
    router.push('/overview')
    router.refresh()
  }, [router])

  const googleLabel = t('google')
  /** Google đã cấu hình ⇒ ô đầu do Google render. Ngược lại giữ nút "sắp ra mắt" của ta. */
  const googleReady = !isComingSoon('google')

  /**
   * Google đã trả ID token → đổi lấy session.
   *
   * 🔴 **Đây là chỗ DUY NHẤT bật "Đang đăng nhập…", và đó là cố ý.** Bản cũ bật cờ ngay lúc
   * người dùng **bấm**, rồi chờ Google báo huỷ để tắt — mà tín hiệu đó **không tồn tại** dưới
   * FedCM, nên nút treo tới khi tải lại trang (T20). Bật cờ ở đây thì mọi đường đều tắt được:
   * thành công → điều hướng, lỗi → `handleError`, và ca "người dùng đóng popup" **không bao
   * giờ chạy tới đây** nên không có gì để treo.
   *
   * ⚠️ Đánh đổi đã biết: trong lúc popup Google đang mở, giao diện đứng ở Idle, không có
   * "đang xử lý". Chấp nhận được — popup của Google **là** phản hồi thị giác, và nó nằm đè
   * lên trang. Đừng "sửa" bằng cách bật cờ sớm hơn.
   */
  const completeGoogleSignIn = useCallback(
    async (idToken: string) => {
      setNotice(null)
      setPending('google')
      try {
        await http.post('/auth/google', { id_token: idToken })
        goToApp()
      } catch (error) {
        handleError('google', googleLabel, error)
      } finally {
        setPending(null)
      }
    },
    [goToApp, googleLabel, handleError],
  )

  /**
   * Nhờ Google render nút vào ô đã dành sẵn.
   *
   * Chạy lại khi đổi ngôn ngữ (nhãn/tooltip của nút do Google sinh theo `locale`) — an toàn
   * vì `mountGoogleButton` dọn ô trước khi render.
   */
  useEffect(() => {
    if (!googleReady) return
    const parent = googleSlotRef.current
    if (!parent) return

    let cancelled = false
    void (async () => {
      try {
        await mountGoogleButton(
          parent,
          (idToken) => {
            if (!cancelled) void completeGoogleSignIn(idToken)
          },
          locale,
        )
      } catch (error) {
        // Nạp script hỏng, hoặc thiếu `NEXT_PUBLIC_GOOGLE_CLIENT_ID` → `handleError` đẩy nút
        // về "sắp ra mắt" (REQ-12.1) thay vì để lại một ô trống không giải thích được.
        if (!cancelled) handleError('google', googleLabel, error)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [completeGoogleSignIn, googleLabel, googleReady, handleError, locale])

  function signInWithZalo(label: string) {
    setNotice(null)
    try {
      // `state` chống CSRF: đối chiếu khi Zalo redirect quay lại. `sessionStorage` chứ
      // không cookie — nó chỉ cần sống trong đúng tab đang đăng nhập.
      const state = crypto.randomUUID()
      sessionStorage.setItem(ZALO_STATE_KEY, state)
      const redirectUri = `${window.location.origin}${window.location.pathname}`
      // Rời trang — không cần `setPending`, trang sẽ unmount.
      // `assign()` chứ không `location.href = ...`: gán vào `location.href` bị
      // `react-hooks/immutability` bắt (nó coi đó là ghi vào một value), và `assign` nói
      // rõ ý định "điều hướng" hơn.
      window.location.assign(buildZaloAuthUrl(redirectUri, state))
    } catch (error) {
      handleError('zalo', label, error)
    }
  }

  /**
   * Zalo quay lại `/login?code=...&state=...` → đổi lấy session.
   *
   * ⚠️ Quay lại **không** có `code` (hoặc có `?error=access_denied`) = người dùng huỷ →
   * im lặng, không thông báo gì (REQ-5).
   */
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const code = params.get('code')
    const state = params.get('state')
    if (!code) {
      // Dọn `state` khi quay lại mà không có code (huỷ), để lần sau không so giá trị cũ.
      if (params.has('error')) sessionStorage.removeItem(ZALO_STATE_KEY)
      return
    }

    const expected = sessionStorage.getItem(ZALO_STATE_KEY)
    sessionStorage.removeItem(ZALO_STATE_KEY)
    const redirectUri = `${window.location.origin}${window.location.pathname}`
    // Xoá query khỏi URL NGAY: `code` dùng một lần, để lại trong URL là nó vào history và
    // referrer.
    window.history.replaceState(null, '', window.location.pathname)

    // `state` lệch → không phải luồng ta khởi tạo. Im lặng bỏ qua, không đổi token.
    if (!expected || expected !== state) return

    let cancelled = false
    void (async () => {
      // `setPending` nằm TRONG hàm async, không ở thân effect: gọi `setState` đồng bộ ngay
      // trong thân effect bị `react-hooks/set-state-in-effect` bắt (nó gây cascading
      // render). Ở đây nó thuộc vòng đời của request, nên đặt cạnh request là đúng chỗ.
      setPending('zalo')
      try {
        await http.post('/auth/zalo', { code, redirect_uri: redirectUri })
        if (!cancelled) goToApp()
      } catch (error) {
        if (!cancelled) handleError('zalo', 'Zalo', error)
      } finally {
        if (!cancelled) setPending(null)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [goToApp, handleError])

  return (
    <div className={s.wrap}>
      <div className={s.row}>
        {providers.map(({ key, label, Mark }) => {
          const soon = isComingSoon(key)
          const busy = pending === key

          // Ô của Google: nhìn y hệt 2 ô kia (chip + logo SVG), nhưng phần tử bấm thật
          // là nút của Google trong iframe, phóng to trong suốt phủ cả ô — xem ghi chú
          // đầu file và `.googleHit` trong CSS. Không `aria-label`/`title` ở lớp cha:
          // nút bên trong iframe đã có tên riêng, thêm nhãn là screen reader đọc hai lần.
          if (key === 'google' && !soon) {
            return (
              <div
                key={key}
                className={busy ? `${s.googleBtn} ${s.slotBusy}` : s.googleBtn}
                aria-busy={busy ? 'true' : undefined}
                // Sự kiện trong iframe KHÔNG nổi bọt ra đây — handler này chỉ chạy khi cú
                // bấm rơi vào chỗ nút thật KHÔNG phủ, tức Google chưa/không render được
                // (script bị chặn, origin chưa khai...). Không có nó, ô này thành một nút
                // trông bấm được mà im lặng không làm gì — kiểu hỏng ADR 004 tồn tại để chặn.
                onClick={() => setNotice(t('failed', { provider: label }))}
              >
                <span className={s.chip}>
                  <Mark className={s.mark} />
                </span>
                <div ref={googleSlotRef} className={s.googleHit} />
              </div>
            )
          }

          return (
            <button
              key={key}
              className={s.btn}
              type="button"
              // Cố ý `aria-disabled` chứ không `disabled` khi "sắp ra mắt": nút `disabled`
              // không nhận click nên không thể "nói rõ là chưa có" như REQ-9 yêu cầu.
              // Khi ĐANG xử lý thì dùng `disabled` thật — lúc đó chặn click là đúng.
              aria-disabled={soon ? 'true' : undefined}
              disabled={busy}
              aria-busy={busy ? 'true' : undefined}
              aria-label={label}
              title={label}
              onClick={() => {
                if (soon) {
                  comingSoon(label)
                  return
                }
                // Google không tới được đây: khi đã cấu hình, nhánh trên đã trả về ô của
                // Google; khi chưa cấu hình thì `soon` đúng và đã return ở trên.
                if (key === 'zalo') signInWithZalo(label)
              }}
            >
              {busy ? <ButtonSpinner /> : null}
              <span className={s.chip}>
                <Mark className={s.mark} />
              </span>
            </button>
          )
        })}
      </div>

      {pending ? (
        <p className={s.notice} role="status">
          <IconClock />
          {t('signingIn')}
        </p>
      ) : notice ? (
        <p className={s.notice} role="status">
          <IconClock />
          {notice}
        </p>
      ) : null}

      {/* 🔴 Cảnh báo Zalo tạo tài khoản riêng — Zalo KHÔNG trả email nên backend không thể
          liên kết vào tài khoản mật khẩu cùng người đó. Người có cả hai sẽ thấy hai tài
          khoản với dữ liệu chấm công khác nhau và báo là "mất dữ liệu". Phải nói TRƯỚC khi
          họ bấm, không để họ phát hiện sau. */}
      {!isComingSoon('zalo') ? <p className={s.hint}>{t('zaloSeparateAccount')}</p> : null}

      <div className={s.divider}>{t('divider')}</div>
    </div>
  )
}
