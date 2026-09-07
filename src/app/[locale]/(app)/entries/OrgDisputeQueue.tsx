'use client'

import { useState, useTransition } from 'react'
import { useTranslations } from 'next-intl'
import { useRouter } from '@/i18n/navigation'
import { resolveDispute, rejectDispute } from './dispute-actions'
import { ButtonSpinner } from '@/components/Spinner'
import { errorMessageKeyForCode } from '@/lib/api-errors'
import type { EntryDispute } from '@/lib/org-disputes'
import s from './OrgApprovalQueue.module.css'

/**
 * Khối **"Báo sai chờ xử lý (n)"** trên `/entries` — O21
 * (`../../../../../../specs/org_entry_dispute/` REQ-3, REQ-4).
 *
 * Đặt **cạnh** `OrgApprovalQueue`, không mở route mới: luật của O21 là *"người
 * quản lý chỉ nên có một chỗ để xử lý mọi việc"*. Dùng lại CSS Module của khối
 * duyệt vì hai khối là **cùng một loại việc** — người dùng phải thấy chúng
 * giống nhau, và hai file CSS song song sẽ trôi khỏi nhau.
 *
 * ⚠️ Nơi gọi quyết bằng `canWriteEntries(role)`, **không** `canApproveEntries`:
 * kết cục thật của một báo sai là **sửa bản ghi**, và duyệt công thì phụ thuộc
 * `approval_mode` của tổ chức còn việc này thì không.
 */
export function OrgDisputeQueue({ items }: { items: EntryDispute[] }) {
  const t = useTranslations('org')
  const tErrors = useTranslations('errors')
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  /** Hàng đang mở ô ghi chú + hành động sẽ chạy khi bấm Xác nhận. */
  const [openId, setOpenId] = useState<string | null>(null)
  const [mode, setMode] = useState<'resolve' | 'reject'>('resolve')
  const [note, setNote] = useState('')
  const [noteMissing, setNoteMissing] = useState(false)
  const [errorKey, setErrorKey] = useState<string | null>(null)

  if (items.length === 0) return null

  const handleResult = (res: { ok: boolean; errorCode?: string }) => {
    if (res.ok) {
      setOpenId(null)
      setNote('')
      setErrorKey(null)
      return
    }
    setErrorKey(errorMessageKeyForCode(res.errorCode))
    // ORG_026 = người khác vừa xử trước. Nhánh lỗi không revalidate, nên tự
    // refresh thay vì để hàng đã đóng nằm lại chờ người dùng F5.
    if (res.errorCode === 'ORG_026') router.refresh()
  }

  const confirm = (id: string) => {
    // Chặn TRƯỚC khi gửi (REQ-4/4.1) — người dùng không nên nhận một 400.
    if (!note.trim()) {
      setNoteMissing(true)
      return
    }
    setErrorKey(null)
    startTransition(async () =>
      handleResult(
        mode === 'resolve' ? await resolveDispute(id, note) : await rejectDispute(id, note),
      ),
    )
  }

  const openFor = (id: string, next: 'resolve' | 'reject') => {
    setOpenId((current) => (current === id && mode === next ? null : id))
    setMode(next)
    setNote('')
    setNoteMissing(false)
  }

  return (
    <section className={s.queue} aria-label={t('disputeQueueTitle', { count: items.length })}>
      <h2 className={s.title}>{t('disputeQueueTitle', { count: items.length })}</h2>
      <ul className={s.list}>
        {items.map((item) => (
          <li key={item.id} className={s.row}>
            <div className={s.meta}>
              <span className={s.name}>
                {item.member.display_name ?? t('attendanceUnknownMember')}
              </span>
              <span className={s.detail}>
                {item.date} · {t(`disputeReason.${item.reason_code}`)}
              </span>
              {/* Ghi chú của người báo là nội dung chính của một dòng — nó nói
                  vì sao họ cho là sai. Không có thì không render dòng trống. */}
              {item.note && <span className={s.source}>{item.note}</span>}
            </div>
            <div className={s.actions}>
              <button
                type="button"
                className={s.approve}
                disabled={pending}
                onClick={() => openFor(item.id, 'resolve')}
              >
                {t('disputeResolve')}
              </button>
              <button
                type="button"
                className={s.reject}
                disabled={pending}
                onClick={() => openFor(item.id, 'reject')}
              >
                {t('disputeReject')}
              </button>
            </div>
            {openId === item.id && (
              <div className={s.reasonRow}>
                <input
                  type="text"
                  className={s.reasonInput}
                  value={note}
                  maxLength={1000}
                  placeholder={
                    mode === 'resolve' ? t('disputeResolveNoteLabel') : t('disputeRejectNoteLabel')
                  }
                  aria-invalid={noteMissing || undefined}
                  onChange={(e) => {
                    setNote(e.target.value)
                    if (noteMissing) setNoteMissing(false)
                  }}
                />
                <button
                  type="button"
                  className={mode === 'resolve' ? s.approve : s.reject}
                  disabled={pending}
                  aria-busy={pending}
                  onClick={() => confirm(item.id)}
                >
                  {pending ? <ButtonSpinner /> : null}
                  {t('disputeConfirm')}
                </button>
                {noteMissing && (
                  <p className={s.error} role="alert">
                    {t('disputeNoteRequired')}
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
