'use client'

import { useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import {
  getQrShiftCandidates,
  getQrToken,
  rotateQrSecret,
  type QrGeoFix,
  type QrShiftCandidate,
} from '../../qr-actions'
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

/**
 * Toa do hien tai cua THIET BI DANG HIEN MA — REQ-9 (dot 2).
 *
 * `null` = khong lay duoc (tu choi quyen / timeout / trinh duyet khong ho tro).
 * Nguoi goi hien khoi giai thich + nut Thu lai, KHONG poll lai.
 *
 * ⚠️ `navigator.geolocation` chi chay tren secure context. Vercel la HTTPS nen
 * production on; `localhost` cung duoc coi la secure nen dev van kiem duoc.
 */
/**
 * Khoảng cách theo đơn vị NGƯỜI ĐỌC ĐƯỢC — REQ-9.
 *
 * 🔴 In thẳng số mét ra `1143504 m` là đúng kỹ thuật, không ai đọc nổi — mà
 * đây đúng là câu người điều hành phải đọc để quyết định bước lại gần hay
 * sửa bán kính. Bắt được trên máy ảo 2026-09-11. Cùng khuôn `format_distance`
 * của backend.
 */
function formatDistanceM(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1).replace('.', ',')} km`;
}

function currentGeoFix(): Promise<QrGeoFix | null> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return Promise.resolve(null)
  }
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracyM: pos.coords.accuracy,
        }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 12_000 },
    )
  })
}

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
  /** `org_qr_clock` REQ-10 — mode static thi KHONG dem nguoc, KHONG poll. */
  const [isStatic, setIsStatic] = useState(false)
  /** REQ-9 — quyen vi tri bi tu choi/timeout: khoi giai thich + nut Thu lai. */
  const [geoDenied, setGeoDenied] = useState(false)
  /** Chi tiet `ORG_061` de dung cau co so met that. */
  const [range, setRange] = useState<{ distance: number; radius: number; name: string } | null>(null)
  /** O7 vòng 3b — buổi ca chọn được cho mã động, và buổi đang chọn (`null` = không theo ca). */
  const [candidates, setCandidates] = useState<QrShiftCandidate[]>([])
  const [shiftId, setShiftId] = useState<string | null>(null)
  const [shiftGone, setShiftGone] = useState(false)

  useEffect(() => {
    let cancelled = false
    getQrShiftCandidates(workplaceId).then((rows) => {
      if (!cancelled) setCandidates(rows)
    })
    return () => {
      cancelled = true
    }
  }, [workplaceId, version])

  useEffect(() => {
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | null = null

    async function refresh() {
      /*
       * REQ-9 (đợt 2) — geofence trên chính thiết bị hiện mã. Toạ độ chỉ lấy
       * được ở Client Component, nên lấy ở đây rồi truyền xuống Server Action.
       * Cùng API trình duyệt mà `OrgWorkplaceManager` đã dùng để điền toạ độ
       * chi nhánh — không cần package nào.
       */
      const fix = await currentGeoFix()
      if (cancelled) return
      if (!fix) {
        setGeoDenied(true)
        setErrorKey('orgQrGeoDenied')
        // ⛔ Không hẹn poll lại: quyền bị từ chối thì thử bao nhiêu lần cũng vậy.
        return
      }
      setGeoDenied(false)

      const res = await getQrToken(workplaceId, fix, shiftId)
      if (cancelled) return
      // Vòng 3b — buổi đang chọn vừa bị xoá / hết giờ: về mã không theo ca, nói ra vì sao.
      if (!res.ok && shiftId && res.errorCode !== 'ORG_061' && res.errorCode !== 'ORG_062') {
        setShiftGone(true)
        setShiftId(null)
        return
      }
      if (!res.ok || !res.token) {
        setErrorKey(errorMessageKeyForCode(res.errorCode))
        const d = res.details
        setRange(
          res.errorCode === 'ORG_061' && d
            ? {
                distance: Math.round(Number(d.distance_m ?? 0)),
                radius: Math.round(Number(d.radius_m ?? 0)),
                name: String(d.workplace_name ?? ''),
              }
            : null,
        )
        /*
         * Loi mang thoang qua khong duoc giet man hinh o quay — thu lai sau 5s.
         *
         * ⛔ NHUNG khong thu lai voi loi vi tri: dung ngoai ban kinh hay diem
         * chua khai toa do thi poll bao nhieu lan cung vay, chi ton pin tablet.
         */
        if (res.errorCode !== 'ORG_061' && res.errorCode !== 'ORG_062') {
          timer = setTimeout(refresh, 5_000)
        }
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
      setRange(null)
      setSvg(rendered)
      /*
       * 🔴 HỒI QUY đã sửa 2026-09-11: trước đó `expiresIn == null` rơi vào
       * nhánh LỖI ở trên, nên chế độ mã cố định làm màn này hiện câu lỗi thay
       * vì mã — VÀ gọi server mỗi 5 giây mãi mãi.
       *
       * `null` là giá trị HỢP LỆ của chế độ `static`, không phải lỗi.
       */
      const staticMode = res.expiresIn == null
      setIsStatic(staticMode)
      setSecondsLeft(res.expiresIn ?? null)
      if (!staticMode) {
        timer = setTimeout(refresh, (res.expiresIn as number) * 1000 + 300)
      }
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
  }, [workplaceId, version, shiftId])

  const selectedShift = candidates.find((c) => c.id === shiftId) ?? null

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
      {/* O7 vòng 3b REQ-18 — mã động gắn buổi ca; mã cố định in dán tường thì không theo ca. */}
      {!isStatic && candidates.length > 0 && (
        <label className={s.hint}>
          {t('shiftPicker')}{' '}
          <select
            value={shiftId ?? ''}
            onChange={(event) => {
              setShiftGone(false)
              setShiftId(event.target.value || null)
            }}
          >
            <option value="">{t('shiftNone')}</option>
            {candidates.map((c) => (
              <option key={c.id} value={c.id}>
                {c.work_type_name}
                {c.shift_start && c.shift_end ? ` · ${c.shift_start}–${c.shift_end}` : ''} ·{' '}
                {c.date.slice(8, 10)}/{c.date.slice(5, 7)}
              </option>
            ))}
          </select>
        </label>
      )}
      {shiftGone && (
        <p className={s.error} role="alert">
          {t('shiftGone')}
        </p>
      )}
      {svg ? (
        // SVG do thu vien `qrcode` sinh tu token cua chinh minh — khong phai
        // HTML nguoi dung. Day la cach render duy nhat khong can canvas.
        <div className={s.qr} dangerouslySetInnerHTML={{ __html: svg }} />
      ) : (
        <div className={s.qrPlaceholder} aria-busy="true" />
      )}
      {selectedShift && !isStatic && (
        <p className={s.countdown}>
          {t('shiftCodeOf', {
            name: selectedShift.work_type_name,
            date: `${selectedShift.date.slice(8, 10)}/${selectedShift.date.slice(5, 7)}`,
          })}
        </p>
      )}
      {secondsLeft != null && (
        <p className={s.countdown}>{t('expiresIn', { seconds: secondsLeft })}</p>
      )}
      {/*
        Chế độ mã CỐ ĐỊNH: bỏ vòng đếm mà không thay gì vào chỗ đó thì màn
        trông như đang treo. Hai dòng này là thứ thay chỗ, không phải trang trí.
      */}
      {isStatic && (
        <>
          <p className={s.countdown}>{t('staticLabel')}</p>
          <p className={s.hint}>{t('staticHint')}</p>
        </>
      )}
      {!isStatic && <p className={s.hint}>{t('scanHint')}</p>}
      {errorKey && (
        <p className={s.error} role="alert">
          {/*
            🔴 Câu lỗi vị trí mang SỐ THẬT: người mở màn là người điều hành, họ
            cần biết thiếu bao nhiêu mét để bước lại gần hay sửa bán kính.
          */}
          {range
            ? t('outOfRange', {
                name: range.name,
                distance: formatDistanceM(range.distance),
                radius: range.radius,
              })
            : tErrors(errorKey)}
        </p>
      )}
      {(range != null || geoDenied) && (
        <button type="button" className={s.rotate} onClick={() => setVersion((v) => v + 1)}>
          {t('retry')}
        </button>
      )}
      {canRotate && (
        <button type="button" className={s.rotate} disabled={rotating} onClick={rotate}>
          {t('rotate')}
        </button>
      )}
    </div>
  )
}
