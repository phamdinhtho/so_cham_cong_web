'use client'

import { useState, useTransition } from 'react'
import { useTranslations } from 'next-intl'
import { useRouter } from '@/i18n/navigation'
import { approveLeave, rejectLeave } from './leave-actions'
import { ButtonSpinner } from '@/components/Spinner'
import { errorMessageKeyForCode } from '@/lib/api-errors'
import type { LeaveRequest } from '@/lib/org-leave'
import s from './OrgApprovalQueue.module.css'

/**
 * Khối **"Đơn nghỉ chờ duyệt (n)"** trên `/entries` — O8 REQ-4.
 *
 * Khối **thứ ba** cạnh duyệt công (O3) và báo sai (O21). Ba loại việc khác
 * nhau, nhưng trong đầu người quản lý chúng là **một hàng chờ**: sáng ra mở một
 * trang, xử lý hết, đóng lại.
 *
 * ⚠️ `canWriteEntries`, KHÔNG `canApproveEntries` — cùng ranh giới đã dùng cho
 * báo sai. Duyệt công phụ thuộc `approval_mode`; duyệt đơn nghỉ thì không.
 */
export function OrgLeaveQueue({ items }: { items: LeaveRequest[] }) {
  const t = useTranslations('org')
  const tErrors = useTranslations('errors')
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [rejectingId, setRejectingId] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [noteMissing, setNoteMissing] = useState(false)
  const [errorKey, setErrorKey] = useState<string | null>(null)
  /** Nút vừa bấm — để vòng quay chỉ hiện ở đúng nút đó, không hiện trên cả hàng chờ. */
  const [busyKey, setBusyKey] = useState<string | null>(null)

  if (items.length === 0) return null

  const handleResult = (res: { ok: boolean; errorCode?: string }) => {
    if (res.ok) {
      setRejectingId(null)
      setNote('')
      setErrorKey(null)
      return
    }
    setErrorKey(errorMessageKeyForCode(res.errorCode))
    // ORG_029 = người khác vừa xử trước; ORG_010 = kỳ vừa bị chốt sổ. Cả hai
    // làm danh sách trên màn thành cũ, nên tự refresh thay vì bắt người dùng F5.
    if (res.errorCode === 'ORG_029' || res.errorCode === 'ORG_010') router.refresh()
  }

  const rangeLabel = (item: LeaveRequest) => {
    const base =
      item.start_date === item.end_date
        ? item.start_date
        : `${item.start_date} → ${item.end_date}`
    return item.half_day ? `${base} · ${t('leaveHalfDay')}` : base
  }

  return (
    <section className={s.queue} aria-label={t('leaveQueueTitle', { count: items.length })}>
      <h2 className={s.title}>{t('leaveQueueTitle', { count: items.length })}</h2>
      <ul className={s.list}>
        {items.map((item) => (
          <li key={item.id} className={s.row}>
            <div className={s.meta}>
              <span className={s.name}>
                {item.member.display_name ?? t('attendanceUnknownMember')}
              </span>
              <span className={s.detail}>
                {t(`leaveType.${item.leave_type}`)} · {rangeLabel(item)} ·{' '}
                {t('leaveDaysCount', { n: item.days })}
              </span>
              {item.reason && <span className={s.source}>{item.reason}</span>}
            </div>
            <div className={s.actions}>
              <button
                type="button"
                className={s.approve}
                disabled={pending}
                aria-busy={pending && busyKey === `approve:${item.id}`}
                onClick={() => {
                  setErrorKey(null)
                  setBusyKey(`approve:${item.id}`)
                  startTransition(async () => handleResult(await approveLeave(item.id)))
                }}
              >
                {pending && busyKey === `approve:${item.id}` ? <ButtonSpinner /> : null}
                {t('leaveApprove')}
              </button>
              <button
                type="button"
                className={s.reject}
                disabled={pending}
                onClick={() => {
                  setRejectingId((current) => (current === item.id ? null : item.id))
                  setNote('')
                  setNoteMissing(false)
                }}
              >
                {t('leaveReject')}
              </button>
            </div>
            {rejectingId === item.id && (
              <div className={s.reasonRow}>
                <input
                  type="text"
                  className={s.reasonInput}
                  value={note}
                  maxLength={1000}
                  placeholder={t('leaveRejectNoteLabel')}
                  aria-invalid={noteMissing || undefined}
                  onChange={(e) => {
                    setNote(e.target.value)
                    if (noteMissing) setNoteMissing(false)
                  }}
                />
                <button
                  type="button"
                  className={s.reject}
                  disabled={pending}
                  aria-busy={pending && busyKey === `reject:${item.id}`}
                  onClick={() => {
                    // Chặn TRƯỚC khi gửi — người dùng không nên nhận một 400.
                    if (!note.trim()) {
                      setNoteMissing(true)
                      return
                    }
                    setErrorKey(null)
                    setBusyKey(`reject:${item.id}`)
                    startTransition(async () => handleResult(await rejectLeave(item.id, note)))
                  }}
                >
                  {pending && busyKey === `reject:${item.id}` ? <ButtonSpinner /> : null}
                  {t('leaveRejectConfirm')}
                </button>
                {noteMissing && (
                  <p className={s.error} role="alert">
                    {t('leaveRejectNoteRequired')}
                  </p>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
      {errorKey && (
        <p className={s.error} role="alert">
          {tErrors(errorKey)}
        </p>
      )}
    </section>
  )
}
