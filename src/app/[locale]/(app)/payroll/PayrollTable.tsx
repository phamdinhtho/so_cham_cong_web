'use client'

import { useMemo, useState, useTransition } from 'react'
import { useRouter } from '@/i18n/navigation'
import { ButtonSpinner } from '@/components/Spinner'
import { markPaid, bulkMark, unmark } from './actions'
import s from './payroll.module.css'

/**
 * Bảng quỹ lương — Client Component vì có nút/hộp xác nhận; **chuỗi truyền
 * qua props** từ page (không thêm namespace vào `clientMessages`).
 *
 * Đánh dấu "đã trả" là MỘT chạm không hỏi lại (K3 — có đường hoàn tác là
 * "Bỏ dấu"); bỏ dấu dùng xác nhận 2 chạm tại chỗ; bulk có hộp liệt kê
 * danh sách + tổng trước khi chạy (REQ-1.4 "thấy trước").
 */

export interface PayrollRow {
  member_id: string
  display_name: string
  current_net: number | null
  settlement: null | {
    id: string
    net_amount: number
    paid_at: string
    paid_by_name: string
    mismatch: boolean
  }
}

interface Strings {
  colMember: string
  colNet: string
  colStatus: string
  statusPaid: string
  statusUnpaid: string
  paidByPrefix: string
  mismatchBadge: string
  mismatchPaid: string
  mismatchCurrent: string
  uncomputable: string
  markButton: string
  unmarkButton: string
  unmarkConfirm: string
  bulkButton: string
  bulkTitle: string
  bulkTotal: string
  bulkSkippedZero: string
  bulkSkippedNegative: string
  bulkConfirm: string
  bulkCancel: string
  errUnknown: string
  errAlreadyPaid: string
  errUncomputable: string
}

const fmtDate = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/')

export function PayrollTable({
  locale,
  anchor,
  rows,
  strings: tr,
}: {
  locale: string
  anchor: string
  rows: PayrollRow[]
  strings: Strings
}) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [confirmUnmark, setConfirmUnmark] = useState<string | null>(null)
  const [bulkOpen, setBulkOpen] = useState(false)
  /** Nút vừa bấm — `isPending` là MỘT cờ cho cả bảng, không có nó thì cả cột nút quay. */
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const num = useMemo(() => new Intl.NumberFormat(locale), [locale])

  const errorText = (code?: string) =>
    code === 'ORG_042' ? tr.errAlreadyPaid : code === 'ORG_044' ? tr.errUncomputable : tr.errUnknown

  function run(work: () => Promise<{ ok: boolean; errorCode?: string }>, key: string) {
    setError(null)
    setBusyKey(key)
    startTransition(async () => {
      const result = await work()
      if (!result.ok) setError(errorText(result.errorCode))
      // revalidatePath ở action đã làm dữ liệu server mới; refresh kéo nó về.
      router.refresh()
    })
  }

  // F-096/F-068 — `> 0`, không phải `!== 0`: số ÂM nghĩa là nhân sự đang nợ tổ
  // chức (ứng nhiều hơn công). Đóng dấu "đã trả" lên đó là ghi một câu sai vào
  // sổ, và hàng settlement thì bất biến. Backend cũng bỏ qua (`skipped_negative`).
  const unpaid = rows.filter((r) => !r.settlement && r.current_net !== null && r.current_net > 0)
  const zeroCount = rows.filter((r) => !r.settlement && r.current_net === 0).length
  const negCount = rows.filter(
    (r) => !r.settlement && r.current_net !== null && r.current_net < 0,
  ).length
  const bulkTotal = unpaid.reduce((sum, r) => sum + (r.current_net ?? 0), 0)

  return (
    <div className={s.tableWrap}>
      <div className={s.toolbar}>
        {/*
          Vòng quay ở ĐÂY, không phải ở nút xác nhận trong hộp thoại: nút đó gọi
          `setBulkOpen(false)` ngay trước `run()`, nên nó biến mất trong cùng lần bấm
          và vòng quay của nó không kịp vẽ. Nút này là thứ người dùng còn nhìn thấy
          suốt lượt gọi server.
        */}
        {unpaid.length > 0 && (
          <button
            className={s.primary}
            disabled={isPending}
            aria-busy={isPending && busyKey === 'bulk'}
            onClick={() => setBulkOpen(true)}
          >
            {isPending && busyKey === 'bulk' ? <ButtonSpinner /> : null}
            {tr.bulkButton} ({unpaid.length})
          </button>
        )}
        {error && (
          <p className={s.error} role="alert">
            {error}
          </p>
        )}
      </div>

      <table className={s.table}>
        <thead>
          <tr>
            <th>{tr.colMember}</th>
            <th className={s.money}>{tr.colNet}</th>
            <th>{tr.colStatus}</th>
            <th aria-label="" />
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.member_id}>
              <td>{row.display_name}</td>
              <td className={s.money} data-label={tr.colNet}>
                {row.current_net === null ? (
                  <span className={s.warn} title={tr.uncomputable}>
                    {tr.uncomputable}
                  </span>
                ) : (
                  num.format(row.current_net)
                )}
              </td>
              <td data-label={tr.colStatus}>
                {row.settlement ? (
                  <span className={s.paid}>
                    ✓ {tr.statusPaid} {fmtDate(row.settlement.paid_at)}
                    <small>
                      {tr.paidByPrefix} {row.settlement.paid_by_name}
                    </small>
                    {row.settlement.mismatch && (
                      <span
                        className={s.mismatch}
                        title={`${tr.mismatchPaid} ${num.format(row.settlement.net_amount)} · ${tr.mismatchCurrent} ${row.current_net === null ? '—' : num.format(row.current_net)}`}
                      >
                        {tr.mismatchBadge}
                      </span>
                    )}
                  </span>
                ) : (
                  <span className={s.unpaidText}>{tr.statusUnpaid}</span>
                )}
              </td>
              <td className={s.actions}>
                {row.settlement ? (
                  confirmUnmark === row.settlement.id ? (
                    <button
                      className={s.danger}
                      disabled={isPending}
                      aria-busy={isPending && busyKey === `unmark:${row.member_id}`}
                      onClick={() => {
                        setConfirmUnmark(null)
                        run(() => unmark(row.settlement!.id), `unmark:${row.member_id}`)
                      }}
                    >
                      {isPending && busyKey === `unmark:${row.member_id}` ? <ButtonSpinner /> : null}
                      {tr.unmarkConfirm}
                    </button>
                  ) : (
                    <button
                      className={s.ghost}
                      disabled={isPending}
                      /* Cùng lý do với nút trả hàng loạt: nút xác nhận gọi
                         `setConfirmUnmark(null)` trước `run()` nên nó tự biến mất, và
                         hàng rơi về đúng nút này trong lúc server còn đang chạy. */
                      aria-busy={isPending && busyKey === `unmark:${row.member_id}`}
                      onClick={() => setConfirmUnmark(row.settlement!.id)}
                      onBlur={() => setConfirmUnmark(null)}
                    >
                      {isPending && busyKey === `unmark:${row.member_id}` ? <ButtonSpinner /> : null}
                      {tr.unmarkButton}
                    </button>
                  )
                ) : (
                  row.current_net !== null && (
                    <button
                      className={s.primary}
                      disabled={isPending}
                      aria-busy={isPending && busyKey === `mark:${row.member_id}`}
                      onClick={() => run(() => markPaid(row.member_id, anchor), `mark:${row.member_id}`)}
                    >
                      {isPending && busyKey === `mark:${row.member_id}` ? <ButtonSpinner /> : null}
                      {tr.markButton}
                    </button>
                  )
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {bulkOpen && (
        <div className={s.dialogBackdrop} role="dialog" aria-modal="true" aria-label={tr.bulkTitle}>
          <div className={s.dialog}>
            <h2>{tr.bulkTitle}</h2>
            <ul className={s.bulkList}>
              {unpaid.map((r) => (
                <li key={r.member_id}>
                  <span>{r.display_name}</span>
                  <span className={s.money}>{num.format(r.current_net ?? 0)}</span>
                </li>
              ))}
            </ul>
            <p className={s.bulkTotal}>
              {tr.bulkTotal}: <strong>{num.format(bulkTotal)}</strong>
            </p>
            {zeroCount > 0 && <p className={s.bulkNote}>{tr.bulkSkippedZero.replace('{count}', String(zeroCount))}</p>}
            {negCount > 0 && (
              <p className={s.bulkNote}>{tr.bulkSkippedNegative.replace('{count}', String(negCount))}</p>
            )}
            <div className={s.dialogActions}>
              <button className={s.ghost} disabled={isPending} onClick={() => setBulkOpen(false)}>
                {tr.bulkCancel}
              </button>
              <button
                className={s.primary}
                disabled={isPending}
                aria-busy={isPending && busyKey === 'bulk'}
                onClick={() => {
                  setBulkOpen(false)
                  run(() => bulkMark(anchor), 'bulk')
                }}
              >
                {isPending && busyKey === 'bulk' ? <ButtonSpinner /> : null}
                {tr.bulkConfirm}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
