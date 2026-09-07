'use client'

import { useTranslations } from 'next-intl'
import { useEffect, useState } from 'react'
import { useRouter } from '@/i18n/navigation'
import { apiErrorMessageKey } from '@/lib/api-errors'
import {
  writeDeviceVerificationHandoff,
  clearDeviceVerificationHandoff,
  type DeviceVerificationHandoff,
  type LoginApprovalHandoff,
} from '@/lib/auth-session'
import { http } from '@/lib/http'
import { IconInfo } from './icons'
import { VerifyDeviceForm } from './VerifyDeviceForm'
import s from '@/styles/form.module.css'
import w from './LoginApprovalWait.module.css'

type ApprovalStatus = 'pending' | 'approved' | 'denied' | 'expired'

interface StatusPayload {
  status: ApprovalStatus
  verify_code: string
  expires_at: string
  poll_after_seconds: number
}

/**
 * Màn chờ chủ tài khoản bấm "Xác nhận" trong app —
 * `../../../specs/login_approval_via_app/design.web.md` mục C.
 *
 * ## Hỏi lại theo chu kỳ, không đẩy sự kiện
 *
 * Chốt ở `design.api.md`: **polling**. Không phải vì tiện, mà vì SSE **không chạy được**
 * trên hạ tầng hiện tại — và nó sẽ hỏng theo kiểu **im lặng**: lớp BFF `await
 * backendRes.text()` (đọc hết body mới trả), browser không biết URL backend
 * (`API_BASE_URL` cố ý không `NEXT_PUBLIC_`), CORS chỉ nhận một origin, ingress không
 * khai `proxy-buffering`, và `maxReplicas: 100` nằm sẵn trong `values.yaml`.
 *
 * Khuôn vòng poll copy từ `OrgQrDisplay`: toàn bộ vòng trong MỘT `useEffect`, cờ
 * `cancelled`, nhịp lấy từ **body** server trả, backoff 5s khi lỗi, `version` làm nút
 * tái khởi động.
 *
 * ⚠️ Nhịp nằm trong **body** chứ không phải header vì BFF **drop mọi response header
 * trừ `content-type`** — đặt vào header là web không bao giờ thấy, và không lỗi nào báo.
 *
 * ## Thêm cổng `visibilityState`
 *
 * Người dùng sẽ rời tab để cầm điện thoại; poll trong tab ẩn vừa vô ích vừa bị browser
 * tự bóp nhịp. Quay lại tab → hỏi **ngay**, nên độ trễ cảm nhận ≈ 0.
 * Tiền lệ: `so_cham_cong_admin/src/components/AdminLiveRefresh.tsx`.
 */
export function LoginApprovalWait({
  handoff,
  approval,
}: {
  handoff: DeviceVerificationHandoff
  approval: LoginApprovalHandoff
}) {
  const t = useTranslations('auth.loginApproval')
  const tDevice = useTranslations('auth.verifyDevice')
  const tErrors = useTranslations('errors')
  const router = useRouter()

  const [status, setStatus] = useState<ApprovalStatus>('pending')
  const [code, setCode] = useState(approval.verify_code)
  const [expiresAt, setExpiresAt] = useState(approval.expires_at)
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null)
  const [errorKey, setErrorKey] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  /** REQ-10 — tick sẵn, khớp app. Đọc **lúc claim chạy**, nên phải hiện từ trạng thái pending. */
  const [trustDevice, setTrustDevice] = useState(true)
  const [showOtp, setShowOtp] = useState(false)
  /** Nút tái khởi động vòng poll — `retry` tăng nó (khuôn `OrgQrDisplay`). */
  const [version, setVersion] = useState(0)

  /*
   * ⚠️ `token` là state, KHÔNG đọc lại từ store handoff: `subscribeDeviceVerification()`
   * là **no-op** và snapshot được cache ở tầng module ⇒ store hiện tại không thể thông
   * báo thay đổi. Màn này giữ state của riêng mình.
   */
  const [token, setToken] = useState(handoff.temp_token)

  useEffect(() => {
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | null = null

    async function poll() {
      if (cancelled) return
      // Tab ẩn → không hẹn lượt kế tiếp; `visibilitychange` bên dưới sẽ gọi lại ngay.
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return

      try {
        const res = await http.post('/login-approvals/status', { temp_token: token })
        if (cancelled) return
        const data = (res.data?.data ?? {}) as StatusPayload

        setErrorKey(null)
        setStatus(data.status)
        if (data.verify_code) setCode(data.verify_code)
        if (data.expires_at) setExpiresAt(data.expires_at)

        if (data.status === 'approved') {
          await claim()
          return
        }
        if (data.status !== 'pending') return // denied / expired: dừng vòng

        timer = setTimeout(poll, (data.poll_after_seconds || 3) * 1000 + 300)
      } catch (error) {
        if (cancelled) return
        // Lỗi mạng thoảng qua không được giết màn hình — giữ nội dung, thử lại sau 5s.
        setErrorKey(apiErrorMessageKey(error))
        timer = setTimeout(poll, 5_000)
      }
    }

    async function claim() {
      try {
        await http.post('/login-approvals/claim', {
          temp_token: token,
          trust_device: trustDevice,
        })
        if (cancelled) return
        clearDeviceVerificationHandoff()
        router.push('/overview')
        // Cookie session vừa được set — thiếu `refresh()` thì Server Component của `(app)`
        // đọc payload RSC đã cache thay vì cookie mới.
        router.refresh()
      } catch (error) {
        if (cancelled) return
        setErrorKey(apiErrorMessageKey(error))
      }
    }

    const onVisible = () => {
      if (document.visibilityState === 'visible') poll()
    }

    poll()
    document.addEventListener('visibilitychange', onVisible)

    // Đồng hồ đếm ngược THUẦN hiển thị — nhịp thật do vòng poll giữ.
    const tick = setInterval(() => {
      const left = Math.round((new Date(expiresAt).getTime() - Date.now()) / 1000)
      setSecondsLeft(left > 0 ? left : 0)
    }, 1000)

    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
      clearInterval(tick)
      document.removeEventListener('visibilitychange', onVisible)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- vòng tự quản nhịp; `expiresAt`/`trustDevice` đọc qua closure mới mỗi lần restart
  }, [token, version])

  async function sendEmailInstead() {
    setBusy(true)
    setErrorKey(null)
    try {
      await http.post('/login-approvals/fallback-email', { temp_token: token })
      // REQ-1.2 — hai đường SONG SONG: form OTP hiện ra mà vòng poll vẫn chạy. Bấm Xác
      // nhận trên app trong lúc này vẫn vào được.
      setShowOtp(true)
    } catch (error) {
      setErrorKey(apiErrorMessageKey(error))
    } finally {
      setBusy(false)
    }
  }

  async function createAgain() {
    setBusy(true)
    setErrorKey(null)
    try {
      const res = await http.post('/login-approvals/retry', { temp_token: token })
      const data = (res.data?.data ?? {}) as {
        temp_token?: string
        approval?: LoginApprovalHandoff
      }
      if (!data.temp_token || !data.approval) throw new Error('empty retry payload')

      // Vẫn ghi handoff mới để tải lại trang không mất phiên xác minh.
      writeDeviceVerificationHandoff({
        temp_token: data.temp_token,
        masked_email: handoff.masked_email,
        approval: data.approval,
      })
      setToken(data.temp_token)
      setCode(data.approval.verify_code)
      setExpiresAt(data.approval.expires_at)
      setStatus('pending')
      // 🔴 Tăng `version` để (a) khởi động lại vòng poll và (b) **remount** form OTP —
      // nó đọc handoff MỘT LẦN lúc mount và store không thể thông báo thay đổi.
      setVersion((v) => v + 1)
    } catch (error) {
      setErrorKey(apiErrorMessageKey(error))
    } finally {
      setBusy(false)
    }
  }

  const statusLine =
    status === 'approved'
      ? t('approving')
      : status === 'denied'
        ? t('denied')
        : status === 'expired'
          ? t('expired')
          : t('waiting')

  return (
    <div className={w.wrap}>
      {errorKey ? (
        <p className={s.formError} role="alert">
          {tErrors(errorKey)}
        </p>
      ) : null}

      {/*
        Chỉ hiện khi còn việc để làm trong app. Bản đầu hiện luôn, nên ở trạng thái
        `denied`/`expired` nó vẫn bảo "mở app và bấm Xác nhận" trong khi **không còn gì
        để xác nhận** — thấy bằng mắt trên trình duyệt, không lớp tự động nào bắt được.

        ⛔ Và không hứa thông báo đẩy — không có push. Câu là "MỞ app… và bấm Xác nhận".
      */}
      {status === 'pending' || status === 'approved' ? (
        <p className={s.infoBanner}>
          <IconInfo />
          <span>{t('lead')}</span>
        </p>
      ) : null}

      {status === 'pending' || status === 'approved' ? (
        <>
          <div className={w.codeBox}>
            <span className={w.codeLabel}>{t('codeLabel')}</span>
            <span className={w.code}>{code}</span>
            <span className={w.codeHint}>{t('codeHint')}</span>
          </div>

          <div className={w.meta}>
            {/*
              🔴 Nhãn phải TRUNG TÍNH. Bản đầu dùng lại `auth.verifyDevice.otpSentTo`
              ("Mã đã gửi tới …") — và trên màn này **chưa email nào được gửi**, nên câu
              đó nói SAI. Phát hiện bằng mắt trên trình duyệt, `check:messages` không bắt
              được vì khoá vẫn tồn tại và vẫn khớp vi/en.
            */}
            {handoff.masked_email ? (
              <div className={w.metaRow}>
                <span>{t('emailFallbackLabel')}</span>
                <span className={w.metaValue}>{handoff.masked_email}</span>
              </div>
            ) : null}
            {secondsLeft != null ? (
              <div className={w.metaRow}>
                <span>{t('expiresIn', { seconds: secondsLeft })}</span>
              </div>
            ) : null}
          </div>

          <p className={w.status} role="status">
            {statusLine}
          </p>

          {/*
            REQ-4 — lựa chọn của TRÌNH DUYỆT, không phải của người duyệt trong app.
            ⚠️ Phải hiện NGAY từ trạng thái pending: `claim` chạy tự động khi status đổi,
            nên tick sau khi đã duyệt là không kịp.
          */}
          <label className={s.checkboxField}>
            <input
              className={s.checkbox}
              type="checkbox"
              checked={trustDevice}
              onChange={(e) => setTrustDevice(e.target.checked)}
            />
            {tDevice('trustDeviceLabel')}
          </label>
        </>
      ) : (
        <p className={w.status} role="status">
          {statusLine}
        </p>
      )}

      <div className={w.actions}>
        {/* ⛔ Bị TỪ CHỐI thì không cho tạo lại — chủ tài khoản đã nói không. */}
        {status === 'expired' ? (
          <button className={w.secondary} type="button" onClick={createAgain} disabled={busy}>
            {t('retry')}
          </button>
        ) : null}
        {!showOtp && status !== 'denied' ? (
          <button className={w.secondary} type="button" onClick={sendEmailInstead} disabled={busy}>
            {t('useEmail')}
          </button>
        ) : null}
      </div>

      {showOtp ? (
        <>
          <div className={w.divider} />
          {/*
            `key` để remount sau `retry` — xem chú thích ở `createAgain`.
            `trustDeviceOverride` để form **không** vẽ ô "Tin cậy thiết bị" thứ hai:
            khối chờ ở trên đã có, và hai ô giống nhau có thể lệch giá trị.
          */}
          <VerifyDeviceForm key={version} trustDeviceOverride={trustDevice} />
        </>
      ) : null}
    </div>
  )
}
