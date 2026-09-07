'use client'

import { useTranslations } from 'next-intl'
import { useId, useState, useTransition } from 'react'
import {
  createAllowance,
  deleteAllowance,
  updateAllowance,
  type ActionResult,
  type AllowanceInput,
} from '@/app/[locale]/(app)/allowances/actions'
import { ButtonSpinner } from '@/components/Spinner'
import { errorMessageKeyForCode } from '@/lib/api-errors'
import type { Allowance, AllowanceFrequency } from '@/lib/models'
import { allowanceDailyRate } from '@/lib/stats'
import s from './AllowanceManager.module.css'

const FREQUENCIES: readonly AllowanceFrequency[] = ['hour', 'day', 'week', 'month']

/**
 * Quản lý phụ cấp định kỳ (P2): danh sách + form tạo/sửa.
 *
 * Form nằm **cùng file** thay vì tách `AllowanceForm.tsx` như
 * `WorkTypeForm`/`AdvanceDeductionForm`: hai form kia có picker màu/icon và bộ
 * chọn phân loại nên đủ nặng để tách; form này chỉ 3 input phẳng. Tách ra sẽ
 * thêm 2 file cho ~50 dòng.
 *
 * `items` LUÔN lấy từ props (Server Component truyền xuống), không copy vào
 * state — sau mỗi Server Action, `revalidatePath` render lại và props tự cập
 * nhật. Copy vào state là tự tạo 2 nguồn sự thật rồi lệch nhau.
 */
export function AllowanceManager({
  locale,
  items,
}: {
  locale: string
  items: Allowance[]
}) {
  const t = useTranslations('allowances')
  const tErrors = useTranslations('errors')
  const uid = useId()

  const [editing, setEditing] = useState<'new' | string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  // `pending` dùng chung cho form và mọi hàng — khoá này nói ĐANG chạy việc nào.
  const [busyKey, setBusyKey] = useState<string | null>(null)

  const editingItem = editing && editing !== 'new' ? items.find((i) => i.id === editing) : undefined

  const [name, setName] = useState('')
  const [amount, setAmount] = useState('')
  const [frequency, setFrequency] = useState<AllowanceFrequency>('month')
  const [localError, setLocalError] = useState<string | null>(null)

  const money = new Intl.NumberFormat(locale)
  const decimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 })

  function openForm(item?: Allowance) {
    setName(item?.name ?? '')
    setAmount(item ? String(item.amount) : '')
    setFrequency(item?.frequency ?? 'month')
    setLocalError(null)
    setError(null)
    setEditing(item ? item.id : 'new')
  }

  function handleResult(result: ActionResult) {
    if (result.ok) {
      setEditing(null)
      setError(null)
      return
    }
    setError(tErrors(errorMessageKeyForCode(result.errorCode)))
  }

  function submit(event: React.FormEvent) {
    event.preventDefault()
    const parsed = Number(amount)
    if (!Number.isFinite(parsed) || parsed < 0) {
      setLocalError(t('amountInvalid'))
      return
    }
    if (name.trim() === '') {
      setLocalError(t('nameInvalid'))
      return
    }
    setLocalError(null)

    const input: AllowanceInput = {
      name: name.trim(),
      amount: parsed,
      frequency,
      // Giữ `sort_order` cũ khi sửa; thêm mới thì xếp cuối. Backend không tự
      // sinh giá trị này nên client phải quyết.
      sort_order: editingItem?.sort_order ?? items.length,
    }

    setBusyKey('save')
    startTransition(async () => {
      handleResult(
        editing && editing !== 'new'
          ? await updateAllowance(editing, input)
          : await createAllowance(input),
      )
    })
  }

  function remove(id: string) {
    if (!window.confirm(t('deleteConfirm'))) return
    setBusyKey(`delete:${id}`)
    startTransition(async () => {
      handleResult(await deleteAllowance(id))
    })
  }

  // Tổng quy đổi theo ngày — cùng phép tính mà Thống kê dùng để cộng phụ cấp vào
  // thu nhập. Hiện ở đây để con số ở 2 trang không có vẻ "từ đâu ra".
  const totalDaily = items.reduce((sum, a) => sum + allowanceDailyRate(a), 0)

  return (
    <div className={s.wrap}>
      <p className={s.lead}>{t('lead')}</p>

      <div className={s.total}>
        <span className={s.totalLabel}>{t('totalDaily')}</span>
        <span className={s.totalValue}>{money.format(Math.round(totalDaily))}</span>
      </div>

      {error ? (
        <p className={s.error} role="alert">
          {error}
        </p>
      ) : null}

      {editing ? (
        <form className={s.form} onSubmit={submit}>
          <label className={s.field} htmlFor={`${uid}-name`}>
            <span className={s.label}>{t('fieldName')}</span>
            <input
              id={`${uid}-name`}
              className={s.input}
              type="text"
              maxLength={100}
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </label>

          <div className={s.row}>
            <label className={s.field} htmlFor={`${uid}-amount`}>
              <span className={s.label}>{t('fieldAmount')}</span>
              <input
                id={`${uid}-amount`}
                className={s.input}
                type="number"
                inputMode="numeric"
                min="0"
                step="1"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
              />
            </label>

            <label className={s.field} htmlFor={`${uid}-frequency`}>
              <span className={s.label}>{t('fieldFrequency')}</span>
              <select
                id={`${uid}-frequency`}
                className={s.input}
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as AllowanceFrequency)}
              >
                {FREQUENCIES.map((f) => (
                  <option key={f} value={f}>
                    {t(`frequency.${f}`)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {localError ? (
            <p className={s.formError} role="alert">
              {localError}
            </p>
          ) : null}

          <div className={s.actions}>
            <button
              className={s.submit}
              type="submit"
              disabled={pending}
              aria-busy={pending && busyKey === 'save'}
            >
              {pending && busyKey === 'save' ? <ButtonSpinner /> : null}
              {t('save')}
            </button>
            <button
              className={s.cancel}
              type="button"
              onClick={() => setEditing(null)}
              disabled={pending}
            >
              {t('cancel')}
            </button>
          </div>
        </form>
      ) : (
        <button className={s.addButton} type="button" onClick={() => openForm()}>
          {t('addNew')}
        </button>
      )}

      {items.length === 0 ? (
        <p className={s.empty}>{t('empty')}</p>
      ) : (
        <ul className={s.list}>
          {items.map((item) => (
            <li key={item.id} className={s.item}>
              <div className={s.itemBody}>
                <span className={s.itemName}>{item.name}</span>
                <span className={s.itemMeta}>
                  {money.format(Math.round(Number(item.amount)))} · {t(`frequency.${item.frequency}`)}
                  {' · '}
                  {/*
                    Hiện luôn mức quy đổi theo ngày: `month` chia 30 và `hour`
                    nhân 8 là những phép đổi người dùng KHÔNG đoán được, và chúng
                    là thứ thật sự đi vào thu nhập.
                  */}
                  {t('perDay', { value: decimal.format(allowanceDailyRate(item)) })}
                </span>
              </div>
              <div className={s.itemActions}>
                <button
                  className={s.ghostBtn}
                  type="button"
                  onClick={() => openForm(item)}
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
          ))}
        </ul>
      )}
    </div>
  )
}
