'use client'

import { useTranslations } from 'next-intl'
import { useId, useState } from 'react'
import { ButtonSpinner } from '@/components/Spinner'
import type { AdvanceDeduction, AdvanceDeductionType } from '@/lib/models'
import s from './AdvanceDeductionForm.module.css'

export interface AdvanceDeductionFormValues {
  date: string
  amount: number
  type: AdvanceDeductionType
  note?: string
}

/**
 * Form thêm/sửa 1 khoản tạm ứng hoặc khoản trừ.
 *
 * Khuôn theo `WorkTypeForm`: state cục bộ cho các field, submit đẩy lên
 * `...Manager` (nơi giữ `useTransition` + gọi Server Action). Form không tự gọi
 * action — để chỗ xử lý lỗi/pending nằm một nơi.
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
  const [amount, setAmount] = useState(initial ? String(initial.amount) : '')
  const [type, setType] = useState<AdvanceDeductionType>(initial?.type ?? 'advance')
  const [note, setNote] = useState(initial?.note ?? '')
  const [localError, setLocalError] = useState<string | null>(null)

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    const parsed = Number(amount)
    // Backend chặn bằng `@IsPositive()`, nhưng chặn ở đây để người dùng thấy lỗi
    // ngay cạnh ô nhập thay vì sau một vòng gọi mạng.
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setLocalError(t('amountInvalid'))
      return
    }
    setLocalError(null)
    onSubmit({
      date,
      amount: parsed,
      type,
      note: note.trim() === '' ? undefined : note.trim(),
    })
  }

  return (
    <form className={s.form} onSubmit={handleSubmit}>
      <div className={s.row}>
        <label className={s.field} htmlFor={`${uid}-date`}>
          <span className={s.label}>{t('fieldDate')}</span>
          <input
            id={`${uid}-date`}
            className={s.input}
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            required
          />
        </label>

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
              onChange={() => setType(value)}
            />
            <span>{value === 'advance' ? t('typeAdvance') : t('typeDeduction')}</span>
          </label>
        ))}
      </fieldset>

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
