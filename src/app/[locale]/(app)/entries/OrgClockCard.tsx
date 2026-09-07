'use client'

import { useState, useTransition } from 'react'
import { useTranslations } from 'next-intl'
import { clockIn, clockOut, deleteOrgEntry } from './org-entry-actions'
import { ButtonSpinner } from '@/components/Spinner'
import { errorMessageKeyForCode } from '@/lib/api-errors'
import { getWebDeviceId } from '@/lib/device'
import s from './OrgClockCard.module.css'

/**
 * Thẻ tự chấm giờ vào–ra của CHÍNH người đang xem — O23 W6
 * (`specs/clock_in_out/design.web.md`).
 *
 * ## Vì sao là text tĩnh "từ HH:mm", không phải đồng hồ chạy
 *
 * Đồng hồ đếm giây cần `setInterval` + re-render mỗi giây cho một thông tin
 * không ai cần chính xác tới giây; và RTL không render được cây RSC bao quanh
 * nên không có test nào giữ nó. Giờ vào + trạng thái là đủ để trả lời câu
 * hỏi thật: *"tôi đã bấm chưa?"*.
 *
 * ## Trạng thái sau khi bấm
 *
 * Không giữ bản sao entry ở client: action `revalidatePath` xong thì RSC cha
 * tải lại và truyền `openShift` mới xuống — một nguồn sự thật. Chỉ giữ
 * `error` cục bộ (nó không sống trong dữ liệu server).
 *
 * ## `ORG_013` xử lý TẠI CHỖ (K7)
 *
 * Copy generic trong `errors` là lưới đỡ; ở đây có `details` (khung giờ) nên
 * in được *"Ngoài khung giờ chấm (08:00–17:30)"* — cùng khuôn `ContactForm`
 * xử lý `AUTH_007` tại chỗ.
 */

export interface ClockWorkTypeOption {
  id: string
  name: string
  /** O6a — ca này đòi gửi vị trí trình duyệt khi Vào/Tan ca. */
  requireLocation?: boolean
}

export interface OpenShiftInfo {
  id: string
  /** O6a — ca đang mở có đòi vị trí ở chiều RA không (tra từ loại công). */
  requireLocation?: boolean
  /** 'HH:mm' giờ VN — server trả ISO, cha đổi qua `hhmmFromIso`. */
  clockInHhmm: string
  lateMinutes: number
  /** Server tính (ngưỡng 16h) — qua ngưỡng thì nút Tan ca vô nghĩa, chỉ còn Huỷ/sửa tay. */
  missingClockOut: boolean
}

export function OrgClockCard({
  openShift,
  workTypes,
}: {
  openShift: OpenShiftInfo | null
  /** Loại công org CHƯA lưu trữ — chấm mới không được dùng hàng archive. */
  workTypes: ClockWorkTypeOption[]
}) {
  const t = useTranslations('orgClock')
  const tErrors = useTranslations('errors')
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [workTypeId, setWorkTypeId] = useState(workTypes[0]?.id ?? '')
  /** Nút vừa bấm — Tan ca và Huỷ ca hiện cùng lúc và dùng chung `pending`. */
  const [busyKey, setBusyKey] = useState<string | null>(null)

  const fail = (errorCode?: string, details?: Record<string, unknown>) => {
    if (errorCode === 'ORG_013' && details?.shift_start && details?.shift_end) {
      setError(
        t('outOfWindow', {
          start: String(details.shift_start),
          end: String(details.shift_end),
        }),
      )
      return
    }
    setError(tErrors(errorMessageKeyForCode(errorCode)))
  }

  /**
   * O6a REQ-5 — vị trí trình duyệt cho ca bật cờ. Trả `null` khi bị chặn/
   * timeout (đã setError — người dùng cần câu "bật vị trí cho trang" chứ
   * không phải 400 chung chung của server).
   */
  const getGeo = () =>
    new Promise<{ lat: number; lng: number; accuracy_m: number } | null>((resolve) => {
      if (!navigator.geolocation) {
        setError(t('geoUnavailable'))
        resolve(null)
        return
      }
      navigator.geolocation.getCurrentPosition(
        (pos) =>
          resolve({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy_m: Math.round(pos.coords.accuracy),
          }),
        () => {
          setError(t('geoDenied'))
          resolve(null)
        },
        { enableHighAccuracy: true, timeout: 12_000 },
      )
    })

  const onClockIn = () => {
    if (!workTypeId) return
    setError(null)
    setBusyKey('clockIn')
    startTransition(async () => {
      const needGeo = workTypes.find((w) => w.id === workTypeId)?.requireLocation === true
      let geo: { lat: number; lng: number; accuracy_m: number } | null = null
      if (needGeo) {
        geo = await getGeo()
        if (!geo) return
      }
      const r = await clockIn(workTypeId, null, geo, getWebDeviceId())
      if (!r.ok) fail(r.errorCode, r.details)
    })
  }

  const onClockOut = () => {
    if (!openShift) return
    setError(null)
    setBusyKey('clockOut')
    startTransition(async () => {
      let geo: { lat: number; lng: number; accuracy_m: number } | null = null
      if (openShift.requireLocation === true) {
        geo = await getGeo()
        if (!geo) return
      }
      const r = await clockOut(openShift.id, geo, getWebDeviceId())
      if (!r.ok) fail(r.errorCode, r.details)
    })
  }

  const onCancel = () => {
    if (!openShift) return
    // `confirm` là đủ ở đây: huỷ ca là xoá MỀM + có nhật ký, hối lại được —
    // cùng lý do với nút Xoá của OrgEntryRowForm.
    if (!window.confirm(t('cancelConfirm', { time: openShift.clockInHhmm }))) return
    setError(null)
    setBusyKey('cancel')
    startTransition(async () => {
      // `reason` tự điền: Chủ tự huỷ ca của mình cũng đi qua luật "Owner
      // xoá bản ghi phải có lý do" — cùng lý do reason "Tự tan ca" ở backend.
      const r = await deleteOrgEntry(openShift.id, t('cancel'))
      if (!r.ok) fail(r.errorCode)
    })
  }

  // Không có loại công nào để chấm (tổ chức mới chưa khai) → không render gì:
  // màn `/entries` đã có empty state hướng dẫn tạo loại công (K6), thẻ này
  // không lặp lại lời nhắc đó.
  if (!openShift && workTypes.length === 0) return null

  return (
    <section className={s.card} aria-label={t('title')}>
      {openShift ? (
        <>
          <div className={s.status}>
            <span className={openShift.missingClockOut ? s.badgeWarn : s.badgeOpen}>
              {openShift.missingClockOut ? t('missingOut') : t('openBadge')}
            </span>
            <span className={s.since}>{t('openSince', { time: openShift.clockInHhmm })}</span>
            {openShift.lateMinutes > 0 ? (
              <span className={s.late}>{t('lateBadge', { n: openShift.lateMinutes })}</span>
            ) : null}
          </div>
          <div className={s.actions}>
            {/* Quá 16h thì server từ chối Tan ca (ORG_014) — ẩn nút để không mời
                người dùng bấm vào một lỗi; đường xử lý là sửa tay ở hàng bản ghi. */}
            {!openShift.missingClockOut ? (
              <button
                className={s.primary}
                onClick={onClockOut}
                disabled={pending}
                aria-busy={pending && busyKey === 'clockOut'}
              >
                {pending && busyKey === 'clockOut' ? <ButtonSpinner /> : null}
                {t('clockOut')}
              </button>
            ) : null}
            <button
              className={s.ghost}
              onClick={onCancel}
              disabled={pending}
              aria-busy={pending && busyKey === 'cancel'}
            >
              {pending && busyKey === 'cancel' ? <ButtonSpinner /> : null}
              {t('cancel')}
            </button>
          </div>
        </>
      ) : (
        <div className={s.actions}>
          {workTypes.length > 1 ? (
            <select
              className={s.select}
              value={workTypeId}
              onChange={(e) => setWorkTypeId(e.target.value)}
              disabled={pending}
              aria-label={t('pickWorkType')}
            >
              {workTypes.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          ) : null}
          <button
            className={s.primary}
            onClick={onClockIn}
            disabled={pending || !workTypeId}
            aria-busy={pending && busyKey === 'clockIn'}
          >
            {pending && busyKey === 'clockIn' ? <ButtonSpinner /> : null}
            {t('clockIn')}
          </button>
        </div>
      )}
      {error ? (
        <p className={s.error} role="alert">
          {error}
        </p>
      ) : null}
    </section>
  )
}
