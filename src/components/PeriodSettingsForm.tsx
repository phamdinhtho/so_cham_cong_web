'use client'

import { useTranslations } from 'next-intl'
import { useId, useState, useTransition } from 'react'
import { ButtonSpinner } from '@/components/Spinner'
import { updatePeriodSettings } from '@/app/[locale]/(app)/settings/period-actions'
import { errorMessageKeyForCode } from '@/lib/api-errors'
import s from './PeriodSettingsForm.module.css'

/**
 * Kỳ công (P10) + mục tiêu công (P6) — **ghi được từ web** kể từ 2026-07-30.
 *
 * Xem `settings/period-actions.ts` cho lý do đầy đủ. Ngắn gọn: người chỉ dùng web
 * trước đây không có cách nào đổi 2 giá trị này.
 */
export function PeriodSettingsForm({
  initialPayPeriodEndDay,
  initialMonthlyGoal,
  /** `false` = server chưa có key nào → đang hiển thị giá trị mặc định. */
  hasServerValues,
}: {
  initialPayPeriodEndDay: number
  initialMonthlyGoal: number
  hasServerValues: boolean
}) {
  const t = useTranslations('settings')
  const tErrors = useTranslations('errors')
  const uid = useId()

  const [endDay, setEndDay] = useState(String(initialPayPeriodEndDay))
  const [goal, setGoal] = useState(String(initialMonthlyGoal))
  const [message, setMessage] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  function submit(event: React.FormEvent) {
    event.preventDefault()
    setMessage(null)

    const parsedEndDay = Number.parseInt(endDay, 10)
    const parsedGoal = Number.parseFloat(goal)

    if (!Number.isInteger(parsedEndDay) || parsedEndDay < 0 || parsedEndDay > 28) {
      setMessage(t('payPeriodInvalid'))
      return
    }
    if (!Number.isFinite(parsedGoal) || parsedGoal <= 0) {
      setMessage(t('goalInvalid'))
      return
    }

    startTransition(async () => {
      const result = await updatePeriodSettings({
        payPeriodEndDay: parsedEndDay,
        monthlyGoal: parsedGoal,
      })
      setMessage(result.ok ? t('periodSaved') : tErrors(errorMessageKeyForCode(result.errorCode)))
    })
  }

  const parsedEndDay = Number.parseInt(endDay, 10)
  const isCustomPeriod = Number.isInteger(parsedEndDay) && parsedEndDay >= 1 && parsedEndDay <= 28

  return (
    <form className={s.form} onSubmit={submit}>
      {!hasServerValues ? <p className={s.info}>{t('periodUsingDefaults')}</p> : null}

      <div className={s.row}>
        <label className={s.field} htmlFor={`${uid}-endday`}>
          <span className={s.label}>{t('payPeriodLabel')}</span>
          <input
            id={`${uid}-endday`}
            className={s.input}
            type="number"
            inputMode="numeric"
            min="0"
            max="28"
            step="1"
            value={endDay}
            onChange={(e) => setEndDay(e.target.value)}
          />
          {/*
            Nói RÕ nghĩa của con số đang nhập, không để người dùng đoán. `0` là
            "tháng dương lịch" — không hiển nhiên chút nào.
            Giới hạn 28 (không phải 31) vì tháng 2 không có ngày 29/30/31 — nếu cho
            chọn 31 thì kỳ của tháng 2 sẽ không xác định được.
          */}
          <span className={s.hint}>
            {isCustomPeriod
              ? t('payPeriodExample', { day: parsedEndDay, next: parsedEndDay + 1 })
              : t('payPeriodCalendar')}
          </span>
        </label>

        <label className={s.field} htmlFor={`${uid}-goal`}>
          <span className={s.label}>{t('goalLabel')}</span>
          <input
            id={`${uid}-goal`}
            className={s.input}
            type="number"
            inputMode="decimal"
            min="0.5"
            step="0.5"
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
          />
          <span className={s.hint}>{t('goalHint')}</span>
        </label>
      </div>

      {/*
        Cảnh báo đồng bộ — nói THẲNG thay vì im lặng. Đây là last-writer-wins thật
        giữa web và app, không phải một lưu ý cho có.
      */}
      <p className={s.warning}>{t('syncWarning')}</p>

      {message ? <p className={s.note}>{message}</p> : null}

      <div className={s.actions}>
        <button className={s.submit} type="submit" disabled={pending} aria-busy={pending}>
          {pending ? <ButtonSpinner /> : null}
          {t('save')}
        </button>
      </div>
    </form>
  )
}
