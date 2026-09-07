'use client'

import { useTranslations } from 'next-intl'
import { useId, useState, useTransition } from 'react'
import { updateOvertimeConfig } from '@/app/[locale]/(app)/settings/org-shift-actions'
import { ButtonSpinner } from '@/components/Spinner'
import { errorMessageKeyForCode } from '@/lib/api-errors'
import s from './OrgOvertimeForm.module.css'

/**
 * Cấu hình **làm-thêm của nhóm lương GIỜ** — O22 REQ-2
 * (`specs/hourly_pay_model/design.web.md` W4). Cùng khuôn `OrgShiftPolicyForm`,
 * đặt cùng cột "luật giờ của tổ chức" ở `/settings`.
 *
 * Ngưỡng tính theo **NGÀY** (tổng giờ trong một ngày vượt ngưỡng thì phần vượt
 * nhân hệ số) — câu help phải nói rõ điều đó, vì "8 giờ" rất dễ đọc thành
 * "8 giờ mỗi ca" và hai cách đọc ra hai số tiền khác nhau.
 *
 * Chỉ Owner sửa (backend enforce qua `PATCH /organizations`); form vẫn hiện
 * cho các vai khác đọc — ngưỡng/hệ số không phải trường tiền, người bấm Vào ca
 * cần biết luật giờ của mình.
 */
export function OrgOvertimeForm({
  initialThresholdHours,
  initialMultiplier,
  canEdit,
}: {
  initialThresholdHours: number
  initialMultiplier: number
  canEdit: boolean
}) {
  const t = useTranslations('org')
  const tErrors = useTranslations('errors')
  const uid = useId()

  const [threshold, setThreshold] = useState(initialThresholdHours)
  const [multiplier, setMultiplier] = useState(initialMultiplier)
  const [saved, setSaved] = useState({ threshold: initialThresholdHours, multiplier: initialMultiplier })
  const [message, setMessage] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const dirty = threshold !== saved.threshold || multiplier !== saved.multiplier
  // Gương của DTO backend (`@Min(0)@Max(24)` / `@Min(1)`) — chỉ để câu lỗi là
  // tiếng người thay vì một mã 400; luật thật vẫn ở server + CHECK.
  const valid =
    Number.isFinite(threshold) && threshold >= 0 && threshold <= 24 && Number.isFinite(multiplier) && multiplier >= 1

  function submit(event: React.FormEvent) {
    event.preventDefault()
    setMessage(null)
    if (!valid) {
      setMessage(t('otInvalid'))
      return
    }
    startTransition(async () => {
      const result = await updateOvertimeConfig(threshold, multiplier)
      if (result.ok) {
        setSaved({ threshold, multiplier })
        setMessage(t('otSaved'))
      } else {
        setMessage(tErrors(errorMessageKeyForCode(result.errorCode)))
      }
    })
  }

  return (
    <form className={s.form} onSubmit={submit}>
      <p className={s.title}>{t('otTitle')}</p>
      <p className={s.help}>{t('otHelp')}</p>

      <div className={s.fields}>
        <label className={s.field} htmlFor={`${uid}-threshold`}>
          <span className={s.label}>{t('otThresholdLabel')}</span>
          <input
            id={`${uid}-threshold`}
            className={s.input}
            type="number"
            inputMode="decimal"
            min="0"
            max="24"
            step="0.5"
            value={threshold}
            disabled={!canEdit || pending}
            onChange={(e) => setThreshold(Number(e.target.value))}
          />
        </label>
        <label className={s.field} htmlFor={`${uid}-multiplier`}>
          <span className={s.label}>{t('otMultiplierLabel')}</span>
          <input
            id={`${uid}-multiplier`}
            className={s.input}
            type="number"
            inputMode="decimal"
            min="1"
            step="0.1"
            value={multiplier}
            disabled={!canEdit || pending}
            onChange={(e) => setMultiplier(Number(e.target.value))}
          />
        </label>
      </div>

      {/* F-073 / 5.7 (2026-09-05) — nói TRƯỚC khi lưu, khuôn REQ-6 của org_pay_period.
          Không confirm() của trình duyệt: không dịch được, repo không dùng. */}
      {dirty ? <p className={s.warning}>{t('otRecomputeWarning')}</p> : null}

      {message ? <p className={s.note}>{message}</p> : null}

      {canEdit ? (
        <div className={s.actions}>
          <button className={s.submit} type="submit" disabled={pending || !dirty} aria-busy={pending}>
            {pending ? <ButtonSpinner /> : null}
            {pending ? t('salarySaving') : t('salarySave')}
          </button>
        </div>
      ) : null}
    </form>
  )
}
