'use client'

import { useTranslations } from 'next-intl'
import { useState, useTransition } from 'react'
import { cancelOrgDeletion } from '@/app/[locale]/(app)/org/lifecycle-actions'
import { ButtonSpinner } from '@/components/Spinner'
import { errorMessageKeyForCode } from '@/lib/api-errors'
import s from './OrgDeletionBanner.module.css'

/**
 * Nút "Huỷ yêu cầu xóa" trên `OrgDeletionBanner` — REQ-1.5, chỉ Owner.
 *
 * Tách khỏi banner vì cần `useTransition` (banner còn lại là Server Component).
 * Không hộp xác nhận: huỷ là thao tác an toàn — hoàn tác được bằng cách yêu cầu
 * xóa lại, ma sát đi theo mức độ không-hoàn-tác (cùng luật với khuôn gõ-lại-tên).
 *
 * Sau khi huỷ thành công không cần tự ẩn gì: `cancelOrgDeletion` gọi
 * `revalidateOrgWide()`, layout render lại với `deletion_scheduled_at = null`
 * và banner biến mất khỏi mọi trang.
 */
export function OrgDeletionCancelButton() {
  const t = useTranslations('org')
  const tErrors = useTranslations('errors')
  const [pending, startTransition] = useTransition()
  const [errorKey, setErrorKey] = useState<string | null>(null)

  return (
    <span className={s.cancelWrap}>
      <button
        type="button"
        className={s.cancel}
        disabled={pending}
        aria-busy={pending}
        onClick={() =>
          startTransition(async () => {
            setErrorKey(null)
            const result = await cancelOrgDeletion()
            // `ORG_032` ở đây nghĩa là máy khác vừa huỷ trước — copy của nó đã
            // bảo tải lại; banner cũng sẽ tự biến mất ở lần điều hướng kế.
            if (!result.ok) setErrorKey(errorMessageKeyForCode(result.errorCode))
          })
        }
      >
        {pending ? <ButtonSpinner /> : null}
        {pending ? t('lifecycle.bannerCancelPending') : t('lifecycle.bannerCancel')}
      </button>
      {errorKey && (
        <span className={s.error} role="alert">
          {tErrors(errorKey)}
        </span>
      )}
    </span>
  )
}
