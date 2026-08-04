'use client'

import { useState, useTransition } from 'react'
import { useTranslations } from 'next-intl'
import { clockIn, clockOut, deleteOrgEntry } from './org-entry-actions'
import { errorMessageKeyForCode } from '@/lib/api-errors'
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
}

export interface OpenShiftInfo {
  id: string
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

  const onClockIn = () => {
    if (!workTypeId) return
    setError(null)
    startTransition(async () => {
      const r = await clockIn(workTypeId)
      if (!r.ok) fail(r.errorCode, r.details)
    })
  }

  const onClockOut = () => {
    if (!openShift) return
    setError(null)
    startTransition(async () => {
      const r = await clockOut(openShift.id)
      if (!r.ok) fail(r.errorCode, r.details)
    })
  }

  const onCancel = () => {
    if (!openShift) return
    // `confirm` là đủ ở đây: huỷ ca là xoá MỀM + có nhật ký, hối lại được —
    // cùng lý do với nút Xoá của OrgEntryRowForm.
    if (!window.confirm(t('cancelConfirm', { time: openShift.clockInHhmm }))) return
    setError(null)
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
              <button className={s.primary} onClick={onClockOut} disabled={pending}>
                {t('clockOut')}
              </button>
            ) : null}
            <button className={s.ghost} onClick={onCancel} disabled={pending}>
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
          <button className={s.primary} onClick={onClockIn} disabled={pending || !workTypeId}>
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
