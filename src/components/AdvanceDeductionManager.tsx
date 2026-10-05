'use client'

import { useTranslations } from 'next-intl'
import { useState, useTransition } from 'react'
import {
  createAdvanceDeduction,
  deleteAdvanceDeduction,
  updateAdvanceDeduction,
  type ActionResult,
} from '@/app/[locale]/(app)/advance-deductions/actions'
import { LinkPendingSwap } from '@/components/LinkPending'
import { ButtonSpinner } from '@/components/Spinner'
import { Link } from '@/i18n/navigation'
import { errorMessageKeyForCode } from '@/lib/api-errors'
import type { AdvanceDeduction } from '@/lib/models'
import { deductionRuleLabel } from '@/lib/stats'
import {
  AdvanceDeductionForm,
  type AdvanceDeductionFormValues,
} from './AdvanceDeductionForm'
import s from './AdvanceDeductionManager.module.css'

/**
 * Danh sách tạm ứng / khoản trừ của kỳ đang xem + form thêm/sửa (REQ-1, REQ-2,
 * REQ-7).
 *
 * `items` LUÔN lấy từ props (Server Component truyền xuống), không copy vào
 * state — cùng lý do đã ghi ở `WorkTypeManager`: sau mỗi Server Action,
 * `revalidatePath` render lại Server Component và props tự cập nhật. Copy vào
 * state là tự tạo 2 nguồn sự thật rồi lệch nhau.
 *
 * Chuyển kỳ bằng `<Link>` (URL `?anchor=`), không phải state — back/forward của
 * browser hoạt động đúng và link chia sẻ được.
 */
export function AdvanceDeductionManager({
  locale,
  items,
  amounts,
  totalAdvance,
  totalDeduction,
  prevHref,
  nextHref,
  defaultDate,
  periodLabel,
}: {
  locale: string
  items: AdvanceDeduction[]
  /**
   * `id → số tiền đã quy đổi trong kỳ` (`PeriodStats.deductionById`). Mục % / theo ngày có
   * `amount = 0` nên KHÔNG được hiển thị hay cộng `item.amount` trực tiếp.
   */
  amounts: Record<string, number>
  /** `PeriodStats.totalAdvances` / `totalDeductions` — cùng con số với chuỗi tiền phía trên. */
  totalAdvance: number
  totalDeduction: number
  prevHref: string
  nextHref: string
  defaultDate: string
  periodLabel: string
}) {
  const t = useTranslations('advanceDeductions')
  const tErrors = useTranslations('errors')

  // `null` = không mở form; `'new'` = thêm mới; còn lại = id đang sửa.
  const [editing, setEditing] = useState<'new' | string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  // `pending` dùng chung cho form và mọi hàng — khoá này nói ĐANG chạy việc nào.
  const [busyKey, setBusyKey] = useState<string | null>(null)

  const money = new Intl.NumberFormat(locale)

  function handleResult(result: ActionResult) {
    if (result.ok) {
      setEditing(null)
      setError(null)
      return
    }
    setError(tErrors(errorMessageKeyForCode(result.errorCode)))
  }

  function submit(values: AdvanceDeductionFormValues) {
    setBusyKey('save')
    startTransition(async () => {
      const result =
        editing && editing !== 'new'
          ? await updateAdvanceDeduction(editing, values)
          : await createAdvanceDeduction(values)
      handleResult(result)
    })
  }

  function remove(id: string) {
    if (!window.confirm(t('deleteConfirm'))) return
    setBusyKey(`delete:${id}`)
    startTransition(async () => {
      handleResult(await deleteAdvanceDeduction(id))
    })
  }

  const editingItem = editing && editing !== 'new' ? items.find((i) => i.id === editing) : undefined

  // Nhãn quy tắc (REQ-11): "2%", "10%/ngày", "20.000/ngày · từ 01/10/2026"... Chuỗi lấy từ
  // `t` của chính component này (namespace đã ở `clientMessages`).
  const percentFormat = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 })
  const ruleLabelFormat = {
    percent: (value: string) => t('rulePercent', { value }),
    dailyPercent: (value: string) => t('ruleDailyPercent', { value }),
    dailyAmount: (value: string) => t('ruleDailyAmount', { value }),
    rangeFromTo: (from: string, to: string) => t('rangeFromTo', { from, to }),
    rangeFrom: (from: string) => t('rangeFrom', { from }),
    percentText: (value: number) => percentFormat.format(value),
    moneyText: (value: number) => money.format(Math.round(value)),
    date: (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`,
  }

  return (
    <div className={s.wrap}>
      <div className={s.periodBar}>
        <Link className="pillbtn" href={prevHref} aria-label={t('prevPeriod')}>
          <LinkPendingSwap>‹</LinkPendingSwap>
        </Link>
        <span className={s.periodLabel}>{periodLabel}</span>
        <Link className="pillbtn" href={nextHref} aria-label={t('nextPeriod')}>
          <LinkPendingSwap>›</LinkPendingSwap>
        </Link>
      </div>

      <div className={s.totals}>
        <div className={s.total}>
          <span className={s.totalLabel}>{t('totalAdvance')}</span>
          <span className={s.totalValue}>{money.format(Math.round(totalAdvance))}</span>
        </div>
        <div className={s.total}>
          <span className={s.totalLabel}>{t('totalDeduction')}</span>
          <span className={s.totalValue}>{money.format(Math.round(totalDeduction))}</span>
        </div>
      </div>

      {error ? (
        <p className={s.error} role="alert">
          {error}
        </p>
      ) : null}

      {editing ? (
        <AdvanceDeductionForm
          initial={editingItem}
          defaultDate={defaultDate}
          pending={pending}
          saving={pending && busyKey === 'save'}
          onSubmit={submit}
          onCancel={() => {
            setEditing(null)
            setError(null)
          }}
        />
      ) : (
        <button className={s.addButton} type="button" onClick={() => setEditing('new')}>
          {t('add')}
        </button>
      )}

      {items.length === 0 ? (
        <p className={s.empty}>{t('empty')}</p>
      ) : (
        <ul className={s.list}>
          {items.map((item) => {
            const rule = deductionRuleLabel(item, ruleLabelFormat)
            const isDaily = (item.scope ?? 'period') === 'daily'
            // Mục theo ngày đã ghi ngày bắt đầu trong nhãn khoảng, không lặp lại `item.date`.
            const meta = [isDaily ? null : item.date, rule, item.note].filter(Boolean).join(' · ')
            return (
            <li key={item.id} className={s.row}>
              <span
                className={item.type === 'advance' ? s.tagAdvance : s.tagDeduction}
                /* Nhãn chữ + màu, không chỉ dấu — xem ghi chú ở Form. */
              >
                {item.type === 'advance' ? t('typeAdvance') : t('typeDeduction')}
              </span>
              <div className={s.body}>
                <span className={s.amount}>
                  {money.format(Math.round(amounts[item.id] ?? Number(item.amount)))}
                </span>
                <span className={s.meta}>{meta}</span>
              </div>
              <div className={s.rowActions}>
                <button
                  className={s.ghostBtn}
                  type="button"
                  onClick={() => setEditing(item.id)}
                  disabled={pending}
                >
                  {t('edit')}
                </button>
                <button
                  className={s.ghostBtn}
                  type="button"
                  onClick={() => remove(item.id)}
                  disabled={pending}
                  aria-busy={pending && busyKey === `delete:${item.id}`}
                >
                  {pending && busyKey === `delete:${item.id}` ? <ButtonSpinner /> : null}
                  {t('delete')}
                </button>
              </div>
            </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
