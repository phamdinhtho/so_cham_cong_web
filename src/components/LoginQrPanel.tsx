'use client'

import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState } from 'react'
import { useRouter } from '@/i18n/navigation'
import { apiErrorCode, apiErrorMessageKey } from '@/lib/api-errors'
import { http } from '@/lib/http'
import {
  pickPhaseFromStatus,
  secondsLeft,
  shouldAutoRefresh,
  type QrPhase,
  type QrServerStatus,
} from '@/lib/qr-login'
import { IconInfo } from './icons'
import s from '@/styles/form.module.css'
import w from './LoginQrPanel.module.css'

interface CreatedCode {
  request_id: string
  qr_payload: string
  poll_secret: string
  expires_at: string
  poll_after_seconds: number
}

interface StatusPayload {
  status: QrServerStatus
  verify_code?: string
  expires_at: string
  poll_after_seconds: number
}

/**
 * Đăng nhập web bằng quét mã QR — `../../../specs/login_approval_via_app/design.web.md` mục "Đợt QR".
 *
 * Web hiện mã → app hoặc web đã đăng nhập quét → chủ tài khoản bấm Xác nhận → web đổi lấy phiên.
 *
 * ## `poll_secret` chỉ sống trong ref của component này
 *
 * Không `sessionStorage`, không store handoff của `/verify-device`: luồng này không rời trang nên không có lý do nào để
 * secret chạm bất kỳ kho lưu nào. Tải lại trang = mã mới. Chính secret này là thứ rang phiên vào ĐÚNG trình duyệt này —
 * ai chụp được ảnh QR có `qr_payload` nhưng không có nó.
 *
 * ## Vòng poll — khuôn `LoginApprovalWait`, khác ở ba điểm
 *
 * Toàn bộ vòng trong MỘT `useEffect`, cờ `cancelled`, nhịp lấy từ **body**, backoff 5s khi lỗi mạng, cổng
 * `visibilityState`. Khác: (1) poll bằng `{ request_id, poll_secret }`, (2) trạng thái `scanned` KHÔNG dừng vòng,
 * (3) `expires_at` đổi giữa chừng (server đặt lại 90s khi quét) nên đọc từ state mỗi lần, không chốt lúc tạo.
 *
 * ## Không có thông tin người quét
 *
 * Backend cố ý không trả — trang của kẻ tấn công cũng gọi được `status`. Web chỉ biết `scanned` + mã đối chiếu.
 *
 * ⛔ Không hứa thông báo đẩy: hướng dẫn là "mở app… bấm biểu tượng quét", người dùng chủ động đi tìm.
 */
export function LoginQrPanel() {
  const t = useTranslations('auth.loginQr')
  const tDevice = useTranslations('auth.verifyDevice')
  const tErrors = useTranslations('errors')
  const router = useRouter()

  const [phase, setPhase] = useState<QrPhase>('creating')
  const [qrSvg, setQrSvg] = useState<string | null>(null)
  const [code, setCode] = useState<string | null>(null)
  const [left, setLeft] = useState<number | null>(null)
  const [errorKey, setErrorKey] = useState<string | null>(null)
  const [rateLimited, setRateLimited] = useState(false)
  const [gone, setGone] = useState(false)
  /** REQ-10 — tick sẵn, khớp app. Đọc lúc `claim` chạy nên phải hiện từ `pending`. */
  const [trustDevice, setTrustDevice] = useState(true)
  /** Nút tái khởi động vòng đời một mã (khuôn `OrgQrDisplay`). */
  const [version, setVersion] = useState(0)

  const requestIdRef = useRef<string | null>(null)
  const pollSecretRef = useRef<string | null>(null)
  const expiresAtRef = useRef<string | null>(null)
  const autoRefreshesRef = useRef(0)
  const trustRef = useRef(true)

  function onTrustChange(next: boolean) {
    trustRef.current = next
    setTrustDevice(next)
  }

  /** Bấm tay: đặt lại bộ đếm tự làm mới rồi tạo mã mới. */
  function createNewCode() {
    autoRefreshesRef.current = 0
    restart()
  }

  function restart() {
    setPhase('creating')
    setErrorKey(null)
    setRateLimited(false)
    setGone(false)
    setCode(null)
    setQrSvg(null)
    setVersion((v) => v + 1)
  }

  useEffect(() => {
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | null = null
    // Phase hiện hành, để callback bất đồng bộ quyết định làm mới mà không đọc state cũ.
    let current: QrPhase = 'creating'

    function apply(next: QrPhase) {
      current = next
      setPhase(next)
    }

    /** REQ-12.1 — tự làm mới khi mã chết, tab đang hiện, chưa chạm trần. Gọi từ callback, không từ thân effect. */
    function refreshIfAllowed() {
      if (
        shouldAutoRefresh({
          phase: current,
          autoRefreshes: autoRefreshesRef.current,
          visible: typeof document === 'undefined' || document.visibilityState === 'visible',
        })
      ) {
        autoRefreshesRef.current += 1
        restart()
      }
    }

    function fail(error: unknown): boolean {
      const errCode = apiErrorCode(error)
      if (errCode === 'AUTH_021') {
        apply('disabled')
        return true
      }
      if (errCode === 'AUTH_007') {
        // 🔴 Tại chỗ, không dùng `errors.AUTH_007`: câu chung nghe như sai mật khẩu nhiều lần.
        setRateLimited(true)
        return false
      }
      if (errCode === 'AUTH_016') {
        setGone(true)
        apply('expired')
        refreshIfAllowed()
        return true
      }
      if (errCode === 'AUTH_017') {
        apply('expired')
        refreshIfAllowed()
        return true
      }
      if (errCode === 'AUTH_018') {
        apply('denied')
        return true
      }
      if (errCode === 'AUTH_020') {
        setErrorKey(apiErrorMessageKey(error))
        apply('expired')
        return true
      }
      setErrorKey(apiErrorMessageKey(error))
      return false
    }

    async function claim() {
      try {
        await http.post('/qr-logins/claim', {
          request_id: requestIdRef.current,
          poll_secret: pollSecretRef.current,
          trust_device: trustRef.current,
        })
        if (cancelled) return
        router.push('/overview')
        // Cookie session vừa được set — thiếu `refresh()` thì Server Component của `(app)` đọc payload RSC đã cache.
        router.refresh()
      } catch (error) {
        if (cancelled) return
        // AUTH_019 (claim quá sớm) không phải lỗi thật: tiếp tục hỏi.
        if (apiErrorCode(error) === 'AUTH_019') {
          timer = setTimeout(poll, 1_000)
          return
        }
        fail(error)
      }
    }

    async function poll() {
      if (cancelled || !requestIdRef.current || !pollSecretRef.current) return
      // Tab ẩn → không hẹn lượt kế tiếp; `visibilitychange` bên dưới gọi lại ngay.
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return

      try {
        const res = await http.post('/qr-logins/status', {
          request_id: requestIdRef.current,
          poll_secret: pollSecretRef.current,
        })
        if (cancelled) return
        const data = (res.data?.data ?? {}) as StatusPayload

        setErrorKey(null)
        setRateLimited(false)
        const { phase: next, keepPolling } = pickPhaseFromStatus(data.status)
        apply(next)
        if (data.verify_code) setCode(data.verify_code)
        if (data.expires_at) expiresAtRef.current = data.expires_at

        if (data.status === 'approved') {
          await claim()
          return
        }
        if (data.status === 'expired') refreshIfAllowed()
        if (!keepPolling) return

        timer = setTimeout(poll, (data.poll_after_seconds || 3) * 1000 + 300)
      } catch (error) {
        if (cancelled) return
        if (fail(error)) return
        // Lỗi mạng/429 thoáng qua không được giết màn hình — giữ nội dung, thử lại sau 5s.
        timer = setTimeout(poll, 5_000)
      }
    }

    async function start() {
      try {
        const res = await http.post('/qr-logins', {})
        if (cancelled) return
        const data = (res.data?.data ?? {}) as CreatedCode
        requestIdRef.current = data.request_id
        pollSecretRef.current = data.poll_secret
        expiresAtRef.current = data.expires_at

        // `qrcode` dynamic import — chỉ màn này cần thư viện. SVG string, không canvas (cùng ADR với `OrgQrDisplay`).
        const QRCode = (await import('qrcode')).default
        const svg = await QRCode.toString(data.qr_payload, {
          type: 'svg',
          margin: 0,
          errorCorrectionLevel: 'M',
        })
        if (cancelled) return
        setQrSvg(svg)
        apply('pending')
        timer = setTimeout(poll, (data.poll_after_seconds || 3) * 1000 + 300)
      } catch (error) {
        if (cancelled) return
        if (!fail(error)) apply('expired') // có nút "Tạo mã mới" để thử lại
      }
    }

    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      // Mã có thể đã chết lúc tab ẩn: hỏi ngay để biết, rồi `refreshIfAllowed` lo phần còn lại.
      poll()
      refreshIfAllowed()
    }

    start()
    document.addEventListener('visibilitychange', onVisible)

    // Đồng hồ đếm ngược THUẦN hiển thị — nhịp thật do vòng poll giữ. Đọc `expires_at` mới nhất mỗi giây.
    const tick = setInterval(() => {
      if (expiresAtRef.current) setLeft(secondsLeft(expiresAtRef.current, Date.now()))
    }, 1000)

    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
      clearInterval(tick)
      document.removeEventListener('visibilitychange', onVisible)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- vòng tự quản nhịp; ref/`restart` không cần là dependency
  }, [version])

  const showCard = phase === 'pending' || phase === 'scanned' || phase === 'approved'
  const canCreateNew = phase === 'expired' || phase === 'denied'

  return (
    <div className={w.wrap}>
      <h2 className={w.heading}>{t('heading')}</h2>

      {errorKey ? (
        <p className={s.formError} role="alert">
          {tErrors(errorKey)}
        </p>
      ) : null}
      {rateLimited ? (
        <p className={s.formError} role="alert">
          {t('rateLimited')}
        </p>
      ) : null}

      {phase === 'disabled' ? (
        <p className={s.infoBanner}>
          <IconInfo />
          <span>{t('disabled')}</span>
        </p>
      ) : null}

      {phase === 'creating' || phase === 'pending' ? (
        <>
          {/*
            Khung QR: NỀN TRẮNG CỐ ĐỊNH kể cả dark mode. Bộ quét cần tương phản tối-trên-sáng và vùng trống quanh mã;
            vẽ theo `--surface` thì dark mode đảo màu và nhiều bộ quét không đọc được.
            SVG do thư viện `qrcode` sinh từ chuỗi CỦA CHÍNH SERVER TA trả, không phải input người dùng.
          */}
          <div className={w.qrFrame} aria-busy={phase === 'creating'}>
            {qrSvg && phase === 'pending' ? (
              <div
                className={w.qrSvg}
                role="img"
                aria-label={t('qrAlt')}
                dangerouslySetInnerHTML={{ __html: qrSvg }}
              />
            ) : (
              <span className={w.qrPlaceholder}>{t('creating')}</span>
            )}
          </div>

          <ol className={w.steps}>
            <li>{t('step1')}</li>
            <li>{t('step2')}</li>
            <li>{t('step3')}</li>
          </ol>
          <p className={w.hint}>{t('needNewApp')}</p>
        </>
      ) : null}

      {phase === 'scanned' || phase === 'approved' ? (
        <>
          <p className={s.infoBanner}>
            <IconInfo />
            <span>{phase === 'approved' ? t('approving') : t('scannedLead')}</span>
          </p>
          {code ? (
            <div className={w.codeBox}>
              <span className={w.codeLabel}>{t('codeLabel')}</span>
              <span className={w.code}>{code}</span>
              <span className={w.codeHint}>{t('codeHint')}</span>
            </div>
          ) : null}
        </>
      ) : null}

      {showCard && left != null && phase !== 'approved' ? (
        <p className={w.status} role="status">
          {t('expiresIn', { seconds: left })}
        </p>
      ) : null}

      {phase === 'denied' ? (
        <p className={s.formError} role="alert">
          {t('denied')}
        </p>
      ) : null}
      {phase === 'expired' ? (
        <p className={w.status} role="status">
          {gone ? t('gone') : t('expired')}
        </p>
      ) : null}

      {/*
        REQ-4/REQ-10 — lựa chọn của TRÌNH DUYỆT, không phải của người duyệt. Phải hiện NGAY từ `pending`: `claim` chạy tự
        động khi `approved`, nên tick sau đó là không kịp.
      */}
      {showCard || phase === 'creating' ? (
        <label className={s.checkboxField}>
          <input
            className={s.checkbox}
            type="checkbox"
            checked={trustDevice}
            onChange={(e) => onTrustChange(e.target.checked)}
          />
          {tDevice('trustDeviceLabel')}
        </label>
      ) : null}

      {/* Sau `denied` CHO tạo mã mới (khác luồng mật khẩu): mã QR chỉ là một tờ giấy mới, vẫn cần chính chủ duyệt. */}
      {canCreateNew ? (
        <div className={w.actions}>
          <button className={w.secondary} type="button" onClick={createNewCode}>
            {t('newCode')}
          </button>
        </div>
      ) : null}
    </div>
  )
}
