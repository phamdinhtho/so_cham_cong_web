import { getTranslations } from 'next-intl/server'
import { CONTACT_EMAIL, CONTACT_PHONE_E164, contactPhoneDisplay } from '@/lib/contact'
import { IconChat, IconClock, IconMail, IconPhone } from './icons'
import s from './ContactChannels.module.css'

/**
 * Ba kênh liên hệ song song với form (REQ-14). Server Component — không có
 * tương tác, không cần `'use client'`.
 *
 * ⚠️ Số điện thoại lấy từ `@/lib/contact`, **không** từ `messages/{vi,en}.json`:
 * số không phải nội dung cần dịch, chỉ *cách hiển thị* mới theo locale. Để trong
 * file dịch là mở đường cho hai bản in số khác nhau.
 *
 * ⚠️ `href` của link gọi **luôn** là E.164 (`+84…`) ở cả hai locale, dù chữ hiển
 * thị ở `vi` là dạng nội địa `0377 987 132` (REQ-14.1). Dùng `tel:0377987132`
 * thì người đọc bản `en` ở nước ngoài bấm vào sẽ gọi sai số.
 */
export async function ContactChannels({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: 'contact.channels' })

  return (
    <aside className={s.wrap}>
      <h2 className={s.heading}>{t('heading')}</h2>

      <ul className={s.list}>
        <li className={s.item}>
          <IconMail className={s.icon} />
          <div className={s.body}>
            <span className={s.label}>{t('emailLabel')}</span>
            <a className={s.value} href={`mailto:${CONTACT_EMAIL}`}>
              {CONTACT_EMAIL}
            </a>
          </div>
        </li>

        <li className={s.item}>
          <IconPhone className={s.icon} />
          <div className={s.body}>
            <span className={s.label}>{t('phoneLabel')}</span>
            <a className={s.value} href={`tel:${CONTACT_PHONE_E164}`}>
              {contactPhoneDisplay(locale)}
            </a>
            <span className={s.note}>{t('phoneHours')}</span>
          </div>
        </li>

        <li className={s.item}>
          <IconChat className={s.icon} />
          <div className={s.body}>
            <span className={s.note}>{t('zaloNote')}</span>
          </div>
        </li>

        <li className={s.item}>
          <IconClock className={s.icon} />
          <div className={s.body}>
            <span className={s.label}>{t('responseTimeLabel')}</span>
            <span className={s.value}>{t('responseTime')}</span>
          </div>
        </li>
      </ul>
    </aside>
  )
}
