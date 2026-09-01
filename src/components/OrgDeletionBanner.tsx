import { getFormatter, getTranslations } from 'next-intl/server'
import { OrgDeletionCancelButton } from './OrgDeletionCancelButton'
import s from './OrgDeletionBanner.module.css'

/**
 * Dải cảnh báo "tổ chức đang chờ xóa" — O29 REQ-1.4, hiện trên **mọi** bề mặt
 * tổ chức vì được render ở `(app)/layout.tsx`.
 *
 * Server Component, **0 request thêm**: `scheduledAt` lấy từ
 * `deletion_scheduled_at` (top-level của **membership**, không nằm trong
 * `organization` — smoke T13 bắt được lỗi đọc nhầm chỗ) của
 * `GET /organizations/me` mà layout đã gọi sẵn cho tên tổ chức — đó chính là
 * lý do field này được thêm vào contract (`design.api.md` Changelog 2026-08-08).
 *
 * Nút "Huỷ" chỉ hiện với Owner (REQ-1.5); người khác thấy câu chỉ về Chủ tổ
 * chức. Ngày cụ thể chỉ hiện Ở ĐÂY — `OrgPanel` khi có yêu cầu chờ chỉ trỏ lên
 * dải này (T26), hai chỗ hiện cùng một ngày là hai chỗ lệch được.
 */
export async function OrgDeletionBanner({
  locale,
  scheduledAt,
  isOwner,
}: {
  locale: string
  /** ISO datetime từ `deletion_scheduled_at` — nơi gọi đã lọc `null`. */
  scheduledAt: string
  isOwner: boolean
}) {
  const t = await getTranslations({ locale, namespace: 'org' })
  const format = await getFormatter({ locale })
  const date = format.dateTime(new Date(scheduledAt), { dateStyle: 'long' })

  return (
    <div className={s.banner} role="alert">
      <p className={s.text}>{t('lifecycle.bannerText', { date })}</p>
      {isOwner ? (
        <OrgDeletionCancelButton />
      ) : (
        <p className={s.hint}>{t('lifecycle.bannerContactOwner')}</p>
      )}
    </div>
  )
}
