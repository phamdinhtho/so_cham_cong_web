'use client'

import { useLocale, useTranslations } from 'next-intl'
import { useEffect, useRef, useState } from 'react'
import {
  approveQrLogin,
  denyQrLogin,
  scanQrLogin,
  type QrLoginRequestView,
} from '@/app/[locale]/(app)/qr-scan-actions'
import { useRouter } from '@/i18n/navigation'
import { errorMessageKeyForCode } from '@/lib/api-errors'
import { secondsLeft } from '@/lib/qr-login'
import { classifyScanned } from '@/lib/qr-scan'
import w from './QrScanDialog.module.css'

type Phase =
  | 'starting'
  | 'scanning'
  | 'resolving'
  | 'confirm'
  | 'approved'
  | 'denied'
  | 'expired'
  | 'scanError'
  | 'cameraError'
  | 'unknownCode'
  | 'attendanceCode'
  | 'alreadyInOrg'

type CameraProblem = 'insecure' | 'denied' | 'none' | 'busy' | 'generic'

/** ~8–10 khung/giây: giải mã mỗi khung 60fps đốt CPU máy tính mà không quét nhanh hơn. */
const FRAME_INTERVAL_MS = 100
/** Thu nhỏ khung hình trước khi giải mã — đủ nét cho QR, rẻ hơn nhiều so với khung gốc. */
const MAX_DECODE_WIDTH = 640

function cameraProblemOf(error: unknown): CameraProblem {
  const name = error instanceof DOMException ? error.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied'
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'none'
  if (name === 'NotReadableError') return 'busy'
  return 'generic'
}

/**
 * Bộ quét mã QR bằng camera trình duyệt — `../../../specs/login_approval_via_app/design.web.md` mục "Đợt QR (bổ sung)".
 *
 * Nhận dạng loại mã (`classifyScanned`): mã đăng nhập → thẻ xác nhận; mã mời → sang `/org?code=`; mã chấm công / mã lạ → báo.
 *
 * ## Camera CHỈ bật khi mở dialog, và tắt ngay khi xong (REQ-19.2)
 *
 * Dialog chỉ được mount khi người dùng bấm nút (xem `QrScanButton`), nên `getUserMedia` là cử chỉ người dùng — không xin quyền
 * lúc mở trang. Mọi lối đóng (Esc, nút, click nền, quét xong, unmount, tab ẩn) đi qua MỘT hàm `stop`. 🔴 Tắt ngay lúc giải mã
 * được, không đợi bước gọi API xong: nếu không, đèn camera vẫn sáng suốt lúc chờ server.
 *
 * ## ⛔ Không bao giờ đi theo URL đã quét
 *
 * Mã mời là một URL mà người lạ có thể đưa. Ta chỉ trích `code` (đã kiểm định dạng) rồi tự dựng `/org?code=` bằng router nội bộ
 * — không open redirect, và host của link không được tin.
 *
 * ## Vì sao dùng `<dialog>` gốc
 *
 * Repo chưa có modal nào; `<dialog>` + `showModal()` cho sẵn focus trap, Esc và `::backdrop`. Đây là mẫu modal MỚI của repo.
 */
export function QrScanDialog({ hasOrg, onClose }: { hasOrg: boolean; onClose: () => void }) {
  const t = useTranslations('qrScan')
  const tErrors = useTranslations('errors')
  const locale = useLocale()
  const router = useRouter()

  const dialogRef = useRef<HTMLDialogElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const stopRef = useRef<() => void>(() => {})
  /** Camera bị tạm dừng vì tab ẩn (không phải vì người dùng quét xong) — quay lại tab thì bật lại. */
  const pausedRef = useRef(false)
  const phaseRef = useRef<Phase>('starting')
  const expiresAtRef = useRef<string | null>(null)

  const [phase, setPhaseState] = useState<Phase>('starting')
  const [attempt, setAttempt] = useState(0)
  const [problem, setProblem] = useState<CameraProblem>('generic')
  const [errorKey, setErrorKey] = useState<string | null>(null)
  const [request, setRequest] = useState<QrLoginRequestView | null>(null)
  const [left, setLeft] = useState(0)
  const [busy, setBusy] = useState(false)

  function setPhase(next: Phase) {
    phaseRef.current = next
    setPhaseState(next)
  }

  // Mở modal ngay khi mount. `close` (Esc / dialog.close()) là NGUỒN DUY NHẤT báo đóng lên cha.
  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
    return () => stopRef.current()
  }, [])

  // Toàn bộ vòng camera + giải mã nằm trong MỘT effect (khuôn `OrgQrDisplay`); `attempt` là nút tái khởi động.
  useEffect(() => {
    let cancelled = false
    let stream: MediaStream | null = null
    let raf = 0
    let last = 0
    const video = videoRef.current

    function stop() {
      cancelAnimationFrame(raf)
      stream?.getTracks().forEach((track) => track.stop())
      stream = null
      if (video) video.srcObject = null
    }
    stopRef.current = stop

    async function handleScanned(raw: string) {
      const scanned = classifyScanned(raw)
      if (scanned.kind === 'login') {
        setPhase('resolving')
        const res = await scanQrLogin(scanned.payload)
        if (cancelled) return
        if (res.ok && res.request) {
          expiresAtRef.current = res.request.expiresAt
          setRequest(res.request)
          setLeft(secondsLeft(res.request.expiresAt, Date.now()))
          setPhase('confirm')
        } else {
          setErrorKey(errorMessageKeyForCode(res.errorCode))
          setPhase('scanError')
        }
        return
      }
      if (scanned.kind === 'invite') {
        if (hasOrg) {
          // Ở web chỗ nhập mã mời chỉ nằm trong `OrgOnboarding` (chưa có tổ chức) — nói rõ thay vì điều hướng vô ích.
          setPhase('alreadyInOrg')
          return
        }
        dialogRef.current?.close()
        // Tự dựng đường đi nội bộ — KHÔNG đi theo URL đã quét.
        router.push(`/org?code=${encodeURIComponent(scanned.code)}`)
        return
      }
      setPhase(scanned.kind === 'attendance' ? 'attendanceCode' : 'unknownCode')
    }

    async function begin() {
      if (typeof window === 'undefined' || !window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        setProblem('insecure')
        setPhase('cameraError')
        return
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        })
      } catch (error) {
        if (cancelled) return
        setProblem(cameraProblemOf(error))
        setPhase('cameraError')
        return
      }
      if (cancelled || !video) {
        stop()
        return
      }
      video.srcObject = stream
      await video.play().catch(() => {})
      if (cancelled) {
        stop()
        return
      }
      setPhase('scanning')

      const jsQR = (await import('jsqr')).default
      const canvas = document.createElement('canvas')
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      if (!ctx || cancelled) {
        stop()
        return
      }

      const loop = (ts: number) => {
        if (cancelled) return
        raf = requestAnimationFrame(loop)
        if (ts - last < FRAME_INTERVAL_MS) return
        last = ts
        if (video.readyState < 2 || !video.videoWidth) return // khung đầu chưa có
        const scale = Math.min(1, MAX_DECODE_WIDTH / video.videoWidth)
        const width = Math.round(video.videoWidth * scale)
        const height = Math.round(video.videoHeight * scale)
        canvas.width = width
        canvas.height = height
        ctx.drawImage(video, 0, 0, width, height)
        const image = ctx.getImageData(0, 0, width, height)
        // Mã của ta nền trắng chữ đen — không cần thử đảo màu, nhanh hơn.
        const hit = jsQR(image.data, width, height, { inversionAttempts: 'dontInvert' })
        if (hit?.data) {
          stop() // 🔴 tắt camera NGAY, trước khi gọi API
          void handleScanned(hit.data)
        }
      }
      raf = requestAnimationFrame(loop)
    }

    // Tab ẩn: tắt camera (riêng tư + tiết kiệm). Quay lại và vẫn đang quét: bật lại.
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        if (phaseRef.current === 'scanning' || phaseRef.current === 'starting') {
          pausedRef.current = true
          stop()
        }
      } else if (pausedRef.current) {
        pausedRef.current = false
        setPhase('starting')
        setAttempt((n) => n + 1)
      }
    }

    void begin()
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisibility)
      stop()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- vòng tự quản; `hasOrg`/router đọc qua closure mới mỗi lần restart
  }, [attempt])

  // Đếm ngược của thẻ xác nhận — THUẦN hiển thị. Hạn cứng do server giữ (bấm Xác nhận sau hạn vẫn nhận AUTH_017).
  useEffect(() => {
    if (phase !== 'confirm') return
    const id = setInterval(() => {
      if (!expiresAtRef.current) return
      const remaining = secondsLeft(expiresAtRef.current, Date.now())
      setLeft(remaining)
      if (remaining <= 0) setPhase('expired')
    }, 1000)
    return () => clearInterval(id)
  }, [phase])

  function rescan() {
    setErrorKey(null)
    setRequest(null)
    setBusy(false)
    setPhase('starting')
    setAttempt((n) => n + 1)
  }

  async function decide(action: 'approve' | 'deny') {
    if (!request || busy) return
    setBusy(true)
    const res = action === 'approve' ? await approveQrLogin(request.id) : await denyQrLogin(request.id)
    setBusy(false)
    // AUTH_020 sau khi ta đã gửi `approve` MỘT lần nghĩa là lượt đã được duyệt rồi — coi là thành công, không hiện lỗi.
    if (res.ok || (action === 'approve' && res.errorCode === 'AUTH_020')) {
      setPhase(action === 'approve' ? 'approved' : 'denied')
      return
    }
    if (res.errorCode === 'AUTH_017') {
      setPhase('expired')
      return
    }
    setErrorKey(errorMessageKeyForCode(res.errorCode))
    setPhase('scanError')
  }

  const formatter = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' })
  const cameraKey = {
    insecure: 'cameraInsecure',
    denied: 'cameraDenied',
    none: 'cameraNone',
    busy: 'cameraBusy',
    generic: 'cameraGeneric',
  } as const

  const showVideo = phase === 'starting' || phase === 'scanning'

  return (
    <dialog
      ref={dialogRef}
      className={w.dialog}
      aria-labelledby="qr-scan-title"
      onClose={() => {
        stopRef.current()
        onClose()
      }}
      onClick={(e) => {
        // Click vào nền (chính phần tử <dialog>, không phải nội dung bên trong) → đóng.
        if (e.target === dialogRef.current) dialogRef.current?.close()
      }}
    >
      <div className={w.body}>
        <h2 id="qr-scan-title" className={w.title}>
          {t('title')}
        </h2>

        <div className={showVideo ? w.videoWrap : w.videoHidden}>
          {/* Không lật gương: bộ giải mã đọc khung gốc, lật chỉ là hiển thị và làm mã chữ trông ngược. */}
          <video ref={videoRef} className={w.video} muted playsInline />
          <div className={w.frame} aria-hidden />
          <p className={w.videoHint}>{phase === 'starting' ? t('starting') : t('hint')}</p>
        </div>

        {phase === 'resolving' ? <p className={w.note}>{t('resolving')}</p> : null}

        {phase === 'confirm' && request ? (
          <div className={w.confirm}>
            <p className={w.note}>{t('confirmLead')}</p>
            <dl className={w.meta}>
              <div className={w.metaRow}>
                <dt>{t('deviceLabel')}</dt>
                <dd>{request.deviceName ?? '—'}</dd>
              </div>
              <div className={w.metaRow}>
                <dt>{t('ipLabel')}</dt>
                <dd>{request.ip ?? '—'}</dd>
              </div>
              <div className={w.metaRow}>
                <dt>{t('timeLabel')}</dt>
                <dd>{formatter.format(new Date(request.requestedAt))}</dd>
              </div>
            </dl>
            <div className={w.codeBox}>
              <span className={w.codeLabel}>{t('codeLabel')}</span>
              <span className={w.code}>{request.verifyCode}</span>
              <span className={w.codeHint}>{t('codeHint')}</span>
            </div>
            <p className={w.note} role="status">
              {t('expiresIn', { seconds: left })}
            </p>
            <p className={w.warning}>{t('warning')}</p>
            <div className={w.actions}>
              {/* Hai nút KHOÁ khi `busy`: bấm đôi Xác nhận gửi hai lệnh, lệnh hai nhận AUTH_020. */}
              <button className={w.primary} type="button" disabled={busy} onClick={() => decide('approve')}>
                {t('approve')}
              </button>
              <button className={w.secondary} type="button" disabled={busy} onClick={() => decide('deny')}>
                {t('deny')}
              </button>
            </div>
          </div>
        ) : null}

        {phase === 'approved' ? <p className={w.success}>{t('approved')}</p> : null}
        {phase === 'denied' ? <p className={w.note}>{t('denied')}</p> : null}
        {phase === 'expired' ? <p className={w.error}>{t('expired')}</p> : null}
        {phase === 'unknownCode' ? <p className={w.error}>{t('unknownCode')}</p> : null}
        {phase === 'attendanceCode' ? <p className={w.error}>{t('attendanceCode')}</p> : null}
        {phase === 'alreadyInOrg' ? <p className={w.note}>{t('alreadyInOrg')}</p> : null}
        {phase === 'scanError' && errorKey ? (
          <p className={w.error} role="alert">
            {tErrors(errorKey)}
          </p>
        ) : null}
        {phase === 'cameraError' ? (
          <p className={w.error} role="alert">
            {t(cameraKey[problem])}
          </p>
        ) : null}

        <div className={w.footer}>
          {phase === 'expired' || phase === 'scanError' || phase === 'unknownCode' ? (
            <button className={w.secondary} type="button" onClick={rescan}>
              {t('scanAgain')}
            </button>
          ) : null}
          <button className={w.secondary} type="button" onClick={() => dialogRef.current?.close()}>
            {t('close')}
          </button>
        </div>
      </div>
    </dialog>
  )
}
