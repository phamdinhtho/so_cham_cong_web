'use client'

import { useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { getQrToken, rotateQrSecret } from '../../qr-actions'
import { errorMessageKeyForCode } from '@/lib/api-errors'
import s from './qr.module.css'

/**
 * Ảnh QR động + đồng hồ đếm ngược + nút Đổi mã — `org_qr_clock` REQ-2.
 *
 * ## Nhịp poll đi theo `expires_in_seconds`, không hardcode 60
 *
 * Server nói mã còn sống bao lâu; hẹn đúng lúc đó (+300ms đệm) là mã trên
 * màn hình không bao giờ hiển thị quá hạn quá nửa giây. Hardcode 60s thì mở
 * trang giữa bucket là hiển thị mã chết tới 59 giây.
 *
 * ## Toàn bộ vòng poll nằm TRONG một effect
 *
 * Không `useCallback` tự-gọi-lại (linter chặn vòng tự tham chiếu, và ref-gán-
 * lúc-render cũng bị chặn). `version` state là nút tái khởi động vòng —
 * `rotate` tăng nó để lấy mã mới ngay.
 *
 * ## `qrcode` dynamic import
 *
 * Chỉ màn này cần thư viện — render **SVG string**, không canvas (ADR).
 */
export function OrgQrDisplay({
  workplaceId,
  canRotate,
}: {
  workplaceId: string
  canRotate: boolean
}) {
  const t = useTranslations('orgQr')
  const tErrors = useTranslations('errors')
  const [svg, setSvg] = useState<string | null>(null)
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null)
  const [errorKey, setErrorKey] = useState<string | null>(null)
  const [rotating, setRotating] = useState(false)
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | null = null

    async function refresh() {
      const res = await getQrToken(workplaceId)
      if (cancelled) return
      if (!res.ok || !res.token || res.expiresIn == null) {
        setErrorKey(errorMessageKeyForCode(res.errorCode))
        // Loi mang thoang qua khong duoc giet man hinh o quay — thu lai sau 5s.
        timer = setTimeout(refresh, 5_000)
        return
      }
      const QRCode = (await import('qrcode')).default
      const rendered = await QRCode.toString(res.token, {
        type: 'svg',
        errorCorrectionLevel: 'M',
        margin: 1,
      })
      if (cancelled) return
      setErrorKey(null)
      setSvg(rendered)
      setSecondsLeft(res.expiresIn)
      timer = setTimeout(refresh, res.expiresIn * 1000 + 300)
    }

    refresh()
    // Dong ho dem nguoc thuan hien thi — nhip that do `refresh` giu.
    const tick = setInterval(
      () => setSecondsLeft((v) => (v == null || v <= 0 ? v : v - 1)),
      1000,
    )
    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
      clearInterval(tick)
    }
  }, [workplaceId, version])

  const rotate = async () => {
    // Xac nhan bang confirm() he thong: man nay chay tren tablet o quay,
    // mot dialog tu dung la du — va "ma cu vo hieu ngay" phai duoc noi ra.
    if (!window.confirm(t('rotateConfirm'))) return
    setRotating(true)
    const res = await rotateQrSecret(workplaceId)
    setRotating(false)
    if (!res.ok) {
      setErrorKey(errorMessageKeyForCode(res.errorCode))
      return
    }
    // Tai khoi dong vong poll de lay ma MOI ngay, khong cho het bucket cu.
    setVersion((v) => v + 1)
  }

  return (
    <div className={s.display}>
      {svg ? (
        // SVG do thu vien `qrcode` sinh tu token cua chinh minh — khong phai
        // HTML nguoi dung. Day la cach render duy nhat khong can canvas.
        <div className={s.qr} dangerouslySetInnerHTML={{ __html: svg }} />
      ) : (
        <div className={s.qrPlaceholder} aria-busy="true" />
      )}
      {secondsLeft != null && (
        <p className={s.countdown}>{t('expiresIn', { seconds: secondsLeft })}</p>
      )}
      <p className={s.hint}>{t('scanHint')}</p>
      {errorKey && (
        <p className={s.error} role="alert">
          {tErrors(errorKey)}
        </p>
      )}
      {canRotate && (
        <button type="button" className={s.rotate} disabled={rotating} onClick={rotate}>
          {t('rotate')}
        </button>
      )}
    </div>
  )
}
