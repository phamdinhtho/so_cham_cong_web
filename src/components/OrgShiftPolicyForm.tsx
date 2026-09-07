'use client'

import { useTranslations } from 'next-intl'
import { useId, useState, useTransition } from 'react'
import { updateOutOfWindowPolicy } from '@/app/[locale]/(app)/settings/org-shift-actions'
import { ButtonSpinner } from '@/components/Spinner'
import { errorMessageKeyForCode } from '@/lib/api-errors'
import s from './OrgShiftPolicyForm.module.css'

/**
 * Policy **ngoài khung giờ ca** của tổ chức — O23 REQ-3.2/REQ-3.3
 * (`specs/clock_in_out/design.web.md` W11). Cùng khuôn `OrgPeriodSettingsForm`.
 *
 * Hai lựa chọn là hai RADIO chứ không phải một công tắc bật/tắt: cả hai đều
 * là hành vi có chủ đích ("chờ duyệt" không phải trạng thái "tắt" của
 * "chặn"), và nhãn radio nói được từng hành vi bằng từ của người dùng (K7).
 *
 * ⚠️ Câu help nói luôn REQ-3.3 (giờ TAN CA ngoài khung luôn được ghi nhận)
 * — không nói thì Owner chọn "chặn" sẽ tưởng nhân viên về muộn không tan ca
 * được, và đó chính xác là hiểu nhầm mà REQ-3.3 tồn tại để tránh.
 */
export function OrgShiftPolicyForm({
  initialPolicy,
  canEdit,
}: {
  initialPolicy: 'pending' | 'block'
  canEdit: boolean
}) {
  const t = useTranslations('orgClock')
  const tErrors = useTranslations('errors')
  const uid = useId()

  const [policy, setPolicy] = useState(initialPolicy)
  const [saved, setSaved] = useState(initialPolicy)
  const [message, setMessage] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const dirty = policy !== saved

  function submit(event: React.FormEvent) {
    event.preventDefault()
    setMessage(null)
    startTransition(async () => {
      const result = await updateOutOfWindowPolicy(policy)
      if (result.ok) {
        setSaved(policy)
        setMessage(t('policySaved'))
      } else {
        setMessage(tErrors(errorMessageKeyForCode(result.errorCode)))
      }
    })
  }

  return (
    <form className={s.form} onSubmit={submit}>
      <p className={s.title}>{t('policyTitle')}</p>
      <p className={s.help}>{t('policyHelp')}</p>

      {(['pending', 'block'] as const).map((value) => (
        <label key={value} className={s.option} htmlFor={`${uid}-${value}`}>
          <input
            id={`${uid}-${value}`}
            type="radio"
            name={`${uid}-oow-policy`}
            value={value}
            checked={policy === value}
            disabled={!canEdit || pending}
            onChange={() => setPolicy(value)}
          />
          {value === 'pending' ? t('policyPending') : t('policyBlock')}
        </label>
      ))}

      {message ? <p className={s.note}>{message}</p> : null}

      {canEdit ? (
        <div className={s.actions}>
          <button className={s.submit} type="submit" disabled={pending || !dirty} aria-busy={pending}>
            {pending ? <ButtonSpinner /> : null}
            {t('policySave')}
          </button>
        </div>
      ) : null}
    </form>
  )
}
