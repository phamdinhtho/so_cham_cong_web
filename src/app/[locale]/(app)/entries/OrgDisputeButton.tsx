'use client'

import { useState, useTransition } from 'react'
import { useTranslations } from 'next-intl'
import { createDispute } from './dispute-actions'
import { ButtonSpinner } from '@/components/Spinner'
import { errorMessageKeyForCode } from '@/lib/api-errors'
import { DISPUTE_REASONS, type DisputeReason, type EntryDispute } from '@/lib/org-disputes'
import s from './OrgApprovalQueue.module.css'

/**
 * Nút **"Báo sai"** trên hàng của CHÍNH người xem — O21 REQ-1.
 *
 * 🔴 Hiện cả khi ngày đó **không có bản ghi nào** (REQ-1.2). Đó không phải ca lề:
 * *"hôm đó tôi có đi làm mà chẳng thấy công nào"* là khiếu nại thường gặp nhất, và
 * nếu nút chỉ mọc cạnh một bản ghi thì đúng người cần nó nhất lại không có nút.
 *
 * ⚠️ Đang có báo sai `pending` cho ngày này thì **thay** nút bằng dòng trạng thái —
 * gửi cái thứ hai sẽ nhận `ORG_025`, và một nút chỉ dẫn tới lỗi là một nút sai.
 * Đã xử lý thì hiện luôn kết cục + ghi chú. O10 (2026-08-07) đã có trung tâm
 * thông báo, nhưng đẩy thật hoãn vô thời hạn — người báo vẫn phải tự mở web/app,
 * nên đừng bắt họ mở thêm một màn nữa để biết kết quả.
 */
export function OrgDisputeButton({
  date,
  entryId,
  existing,
}: {
  date: string
  /** Bản ghi đầu tiên của ngày, nếu có — chỉ là thông tin kèm theo. */
  entryId: string | null
  existing: EntryDispute | null
}) {
  const t = useTranslations('org')
  const tErrors = useTranslations('errors')
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState<DisputeReason>('missing_entry')
  const [note, setNote] = useState('')
  const [errorKey, setErrorKey] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  /*
   * 🔴 CHỈ hàng `pending` mới THAY nút. Hàng đã đóng thì hiện kết cục **và vẫn
   * để nút lại**: backend cho báo lại cùng ngày sau khi cái cũ hết `pending`
   * (unique index chỉ áp cho `pending`), và "xử lý xong mà vẫn còn sai" là
   * chuyện có thật.
   *
   * Bản đầu ẩn nút với mọi `existing` — tức web tự chặn một việc server cho
   * phép, và người dùng không có cách nào báo tiếp ngoài gọi điện. Đúng cái O21
   * tồn tại để bỏ. Playwright bắt được 2026-08-06.
   */
  if (existing?.status === 'pending') {
    return <span className={s.source}>{t('disputeStatePending')}</span>
  }
  const outcome = existing ? (
    <span className={s.source}>
      {t(existing.status === 'resolved' ? 'disputeStateResolved' : 'disputeStateRejected', {
        note: existing.resolution_note ?? '',
      })}
    </span>
  ) : null

  const submit = () => {
    setErrorKey(null)
    startTransition(async () => {
      const res = await createDispute({
        date,
        reason_code: reason,
        // `missing_entry` cố ý KHÔNG gửi entry_id kể cả khi ngày có bản ghi —
        // người dùng đang nói "thiếu MỘT công", neo vào bản ghi có sẵn là sai chủ thể.
        entry_id: reason === 'missing_entry' ? null : entryId,
        note,
      })
      if (res.ok) {
        setOpen(false)
        setNote('')
        return
      }
      setErrorKey(errorMessageKeyForCode(res.errorCode))
    })
  }

  return (
    <>
      {outcome}
      <button type="button" className={s.reject} disabled={pending} onClick={() => setOpen((v) => !v)}>
        {t('disputeReport')}
      </button>
      {open && (
        <div className={s.reasonRow}>
          <select
            className={s.reasonInput}
            aria-label={t('disputeReasonLabel')}
            value={reason}
            onChange={(e) => setReason(e.target.value as DisputeReason)}
          >
            {DISPUTE_REASONS.map((r) => (
              <option key={r} value={r}>
                {t(`disputeReason.${r}`)}
              </option>
            ))}
          </select>
          <input
            type="text"
            className={s.reasonInput}
            value={note}
            maxLength={1000}
            placeholder={t('disputeNoteLabel')}
            onChange={(e) => setNote(e.target.value)}
          />
          <button
            type="button"
            className={s.approve}
            disabled={pending}
            aria-busy={pending}
            onClick={submit}
          >
            {pending ? <ButtonSpinner /> : null}
            {t('disputeSend')}
          </button>
          {errorKey && (
            <p className={s.error} role="alert">
              {tErrors(errorKey)}
            </p>
          )}
        </div>
      )}
    </>
  )
}
