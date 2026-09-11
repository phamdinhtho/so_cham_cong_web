'use client'

import { useState, useTransition } from 'react'
import { useTranslations } from 'next-intl'
import { useRouter } from '@/i18n/navigation'
import { approveOrgEntry, rejectOrgEntry } from './org-entry-actions'
import { ButtonSpinner } from '@/components/Spinner'
import { errorMessageKeyForCode } from '@/lib/api-errors'
import s from './OrgApprovalQueue.module.css'

/**
 * Khối **"Chờ duyệt (n)"** trên `/entries` — `../../specs/org_entry_approval/`
 * REQ-4. Chỉ được render khi `canApproveEntries(role, mode)` (REQ-4.2 — nơi gọi
 * quyết, server vẫn giữ luật); không có gì chờ thì **không render** (trang
 * entries đã đủ đông, một khối trống không đáng chỗ — khác app, nơi màn duyệt
 * là màn riêng có empty state).
 *
 * Dữ liệu là **cả kỳ** chứa ngày đang xem, không riêng ngày — bản ghi chờ của
 * tuần trước vẫn phải hiện, nếu không nó chỉ được thấy khi ai đó mở đúng ngày đó.
 *
 * `'use client'` vì useTransition + ô lý do từ chối. Item đến từ Server
 * Component dưới dạng dữ liệu phẳng (tên đã tra sẵn) — component này không tự
 * fetch gì.
 */
export interface ApprovalQueueItem {
  id: string
  /** `yyyy-MM-dd` */
  date: string
  memberName: string
  workTypeName: string
  hours: number
  /**
   * Vì sao chờ duyệt — server đặt lúc ghi. `null` = pending cũ trước migration.
   * Ba nhãn sau thêm 06/09: trước đó `suspect_device` (chấm từ máy chưa đăng ký) chỉ
   * hiện "Chờ duyệt" chung, Chủ không biết vì sao — mà đó là lúc cần biết nhất.
   */
  pendingSource: 'self' | 'out_of_window' | 'out_of_branch' | 'suspect_device' | 'suspect_location' | 'missing_clock_out' | 'unverified_out' | null
  /** Câu server giải thích (vd. "Chấm từ thiết bị chưa đăng ký — …"), hiện dưới nhãn. */
  statusReason: string | null
}

export function OrgApprovalQueue({ items }: { items: ApprovalQueueItem[] }) {
  const t = useTranslations('org')
  const tErrors = useTranslations('errors')
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  /** Hàng đang mở ô lý do từ chối — một hàng một lúc, mở hàng khác là reset. */
  const [rejectingId, setRejectingId] = useState<string | null>(null)
  const [reason, setReason] = useState('')
  const [reasonMissing, setReasonMissing] = useState(false)
  const [errorKey, setErrorKey] = useState<string | null>(null)
  /** Nút vừa bấm — để vòng quay chỉ hiện ở đúng nút đó, không hiện trên cả hàng chờ. */
  const [busyKey, setBusyKey] = useState<string | null>(null)

  if (items.length === 0) return null

  const SOURCE_KEY = {
    self: 'approvalSourceSelf',
    out_of_window: 'approvalSourceOutOfWindow',
    // org_branches REQ-14.3 — thiếu dòng này KHÔNG làm vỡ: giá trị lạ rơi vào
    // `approvalSourceUnknown` ngay dưới. Nên nó hỏng **im lặng** — bản ghi vẫn chờ
    // duyệt, chỉ là người duyệt không biết vì sao.
    out_of_branch: 'approvalSourceOutOfBranch',
    suspect_device: 'approvalSourceSuspectDevice',
    suspect_location: 'approvalSourceSuspectLocation',
    missing_clock_out: 'approvalSourceMissingClockOut',
    unverified_out: 'approvalSourceUnverifiedOut',
  } as const
  const sourceLabel = (source: ApprovalQueueItem['pendingSource']) =>
    source && source in SOURCE_KEY
      ? t(SOURCE_KEY[source as keyof typeof SOURCE_KEY])
      : t('approvalSourceUnknown')

  const handleResult = (res: { ok: boolean; errorCode?: string }) => {
    if (res.ok) {
      setRejectingId(null)
      setReason('')
      setErrorKey(null)
      return
    }
    setErrorKey(errorMessageKeyForCode(res.errorCode))
    // ORG_016 = người khác vừa xử trước — revalidate không chạy ở nhánh lỗi,
    // tự refresh để danh sách hết cũ thay vì bắt người dùng F5.
    if (res.errorCode === 'ORG_016') router.refresh()
  }

  const approve = (id: string) => {
    setErrorKey(null)
    setBusyKey(`approve:${id}`)
    startTransition(async () => handleResult(await approveOrgEntry(id)))
  }

  const confirmReject = (id: string) => {
    // Chặn TRƯỚC khi gửi (REQ-3.2) — trim để chuỗi toàn khoảng trắng không lọt.
    if (!reason.trim()) {
      setReasonMissing(true)
      return
    }
    setErrorKey(null)
    setBusyKey(`reject:${id}`)
    startTransition(async () => handleResult(await rejectOrgEntry(id, reason)))
  }

  return (
    <section className={s.queue} aria-label={t('approvalQueueTitle', { count: items.length })}>
      <h2 className={s.title}>{t('approvalQueueTitle', { count: items.length })}</h2>
      <ul className={s.list}>
        {items.map((item) => (
          <li key={item.id} className={s.row}>
            <div className={s.meta}>
              <span className={s.name}>{item.memberName}</span>
              <span className={s.detail}>
                {item.date} · {item.workTypeName} · {item.hours}h
              </span>
              <span className={s.source}>{sourceLabel(item.pendingSource)}</span>
              {item.statusReason && <span className={s.detail}>{item.statusReason}</span>}
            </div>
            <div className={s.actions}>
              <button
                type="button"
                className={s.approve}
                disabled={pending}
                aria-busy={pending && busyKey === `approve:${item.id}`}
                onClick={() => approve(item.id)}
              >
                {pending && busyKey === `approve:${item.id}` ? <ButtonSpinner /> : null}
                {t('approvalApprove')}
              </button>
              <button
                type="button"
                className={s.reject}
                disabled={pending}
                onClick={() => {
                  setRejectingId((current) => (current === item.id ? null : item.id))
                  setReason('')
                  setReasonMissing(false)
                }}
              >
                {t('approvalReject')}
              </button>
            </div>
            {rejectingId === item.id && (
              <div className={s.reasonRow}>
                <input
                  type="text"
                  className={s.reasonInput}
                  value={reason}
                  maxLength={255}
                  placeholder={t('approvalRejectReasonLabel')}
                  aria-invalid={reasonMissing || undefined}
                  onChange={(e) => {
                    setReason(e.target.value)
                    if (reasonMissing) setReasonMissing(false)
                  }}
                />
                <button
                  type="button"
                  className={s.reject}
                  disabled={pending}
                  aria-busy={pending && busyKey === `reject:${item.id}`}
                  onClick={() => confirmReject(item.id)}
                >
                  {pending && busyKey === `reject:${item.id}` ? <ButtonSpinner /> : null}
                  {t('approvalRejectConfirm')}
                </button>
                {reasonMissing && (
                  <p className={s.error} role="alert">
                    {t('approvalRejectReasonRequired')}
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
