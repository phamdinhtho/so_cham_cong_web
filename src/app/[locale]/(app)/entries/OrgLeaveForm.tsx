'use client'

import { useState, useTransition } from 'react'
import { useTranslations } from 'next-intl'
import { createLeave, cancelLeave } from './leave-actions'
import { ButtonSpinner } from '@/components/Spinner'
import { errorMessageKeyForCode } from '@/lib/api-errors'
import { LEAVE_TYPES, type LeaveBalance, type LeaveRequest, type LeaveType } from '@/lib/org-leave'
import s from './OrgApprovalQueue.module.css'

/**
 * Form **xin nghỉ** của chính người xem + danh sách đơn của họ — O8 REQ-3, REQ-7.
 *
 * 🔴 Quỹ phép còn lại hiện **ngay trên form**, trước khi gửi. Bắt người dùng
 * gửi rồi mới nhận `ORG_028` là bắt họ đoán — và con số họ cần để quyết định
 * (nghỉ 3 ngày hay 2) thì server đã biết sẵn.
 */
export function OrgLeaveForm({
  balance,
  mine,
}: {
  balance: LeaveBalance | null
  mine: LeaveRequest[]
}) {
  const t = useTranslations('org')
  const tErrors = useTranslations('errors')
  const [open, setOpen] = useState(false)
  const [type, setType] = useState<LeaveType>('annual')
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [halfDay, setHalfDay] = useState(false)
  const [reason, setReason] = useState('')
  const [errorKey, setErrorKey] = useState<string | null>(null)
  /** Nút vừa bấm — mấy nút Huỷ đơn và nút Gửi dùng chung `pending`. */
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  // Nửa ngày chỉ có nghĩa với đơn MỘT ngày (CHECK ở DB cũng giữ luật này).
  const sameDay = start !== '' && start === end
  const effectiveHalfDay = halfDay && sameDay

  const submit = () => {
    setErrorKey(null)
    setBusyKey('send')
    startTransition(async () => {
      const res = await createLeave({
        leave_type: type,
        start_date: start,
        end_date: end,
        half_day: effectiveHalfDay,
        reason,
      })
      if (res.ok) {
        setOpen(false)
        setStart('')
        setEnd('')
        setHalfDay(false)
        setReason('')
        return
      }
      setErrorKey(errorMessageKeyForCode(res.errorCode))
    })
  }

  return (
    <section className={s.queue} aria-label={t('leaveMineTitle')}>
      <h2 className={s.title}>{t('leaveMineTitle')}</h2>

      {balance && (
        <p className={s.detail}>
          {t('leaveBalanceLine', {
            remaining: balance.remaining,
            quota: balance.quota,
            year: balance.year,
          })}
          {/* 0.6 / REQ-3.2 — nói ra số ngày trả lại vì đã đi làm, không âm thầm cộng. */}
          {balance.returned_days ? <> · {t('leaveReturnedDays', { n: balance.returned_days })}</> : null}
        </p>
      )}

      <ul className={s.list}>
        {mine.map((l) => (
          <li key={l.id} className={s.row}>
            <div className={s.meta}>
              <span className={s.name}>
                {t(`leaveType.${l.leave_type}`)} ·{' '}
                {l.start_date === l.end_date ? l.start_date : `${l.start_date} → ${l.end_date}`}
              </span>
              <span className={s.detail}>
                {t(`leaveStatus.${l.status}`)}
                {l.decision_note ? ` — ${l.decision_note}` : ''}
              </span>
            </div>
            {/* Người xin chỉ huỷ được đơn CHƯA duyệt — đơn đã duyệt có thể đã
                sinh ngày vắng và đã đi vào kế hoạch của cả đội. */}
            {l.status === 'pending' && (
              <div className={s.actions}>
                <button
                  type="button"
                  className={s.reject}
                  disabled={pending}
                  aria-busy={pending && busyKey === `cancel:${l.id}`}
                  onClick={() => {
                    setErrorKey(null)
                    setBusyKey(`cancel:${l.id}`)
                    startTransition(async () => {
                      const res = await cancelLeave(l.id)
                      if (!res.ok) setErrorKey(errorMessageKeyForCode(res.errorCode))
                    })
                  }}
                >
                  {pending && busyKey === `cancel:${l.id}` ? <ButtonSpinner /> : null}
                  {t('leaveCancel')}
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>

      <button type="button" className={s.approve} disabled={pending} onClick={() => setOpen((v) => !v)}>
        {t('leaveRequestNew')}
      </button>

      {open && (
        <div className={s.reasonRow}>
          <select
            className={s.reasonInput}
            aria-label={t('leaveTypeLabel')}
            value={type}
            onChange={(e) => setType(e.target.value as LeaveType)}
          >
            {LEAVE_TYPES.map((lt) => (
              <option key={lt} value={lt}>
                {t(`leaveType.${lt}`)}
              </option>
            ))}
          </select>
          <input
            type="date"
            className={s.reasonInput}
            aria-label={t('leaveFrom')}
            value={start}
            onChange={(e) => {
              setStart(e.target.value)
              // Chọn ngày bắt đầu mà chưa có ngày kết thúc thì mặc định cùng
              // ngày — phần lớn đơn là nghỉ một ngày.
              if (!end) setEnd(e.target.value)
            }}
          />
          <input
            type="date"
            className={s.reasonInput}
            aria-label={t('leaveTo')}
            value={end}
            min={start || undefined}
            onChange={(e) => setEnd(e.target.value)}
          />
          <label className={s.detail}>
            <input
              type="checkbox"
              checked={effectiveHalfDay}
              disabled={!sameDay}
              onChange={(e) => setHalfDay(e.target.checked)}
            />{' '}
            {t('leaveHalfDay')}
          </label>
          <input
            type="text"
            className={s.reasonInput}
            value={reason}
            maxLength={1000}
            placeholder={t('leaveReasonLabel')}
            onChange={(e) => setReason(e.target.value)}
          />
          <button
            type="button"
            className={s.approve}
            disabled={pending || !start || !end}
            aria-busy={pending && busyKey === 'send'}
            onClick={submit}
          >
            {pending && busyKey === 'send' ? <ButtonSpinner /> : null}
            {t('leaveSend')}
          </button>
          {errorKey && (
            <p className={s.error} role="alert">
              {tErrors(errorKey)}
            </p>
          )}
        </div>
      )}
    </section>
  )
}
