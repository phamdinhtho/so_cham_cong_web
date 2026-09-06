'use client'

import { useLocale } from 'next-intl'
import { useState, useTransition } from 'react'
import { applyStarterPreset } from '@/app/[locale]/(app)/settings/org-starter-preset-actions'
import { ButtonSpinner } from '@/components/Spinner'
import { errorMessageKeyForCode } from '@/lib/api-errors'
import s from './OrgStarterPresetSection.module.css'

/**
 * Lấy bộ dữ liệu mẫu cho tổ chức đã có — `org_starter_preset` REQ-8.1 → 8.4.
 *
 * 🔴 **Vì sao không chỉ chạy lúc tạo tổ chức**: tổ chức lập trước ngày tính năng lên
 * sẽ vĩnh viễn không có đường nào lấy bộ mẫu, tức bị thiệt chỉ vì đăng ký sớm. Chủ dự
 * án chốt 06/09 đây là **chức năng thường trực**.
 *
 * ⚠️ **Xem trước rồi mới ghi.** Khác hẳn lúc tạo tổ chức: ở đó sổ còn trống nên đổ vào
 * là vô hại. Ở đây tổ chức đã có dữ liệu thật và có thể đã chốt sổ, nên thêm mù là
 * cách nhanh nhất làm bẩn một danh sách người ta đang dùng hằng ngày.
 *
 * ⚠️ Mọi chuỗi **đã resolve ở Server Component** rồi truyền xuống. Đọc namespace mới
 * trong Client Component sẽ buộc nó vào `clientMessages`, tức nhồi payload vào **mọi**
 * trang của app — cùng lý do đã ghi ở `OrgPeriodSettingsForm`.
 */
export function OrgStarterPresetSection({
  willAdd,
  skipped,
  labels,
}: {
  willAdd: string[]
  skipped: string[]
  labels: {
    lead: string
    nothing: string
    willAdd: string
    skipped: string
    apply: string
  }
}) {
  const locale = useLocale()
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const complete = willAdd.length === 0

  function run() {
    setError(null)
    startTransition(async () => {
      const result = await applyStarterPreset(locale)
      if (!result.ok) setError(errorMessageKeyForCode(result.errorCode))
    })
  }

  return (
    <div className={s.wrap}>
      <p className={s.lead}>{complete ? labels.nothing : labels.lead}</p>

      {!complete && (
        <>
          <h3 className={s.groupTitle}>{labels.willAdd}</h3>
          <ul className={s.list}>
            {willAdd.map((name) => (
              <li key={name}>{name}</li>
            ))}
          </ul>
        </>
      )}

      {skipped.length > 0 && (
        <>
          <h3 className={s.groupTitle}>{labels.skipped}</h3>
          <ul className={`${s.list} ${s.muted}`}>
            {skipped.map((name) => (
              <li key={name}>{name}</li>
            ))}
          </ul>
        </>
      )}

      {error && <p className={s.error}>{error}</p>}

      <button
        type="button"
        className={s.primary}
        // Không còn gì để thêm thì TẮT nút, **không ẩn** — ẩn nút thì người dùng mở
        // mục ra thấy hai dòng chữ và không có hành động nào, kết luận là nó hỏng.
        disabled={pending || complete}
        aria-busy={pending}
        onClick={run}
      >
        {pending ? <ButtonSpinner /> : null}
        {labels.apply}
      </button>
    </div>
  )
}
