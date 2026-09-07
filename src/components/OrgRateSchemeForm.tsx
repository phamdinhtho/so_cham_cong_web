'use client'

import { useLocale, useTranslations } from 'next-intl'
import { useId, useState, useTransition } from 'react'
import { updateRateScheme } from '@/app/[locale]/(app)/settings/org-shift-actions'
import { ButtonSpinner } from '@/components/Spinner'
import { errorMessageKeyForCode } from '@/lib/api-errors'
import {
  LEGAL_FLOOR,
  RATE_DEFAULTS,
  RATE_KEYS,
  belowLegalFloor,
  formatCoefficient,
  isValidRate,
  rateLabelKey,
  type RateScheme,
  type RateTable,
} from '@/lib/org-rate-scheme'
import s from './OrgRateSchemeForm.module.css'

/**
 * `specs/org_time_blocks/` REQ-8 — chế độ tính hệ số + 8 hệ số của tổ chức.
 *
 * Hai lựa chọn: **`flat`** (một ngưỡng, một hệ số — như hôm nay, form Làm thêm giờ ở trên
 * vẫn là nơi đặt ngưỡng/hệ số đó) và **`by_time`** (theo loại ngày + giờ đêm, 8 hệ số).
 *
 * ⚠️ Hệ số **dưới sàn luật** vẫn **cho lưu** (REQ-8.2) — chỉ cảnh báo ngay tại ô, và không
 * bề mặt nào gọi cấu hình là "đúng luật". Dưới 1 hoặc trên 10 thì server từ chối.
 * Cảnh báo **trước khi lưu** (khuôn REQ-6 / F-073): áp cho công chấm từ giờ trở đi.
 */
export function OrgRateSchemeForm({
  initialScheme,
  initialRates,
  canEdit,
}: {
  initialScheme: RateScheme
  initialRates: RateTable
  canEdit: boolean
}) {
  const t = useTranslations('org')
  const tErrors = useTranslations('errors')
  const locale = useLocale()
  const uid = useId()
  const [pending, startTransition] = useTransition()
  const [scheme, setScheme] = useState<RateScheme>(initialScheme)
  const [rates, setRates] = useState<RateTable>(initialRates)
  const [saved, setSaved] = useState({ scheme: initialScheme, rates: initialRates })
  const [message, setMessage] = useState<string | null>(null)

  const dirty =
    scheme !== saved.scheme || RATE_KEYS.some((k) => Math.abs(rates[k] - saved.rates[k]) > 1e-9)
  const allValid = RATE_KEYS.every((k) => isValidRate(rates[k]))

  function submit(event: React.FormEvent) {
    event.preventDefault()
    setMessage(null)
    if (!allValid) {
      setMessage(t('rateInvalid'))
      return
    }
    startTransition(async () => {
      const result = await updateRateScheme(scheme, rates)
      if (result.ok) {
        setSaved({ scheme, rates })
        setMessage(t('rateSaved'))
      } else {
        setMessage(tErrors(errorMessageKeyForCode(result.errorCode)))
      }
    })
  }

  return (
    <form className={s.form} onSubmit={submit}>
      <p className={s.title}>{t('rateSchemeTitle')}</p>
      <p className={s.help}>{t('rateSchemeHelp')}</p>

      <fieldset className={s.schemes} disabled={!canEdit || pending}>
        <label className={s.scheme}>
          <input
            type="radio"
            name={`${uid}-scheme`}
            checked={scheme === 'flat'}
            onChange={() => setScheme('flat')}
          />
          <span>
            {t('rateSchemeFlat')}
            <span className={s.schemeHint}>{t('rateSchemeFlatHint')}</span>
          </span>
        </label>
        <label className={s.scheme}>
          <input
            type="radio"
            name={`${uid}-scheme`}
            checked={scheme === 'by_time'}
            onChange={() => setScheme('by_time')}
          />
          <span>
            {t('rateSchemeByTime')}
            <span className={s.schemeHint}>{t('rateSchemeByTimeHint')}</span>
          </span>
        </label>
      </fieldset>

      {scheme === 'by_time' ? (
        <div className={s.grid}>
          {RATE_KEYS.map((k) => {
            const below = belowLegalFloor(k, rates[k])
            return (
              <label key={k} className={s.field} htmlFor={`${uid}-${k}`}>
                <span className={s.label}>{t(rateLabelKey(k))}</span>
                <span className={s.inputRow}>
                  <input
                    id={`${uid}-${k}`}
                    className={s.input}
                    type="number"
                    inputMode="decimal"
                    min="1"
                    max="10"
                    step="0.05"
                    value={rates[k]}
                    disabled={!canEdit || pending}
                    onChange={(e) => setRates({ ...rates, [k]: Number(e.target.value) })}
                  />
                  <span className={s.floor}>
                    {t('rateFloor', { value: formatCoefficient(LEGAL_FLOOR[k], locale) })}
                  </span>
                </span>
                {below ? (
                  <p className={s.below}>{t('rateBelowFloor', { value: formatCoefficient(LEGAL_FLOOR[k], locale) })}</p>
                ) : null}
              </label>
            )
          })}
        </div>
      ) : null}

      {dirty ? <p className={s.warning}>{t('rateRecomputeWarning')}</p> : null}
      {message ? (
        <p className={s.note} role="status">
          {message}
        </p>
      ) : null}

      {canEdit ? (
        <div className={s.actions}>
          <button
            className={s.submit}
            type="submit"
            disabled={pending || !dirty || !allValid}
            aria-busy={pending}
          >
            {pending ? <ButtonSpinner /> : null}
            {pending ? t('salarySaving') : t('salarySave')}
          </button>
          {scheme === 'by_time' ? (
            <button
              type="button"
              className={s.linkish}
              disabled={pending}
              onClick={() => setRates({ ...RATE_DEFAULTS })}
            >
              {t('rateResetLegal')}
            </button>
          ) : null}
        </div>
      ) : null}
    </form>
  )
}
