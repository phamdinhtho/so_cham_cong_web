import { getFormatter, getTranslations } from 'next-intl/server'
import { sunsetDate, type MultiAccountSunset } from '@/lib/org'
import s from './OrgSunsetBanner.module.css'

/**
 * Đếm ngược tạm ngừng doanh nghiệp nhiều tài khoản — `org_operating_mode` REQ-22.
 * Render ở `(app)/layout.tsx` cạnh `OrgDeletionBanner`, 0 request thêm.
 *
 * Nơi gọi KHÔNG lọc vai: server chỉ trả field cho Owner (REQ-22.2). Không có nút tắt —
 * nó tự mất khi Chủ không còn tài khoản nào khác (REQ-22.5).
 * `<details>` để mở chi tiết mà không cần JS.
 */
export async function OrgSunsetBanner({
  locale,
  sunset,
}: {
  locale: string
  sunset: MultiAccountSunset
}) {
  const t = await getTranslations({ locale, namespace: 'org.sunset' })
  const format = await getFormatter({ locale })
  const date = format.dateTime(sunsetDate(sunset.on), {
    dateStyle: 'long',
    timeZone: 'Asia/Ho_Chi_Minh',
  })
  const count = sunset.other_account_count

  return (
    <div className={s.banner} role="alert">
      <p className={s.title}>{t('title')}</p>
      <p className={s.body}>
        {sunset.days_left > 0
          ? t('body', { date, days: sunset.days_left, count })
          : t('bodyDue', { date, count })}
      </p>
      <details className={s.details}>
        <summary>{t('details')}</summary>
        <p>{t('what')}</p>
        <p>{t('keep')}</p>
        <p>{t('todo')}</p>
      </details>
    </div>
  )
}
