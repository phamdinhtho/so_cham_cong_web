'use client'

import { useTranslations } from 'next-intl'
import { useId, useState, useTransition } from 'react'
import { ButtonSpinner } from '@/components/Spinner'
import { errorMessageKeyForCode } from '@/lib/api-errors'
import type { OrgAbsence } from '@/lib/org-absences'
import { markAbsence, removeAbsence } from './org-absence-actions'
import s from './OrgDayEntries.module.css'

/**
 * Hàng của nhân sự **hưởng lương tháng** ở `/entries` — O17 REQ-3, REQ-4.
 *
 * ══════════════════════════════════════════════════════════════════════════════
 * 🔴 KHÔNG có ô nhập giờ. Đó là điểm khác biệt, không phải thiếu sót.
 * ══════════════════════════════════════════════════════════════════════════════
 *
 * Với nhóm khoán, câu hỏi của màn này là *"hôm nay người này làm bao nhiêu"*. Với nhóm
 * lương tháng, câu hỏi là *"hôm nay người này có vắng không"* — và mặc định là **không**.
 *
 * Đưa cho họ một ô nhập giờ sẽ mời gọi Chủ chấm công đủ 26 ngày/tháng cho đúng nhóm mà
 * cả epic này tồn tại để **khỏi phải chấm** — và số giờ đó cũng không đi vào công thức
 * nào cả, nên nó là dữ liệu chết ngay lúc nhập.
 */
export function OrgAbsenceRow({
  memberId,
  date,
  absence,
  canWrite,
}: {
  memberId: string
  date: string
  /** Dấu vắng **đã có** của đúng ngày này, nếu có. */
  absence: OrgAbsence | null
  canWrite: boolean
}) {
  const t = useTranslations('org')
  const tErrors = useTranslations('errors')
  const uid = useId()
  const [reason, setReason] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  function mark(event: React.FormEvent) {
    event.preventDefault()
    setMessage(null)
    /*
     * Chặn **trước khi gửi** (REQ-3.2). Server cũng chặn, nhưng để người dùng bấm rồi
     * nhận một lỗi cho một thứ ta biết trước là sai thì không có lý do gì.
     */
    if (!reason.trim()) {
      setMessage(t('absenceReasonRequired'))
      return
    }
    startTransition(async () => {
      const r = await markAbsence(memberId, date, reason)
      if (r.ok) setReason('')
      else setMessage(tErrors(errorMessageKeyForCode(r.errorCode)))
    })
  }

  function unmark() {
    if (!absence) return
    setMessage(null)
    startTransition(async () => {
      const r = await removeAbsence(absence.id)
      if (!r.ok) setMessage(tErrors(errorMessageKeyForCode(r.errorCode)))
    })
  }

  if (absence) {
    return (
      <div className={s.absenceMarked}>
        <span className={s.absenceLabel}>
          {/* 0.6 / REQ-2.3 — bị bản ghi công thay thế: không trừ, nói ra thay vì ẩn. */}
          {absence.superseded_by_entry_id ? t('absenceSuperseded') : t('absenceDeducted')} · {absence.reason}
        </span>
        {canWrite ? (
          <button
            className={s.absenceUndo}
            type="button"
            onClick={unmark}
            disabled={pending}
            aria-busy={pending}
          >
            {pending ? <ButtonSpinner /> : null}
            {t('absenceRemove')}
          </button>
        ) : null}
        {message ? <p className={s.absenceNote}>{message}</p> : null}
      </div>
    )
  }

  /*
   * Không có dấu = **đi làm bình thường**. Nói ra bằng chữ thay vì để trống: một hàng
   * trống ở màn này, với nhóm khoán, nghĩa là "chưa chấm" — đúng nghĩa ngược lại.
   */
  if (!canWrite) return <p className={s.noEntry}>{t('absenceNone')}</p>

  return (
    <form className={s.absenceForm} onSubmit={mark}>
      <label className={s.absenceField} htmlFor={`${uid}-reason`}>
        <span className={s.srOnly}>{t('absenceReasonLabel')}</span>
        <input
          id={`${uid}-reason`}
          className={s.absenceInput}
          type="text"
          maxLength={255}
          placeholder={t('absenceReasonLabel')}
          value={reason}
          disabled={pending}
          onChange={(e) => setReason(e.target.value)}
        />
      </label>
      <button className={s.absenceMark} type="submit" disabled={pending} aria-busy={pending}>
        {pending ? <ButtonSpinner /> : null}
        {t('absenceMark')}
      </button>
      {message ? <p className={s.absenceNote}>{message}</p> : null}
    </form>
  )
}
