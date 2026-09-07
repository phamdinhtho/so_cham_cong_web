'use client'

import { useState, useTransition } from 'react'
import { useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'
import { createKioskToken, revokeKioskToken } from '@/app/[locale]/(app)/org/kiosk-actions'
import { errorMessageKeyForCode } from '@/lib/api-errors'
import { ButtonSpinner } from '@/components/Spinner'
import s from './OrgKioskPanel.module.css'

/**
 * Khối quản trị **thiết bị kiosk** ở `/org` (O24 REQ-5) — CHỈ render cho
 * Chủ (cha quyết định; đây là bố cục, backend mới là nơi chặn).
 *
 * 🔴 Mã kiosk hiện MỘT LẦN duy nhất ngay sau khi tạo — state cục bộ, mất khi
 * rời trang. Người dùng phải copy dán vào thiết bị ở quầy; quên thì bấm
 * "Đổi mã" (mã cũ vô hiệu ngay, có confirm).
 */
export function OrgKioskPanel({ enabled }: { enabled: boolean }) {
  const t = useTranslations('kiosk')
  const tErrors = useTranslations('errors')
  const [freshToken, setFreshToken] = useState<string | null>(null)
  const [errorKey, setErrorKey] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [pending, startTransition] = useTransition()
  /** Nút nào đang chờ server — hai nút dùng chung `pending`. */
  const [busyKey, setBusyKey] = useState<string | null>(null)

  function create() {
    if (enabled && !window.confirm(t('rotateConfirm'))) return
    setErrorKey(null)
    setCopied(false)
    setBusyKey('create')
    startTransition(async () => {
      const result = await createKioskToken()
      if (!result.ok) {
        setErrorKey(errorMessageKeyForCode(result.errorCode))
        return
      }
      setFreshToken(result.token ?? null)
    })
  }

  function revoke() {
    if (!window.confirm(t('revokeConfirm'))) return
    setErrorKey(null)
    setBusyKey('revoke')
    startTransition(async () => {
      const result = await revokeKioskToken()
      if (!result.ok) {
        setErrorKey(errorMessageKeyForCode(result.errorCode))
        return
      }
      setFreshToken(null)
    })
  }

  return (
    <section className={s.wrap}>
      <h3 className={s.title}>{t('adminTitle')}</h3>
      <p className={s.lead}>{t('adminLead')}</p>

      {errorKey && <p className={s.error}>{tErrors(errorKey)}</p>}

      {freshToken ? (
        <div className={s.tokenBox}>
          {/* Lần DUY NHẤT mã tồn tại ngoài hash — nói rõ điều đó. */}
          <p className={s.tokenOnce}>{t('tokenOnce')}</p>
          <code className={s.token}>{freshToken}</code>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(freshToken).then(() => setCopied(true))
            }}
          >
            {copied ? t('copied') : t('copy')}
          </button>
        </div>
      ) : (
        <p className={s.status}>{enabled ? t('statusOn') : t('statusOff')}</p>
      )}

      <div className={s.actions}>
        <button type="button" disabled={pending} aria-busy={pending && busyKey === 'create'} onClick={create}>
          {pending && busyKey === 'create' ? <ButtonSpinner /> : null}
          {enabled ? t('rotate') : t('create')}
        </button>
        {enabled && (
          <button
            type="button"
            className={s.ghost}
            disabled={pending}
            aria-busy={pending && busyKey === 'revoke'}
            onClick={revoke}
          >
            {pending && busyKey === 'revoke' ? <ButtonSpinner /> : null}
            {t('revoke')}
          </button>
        )}
        <Link href="/kiosk" target="_blank">
          {t('openKiosk')}
        </Link>
      </div>
    </section>
  )
}
