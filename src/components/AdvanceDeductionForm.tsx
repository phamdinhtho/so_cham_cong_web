'use client'

import { useTranslations } from 'next-intl'
import { useId, useState } from 'react'
import { ButtonSpinner } from '@/components/Spinner'
import type {
  AdvanceDeduction,
  AdvanceDeductionScope,
  AdvanceDeductionType,
  AdvanceDeductionValueMode,
} from '@/lib/models'
import s from './AdvanceDeductionForm.module.css'

export interface AdvanceDeductionFormValues {
  date: string
  /** Vắng khi nhập theo % (server ghi 0). */
  amount?: number
  type: AdvanceDeductionType
  note?: string
  value_mode: AdvanceDeductionValueMode
  scope: AdvanceDeductionScope
  percent?: number
  end_date?: string
}

/**
 * Form thêm/sửa 1 khoản tạm ứng hoặc khoản trừ.
 *
 * Khuôn theo `WorkTypeForm`: state cục bộ cho các field, submit đẩy lên
 * `...Manager` (nơi giữ `useTransition` + gọi Server Action). Form không tự gọi
 * action — để chỗ xử lý lỗi/pending nằm một nơi.
 *
 * Khoản trừ có thêm hai lựa chọn: nhập theo **tiền hay %**, áp **theo kỳ hay theo ngày**
 * (REQ-8, REQ-9). Tạm ứng luôn là tiền × theo kỳ.
 */
export function AdvanceDeductionForm({
  initial,
  defaultDate,
  pending,
  saving = pending,
  onSubmit,
  onCancel,
}: {
  initial?: AdvanceDeduction
  /** Ngày mặc định khi thêm mới — do trang tính theo kỳ đang xem. */
  defaultDate: string
  pending: boolean
  /**
   * Đang chạy đúng lượt lưu CỦA FORM NÀY.
   *
   * Tách khỏi `pending` vì chỗ gọi dùng một cờ chung cho cả form và nút xoá từng
   * hàng: mở form rồi xoá một hàng sẽ làm nút Lưu quay oan. `pending` vẫn là thứ
   * khoá nút — khoá rộng là đúng, chỉ vòng quay mới cần hẹp.
   */
  saving?: boolean
  onSubmit: (values: AdvanceDeductionFormValues) => void
  onCancel: () => void
}) {
  const t = useTranslations('advanceDeductions')
  const uid = useId()

  const [date, setDate] = useState(initial?.date ?? defaultDate)
  // Giữ dạng string, KHÔNG number: input rỗng với type=number cho `''`, ép sang
  // number ngay sẽ thành `0` và người dùng không xoá được số cũ để nhập lại.
  const [amount, setAmount] = useState(
    initial && (initial.value_mode ?? 'amount') === 'amount' ? String(initial.amount) : '',
  )
  const [percent, setPercent] = useState(initial?.percent != null ? String(initial.percent) : '')
  const [type, setType] = useState<AdvanceDeductionType>(initial?.type ?? 'advance')
  const [valueMode, setValueMode] = useState<AdvanceDeductionValueMode>(
    initial?.value_mode ?? 'amount',
  )
  const [scope, setScope] = useState<AdvanceDeductionScope>(initial?.scope ?? 'period')
  const [endDate, setEndDate] = useState(initial?.end_date ?? '')
  const [note, setNote] = useState(initial?.note ?? '')
  const [localError, setLocalError] = useState<string | null>(null)

  const isDeduction = type === 'deduction'
  const showPercent = isDeduction && valueMode === 'percent'
  const showDaily = isDeduction && scope === 'daily'

  function changeType(next: AdvanceDeductionType) {
    setType(next)
    setLocalError(null)
    // Tạm ứng không có % hay theo ngày: đưa về tiền × theo kỳ, tránh gửi một Tạm ứng
    // "10%/ngày" để server từ chối.
    if (next === 'advance') {
      setValueMode('amount')
      setScope('period')
      setEndDate('')
    }
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    const mode: AdvanceDeductionValueMode = isDeduction ? valueMode : 'amount'
    const applied: AdvanceDeductionScope = isDeduction ? scope : 'period'

    let parsedAmount: number | undefined
    let parsedPercent: number | undefined
    if (mode === 'percent') {
      const p = Number(percent)
      // `Number('')` là 0, nên chuỗi rỗng cũng rơi vào nhánh lỗi này.
      if (!Number.isFinite(p) || p <= 0 || p > 100) {
        setLocalError(t('percentInvalid'))
        return
      }
      parsedPercent = p
    } else {
      const a = Number(amount)
      // Backend chặn bằng `@IsPositive()`, nhưng chặn ở đây để người dùng thấy lỗi
      // ngay cạnh ô nhập thay vì sau một vòng gọi mạng.
      if (!Number.isFinite(a) || a <= 0) {
        setLocalError(t('amountInvalid'))
        return
      }
      parsedAmount = a
    }

    const end = applied === 'daily' && endDate !== '' ? endDate : undefined
    if (end !== undefined && end < date) {
      setLocalError(t('endBeforeStart'))
      return
    }

    setLocalError(null)
    onSubmit({
      date,
      amount: parsedAmount,
      type,
      note: note.trim() === '' ? undefined : note.trim(),
      value_mode: mode,
      scope: applied,
      percent: parsedPercent,
      end_date: end,
    })
  }

  return (
    <form className={s.form} onSubmit={handleSubmit}>
      <div className={s.row}>
        <label className={s.field} htmlFor={`${uid}-date`}>
          {/* Theo ngày: `date` là ngày BẮT ĐẦU của khoảng, không còn là "ngày của khoản". */}
          <span className={s.label}>{showDaily ? t('fieldStartDate') : t('fieldDate')}</span>
          <input
            id={`${uid}-date`}
            className={s.input}
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            required
          />
        </label>

        {showPercent ? (
          <label className={s.field} htmlFor={`${uid}-percent`}>
            <span className={s.label}>{t('fieldPercent')}</span>
            <input
              id={`${uid}-percent`}
              className={s.input}
              type="number"
              inputMode="decimal"
              min="0.01"
              max="100"
              step="0.01"
              value={percent}
              onChange={(e) => setPercent(e.target.value)}
              required
            />
          </label>
        ) : (
          <label className={s.field} htmlFor={`${uid}-amount`}>
            <span className={s.label}>{t('fieldAmount')}</span>
            <input
              id={`${uid}-amount`}
              className={s.input}
              type="number"
              inputMode="numeric"
              min="1"
              step="1"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
          </label>
        )}
      </div>

      <fieldset className={s.types}>
        <legend className={s.label}>{t('fieldType')}</legend>
        {/* Nhãn chữ, không chỉ dấu +/− — dấu một mình rất dễ đọc sai ở bảng tiền. */}
        {(['advance', 'deduction'] as const).map((value) => (
          <label key={value} className={s.typeOption}>
            <input
              type="radio"
              name={`${uid}-type`}
              value={value}
              checked={type === value}
              onChange={() => changeType(value)}
            />
            <span>{value === 'advance' ? t('typeAdvance') : t('typeDeduction')}</span>
          </label>
        ))}
      </fieldset>

      {isDeduction ? (
        <>
          <fieldset className={s.types}>
            <legend className={s.label}>{t('fieldValueMode')}</legend>
            {(['amount', 'percent'] as const).map((value) => (
              <label key={value} className={s.typeOption}>
                <input
                  type="radio"
                  name={`${uid}-mode`}
                  value={value}
                  checked={valueMode === value}
                  onChange={() => {
                    setValueMode(value)
                    setLocalError(null)
                  }}
                />
                <span>{value === 'amount' ? t('modeAmount') : t('modePercent')}</span>
              </label>
            ))}
          </fieldset>

          <fieldset className={s.types}>
            <legend className={s.label}>{t('fieldScope')}</legend>
            {(['period', 'daily'] as const).map((value) => (
              <label key={value} className={s.typeOption}>
                <input
                  type="radio"
                  name={`${uid}-scope`}
                  value={value}
                  checked={scope === value}
                  onChange={() => {
                    setScope(value)
                    setLocalError(null)
                    if (value === 'period') setEndDate('')
                  }}
                />
                <span>{value === 'period' ? t('scopePeriod') : t('scopeDaily')}</span>
              </label>
            ))}
          </fieldset>
        </>
      ) : null}

      {showDaily ? (
        <label className={s.field} htmlFor={`${uid}-end`}>
          <span className={s.label}>{t('fieldEndDate')}</span>
          <input
            id={`${uid}-end`}
            className={s.input}
            type="date"
            value={endDate}
            min={date}
            onChange={(e) => setEndDate(e.target.value)}
          />
        </label>
      ) : null}

      <label className={s.field} htmlFor={`${uid}-note`}>
        <span className={s.label}>{t('fieldNote')}</span>
        <input
          id={`${uid}-note`}
          className={s.input}
          type="text"
          maxLength={500}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </label>

      {localError ? (
        <p className={s.error} role="alert">
          {localError}
        </p>
      ) : null}

      <div className={s.actions}>
        <button className={s.submit} type="submit" disabled={pending} aria-busy={saving}>
          {saving ? <ButtonSpinner /> : null}
          {t('save')}
        </button>
        <button className={s.cancel} type="button" onClick={onCancel} disabled={pending}>
          {t('cancel')}
        </button>
      </div>
    </form>
  )
}
