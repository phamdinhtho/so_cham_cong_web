'use client'

import { useId, useState, useTransition } from 'react'
import { useTranslations } from 'next-intl'
import { lockPeriod, unlockPeriod } from '@/app/[locale]/(app)/overview/period-lock-actions'
import { ButtonSpinner } from '@/components/Spinner'
import { errorMessageKeyForCode } from '@/lib/api-errors'
import s from './OrgPeriodLockPanel.module.css'

/**
 * Nút **Chốt sổ** / **Mở khoá** + dialog nhập lý do — O5b W4.
 *
 * `'use client'` vì hai việc: `useTransition` (trạng thái chờ trên nút) và **ô nhập lý do**
 * của dialog mở khoá.
 *
 * ## ⚠️ Chuỗi đi qua PROPS, không `useTranslations` cho namespace `orgPeriodLock`
 *
 * Namespace đó **cố ý không** nằm trong `clientMessages` của `[locale]/layout.tsx` — thêm
 * vào là nhồi payload vào **mọi** trang cho một khối mà chỉ Chủ/Kế toán dùng. Cùng khuôn
 * `PrintOptionsBar`, `NewsletterForm`, `MemberActions`.
 *
 * 📌 Ngoại lệ: `errors` **có** trong `clientMessages` (mọi form client cần nó), nên câu lỗi
 * đọc bằng `useTranslations('errors')` như các component khác.
 */
export function OrgPeriodLockActions({
  anchor,
  lockId,
  canLock,
  canUnlock,
  labels,
}: {
  anchor: string
  /** `null` = kỳ chưa khoá. */
  lockId: string | null
  canLock: boolean
  canUnlock: boolean
  labels: {
    lockAction: string
    unlockAction: string
    lockConfirmTitle: string
    lockConfirmBody: string
    /** O25 REQ-3 — có giá trị = kỳ có ngày cả đội trống; hiện ĐỎ trong dialog chốt. */
    lockWarnEmptyDays?: string
    unlockConfirmTitle: string
    unlockConfirmBody: string
    unlockReasonLabel: string
    unlockReasonRequired: string
  }
}) {
  const tErrors = useTranslations('errors')
  const reasonId = useId()
  const [pending, startTransition] = useTransition()
  const [dialog, setDialog] = useState<'none' | 'lock' | 'unlock'>('none')
  const [reason, setReason] = useState('')
  const [errorKey, setErrorKey] = useState<string | null>(null)
  /** ORG_017 — số bản ghi chờ duyệt chặn chốt sổ (org_entry_approval REQ-6). */
  const [pendingCount, setPendingCount] = useState<number | null>(null)
  /**
   * Lỗi "chưa nhập lý do" giữ **riêng**, không dùng `errorKey`.
   *
   * Nó là lỗi của **ô nhập** và phải hiện ngay cạnh ô đó; `errorKey` là lỗi của **thao
   * tác** (từ server). Gộp một chỗ thì câu "phải ghi lý do" hiện ở cuối panel, xa ô nhập.
   */
  const [reasonMissing, setReasonMissing] = useState(false)

  const close = () => {
    setDialog('none')
    setReason('')
    setReasonMissing(false)
  }

  const runLock = () => {
    setErrorKey(null)
    setPendingCount(null)
    startTransition(async () => {
      const res = await lockPeriod(anchor)
      if (res.ok) close()
      else {
        setErrorKey(errorMessageKeyForCode(res.errorCode))
        setPendingCount(res.pendingCount ?? null)
      }
    })
  }

  const runUnlock = () => {
    /*
     * 🔴 Chặn **TRƯỚC** khi gửi (REQ-3) — không để người dùng nhận 400 sau khi đã bấm xác
     * nhận. Cùng luật `entry_audit_log` REQ-2.1 đã áp cho "Chủ sửa bản ghi phải nêu lý do".
     *
     * `trim()` rồi mới kiểm: chuỗi toàn khoảng trắng dài hơn 0 nên nó sẽ **lọt** qua một
     * phép kiểm `!reason`.
     */
    if (!reason.trim()) {
      setReasonMissing(true)
      return
    }
    if (!lockId) return
    setErrorKey(null)
    startTransition(async () => {
      const res = await unlockPeriod(lockId, reason)
      if (res.ok) close()
      else setErrorKey(errorMessageKeyForCode(res.errorCode))
    })
  }

  return (
    <>
      <div className={s.actions}>
        {/* Không có quyền ⇒ KHÔNG render (REQ-7), không làm mờ. */}
        {!lockId && canLock && (
          <button type="button" className={s.primary} disabled={pending} onClick={() => setDialog('lock')}>
            {labels.lockAction}
          </button>
        )}
        {lockId && canUnlock && (
          <button type="button" className={s.ghost} disabled={pending} onClick={() => setDialog('unlock')}>
            {labels.unlockAction}
          </button>
        )}
      </div>

      {errorKey && (
        <p className={s.error} role="alert">
          {/* ORG_017 kèm số lượng — copy của `errors` là câu chung, số đính sau
              để không phải luồn label interpolate qua props (labels là chuỗi
              server dựng sẵn, count chỉ biết lúc runtime). */}
          {tErrors(errorKey)}
          {pendingCount != null ? ` (${pendingCount})` : ''}
        </p>
      )}

      {dialog === 'lock' && (
        <div className={s.dialog} role="dialog" aria-modal="true" aria-label={labels.lockConfirmTitle}>
          <p className={s.dialogTitle}>{labels.lockConfirmTitle}</p>
          <p className={s.dialogBody}>{labels.lockConfirmBody}</p>
          {/* O25 REQ-3 — kỳ có ngày cả đội trống: gần như chắc là quên chấm.
              CẢNH BÁO, không chặn (ngày nghỉ chung cả đội là hợp lệ). */}
          {labels.lockWarnEmptyDays && (
            <p className={s.dialogWarn} role="alert">
              {labels.lockWarnEmptyDays}
            </p>
          )}
          <div className={s.dialogActions}>
            <button type="button" className={s.primary} disabled={pending} aria-busy={pending} onClick={runLock}>
              {pending ? <ButtonSpinner /> : null}
              {labels.lockAction}
            </button>
            <button type="button" className={s.ghost} disabled={pending} onClick={close}>
              {/* Nhãn "đóng" dùng lại chữ của chính hành động đối nghịch — không thêm key. */}
              ✕
            </button>
          </div>
        </div>
      )}

      {dialog === 'unlock' && (
        <div className={s.dialog} role="dialog" aria-modal="true" aria-label={labels.unlockConfirmTitle}>
          <p className={s.dialogTitle}>{labels.unlockConfirmTitle}</p>
          {/*
            🔴 Câu này phải nói **thẳng** rằng số liệu đã dùng để trả lương (REQ-2.1), không
            phải "Bạn có chắc không?". Một câu hỏi chung chung không cho người dùng thông tin
            nào để quyết định — cùng bài học `data_safety` đã ghi cho dialog ghi đè.
          */}
          <p className={s.dialogWarn}>{labels.unlockConfirmBody}</p>
          <label className={s.label} htmlFor={reasonId}>
            {labels.unlockReasonLabel}
          </label>
          <textarea
            id={reasonId}
            className={s.textarea}
            value={reason}
            rows={3}
            maxLength={500}
            aria-invalid={reasonMissing || undefined}
            onChange={(e) => {
              setReason(e.target.value)
              if (reasonMissing) setReasonMissing(false)
            }}
          />
          {reasonMissing && (
            <p className={s.error} role="alert">
              {labels.unlockReasonRequired}
            </p>
          )}
          <div className={s.dialogActions}>
            <button type="button" className={s.danger} disabled={pending} aria-busy={pending} onClick={runUnlock}>
              {pending ? <ButtonSpinner /> : null}
              {labels.unlockAction}
            </button>
            <button type="button" className={s.ghost} disabled={pending} onClick={close}>
              ✕
            </button>
          </div>
        </div>
      )}
    </>
  )
}
