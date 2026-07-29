import { getFormatter, getTranslations, setRequestLocale } from 'next-intl/server'
import type { ReactNode } from 'react'
import { Footer } from '@/components/Footer'
import {
  IconCalendarCheck,
  IconCategory,
  IconChart,
  IconCloud,
  IconDoc,
  IconLock,
  IconMonitor,
  IconSmartphone,
  IconTrash,
} from '@/components/icons'
import { TopBar } from '@/components/TopBar'
import { WorkTypeBadge } from '@/components/WorkTypeBadge'
import { Link } from '@/i18n/navigation'
import { ENTITY_COLOR_PALETTE } from '@/lib/entity-colors'
import type { NavKey } from '@/lib/nav'
import { WORK_TYPE_ICONS } from '@/lib/work-type-icons'
import s from '@/styles/home.module.css'

/**
 * Trang chủ = landing giới thiệu sản phẩm cho người CHƯA đăng nhập.
 *
 * Bản design: `so_cham_cong_design_system/ui_kits/web/landing.html`.
 *
 * Render tĩnh hoàn toàn (`dynamic = 'error'`) — cố ý không gọi
 * `/auth/me` để đổi CTA thành "Vào chấm công" khi đã đăng nhập: đọc cookie ở
 * đây là biến trang bán sản phẩm thành trang động, phải render lại cho từng
 * lượt xem. Người đã đăng nhập vào `/entries` qua nav của app, không qua đây.
 */
export const dynamic = 'error'

/**
 * Số trong khối minh hoạ ở hero — dữ liệu THẬT của tài khoản demo (224 giờ /
 * 29,5 công / 27 ngày / 12.390.000) nên tỉ lệ chữ–số đúng như lúc chạy thật.
 *
 * Là hằng số, KHÔNG gọi API: khối này chỉ để minh hoạ (`aria-hidden`) và trang
 * phải render tĩnh. Màu + icon lấy từ đúng bảng mà loại công thật dùng, nên
 * huy hiệu ở đây không bao giờ lệch với huy hiệu trong app.
 */
const PREVIEW = {
  workUnits: 29.5,
  hours: 224,
  days: 27,
  income: 12_390_000,
  rows: [
    { key: 'regular', color: ENTITY_COLOR_PALETTE[0], icon: WORK_TYPE_ICONS[0], value: 22 },
    { key: 'overtime', color: ENTITY_COLOR_PALETTE[1], icon: WORK_TYPE_ICONS[1], value: 5.5 },
    { key: 'sunday', color: ENTITY_COLOR_PALETTE[3], icon: WORK_TYPE_ICONS[3], value: 2 },
  ],
} as const

const FEATURES: { key: string; icon: ReactNode }[] = [
  { key: 'workTypes', icon: <IconCategory /> },
  { key: 'multiEntry', icon: <IconCalendarCheck /> },
  { key: 'payPeriod', icon: <IconChart /> },
]

const PLATFORMS: { key: string; icon: ReactNode }[] = [
  { key: 'web', icon: <IconMonitor /> },
  { key: 'mobile', icon: <IconSmartphone /> },
]

/** Nhãn lấy từ `common.nav` — cùng chữ với topbar của 3 trang pháp lý. */
const LEGAL: { href: string; key: NavKey; icon: ReactNode }[] = [
  { href: '/privacy', key: 'privacy', icon: <IconLock /> },
  { href: '/terms', key: 'terms', icon: <IconDoc /> },
  { href: '/delete-account', key: 'deleteAccount', icon: <IconTrash /> },
]

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  setRequestLocale(locale)

  const t = await getTranslations({ locale, namespace: 'home' })
  const common = await getTranslations({ locale, namespace: 'common' })
  const format = await getFormatter({ locale })

  // Số công có 1 số thập phân kể cả khi tròn (22 → "22,0"), giống app: cột số
  // thẳng hàng đọc nhanh hơn khi mọi dòng cùng số chữ số.
  const oneDecimal = { minimumFractionDigits: 1, maximumFractionDigits: 1 }

  return (
    <>
      <TopBar
        cta={
          <>
            <Link className={`${s.btnSecondary} ${s.btnTopbar}`} href="/login">
              {t('ctaLogin')}
            </Link>
            <Link className={`${s.btnPrimary} ${s.btnTopbar}`} href="/register">
              {t('ctaCreate')}
            </Link>
          </>
        }
      />

      <div className={s.wrap}>
        <section className={s.hero}>
          <div>
            <span className={s.eyebrow}>
              <IconCloud /> {t('eyebrow')}
            </span>
            <h1 className={s.title}>{t('title')}</h1>
            <p className={s.lead}>{t('lead')}</p>
            <div className={s.ctaRow}>
              <Link className={s.btnPrimary} href="/register">
                {t('ctaCreate')}
              </Link>
              <Link className={s.btnSecondary} href="/login">
                {t('ctaLogin')}
              </Link>
            </div>
            <p className={s.ctaNote}>{t('ctaNote')}</p>
          </div>

          {/* aria-hidden: minh hoạ bằng số giả, đọc lên chỉ làm người dùng
              trình đọc màn hình tưởng đây là số liệu của họ. Nội dung thật
              tương đương đã nằm ở tiêu đề + đoạn dẫn bên trên. */}
          <div className={s.preview} aria-hidden>
            <div className={s.previewHead}>
              <strong className={s.previewTitle}>{t('preview.title')}</strong>
              <span className={s.previewPeriod}>{t('preview.period')}</span>
            </div>

            <div className={s.tiles}>
              <div className={s.tile}>
                <span className={s.tileLabel}>{t('preview.workUnits')}</span>
                <span className={s.tileValue}>{format.number(PREVIEW.workUnits, oneDecimal)}</span>
              </div>
              <div className={s.tile}>
                <span className={s.tileLabel}>{t('preview.hours')}</span>
                <span className={s.tileValue}>{format.number(PREVIEW.hours)}</span>
              </div>
              <div className={s.tile}>
                <span className={s.tileLabel}>{t('preview.days')}</span>
                <span className={s.tileValue}>{format.number(PREVIEW.days)}</span>
              </div>
              <div className={s.tile}>
                <span className={s.tileLabel}>{t('preview.income')}</span>
                <span className={`${s.tileValue} ${s.tileValueMoney}`}>
                  {format.number(PREVIEW.income)}
                </span>
              </div>
            </div>

            <div className={s.rows}>
              {PREVIEW.rows.map((row) => (
                <div key={row.key} className={s.row}>
                  <WorkTypeBadge
                    colorValue={row.color}
                    iconCodePoint={row.icon.codePoint}
                    size={30}
                  />
                  <span className={s.rowName}>{t(`preview.rows.${row.key}`)}</span>
                  <span className={s.rowNum}>{format.number(row.value, oneDecimal)}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className={s.block}>
          <h2 className={s.blockHeading}>{t('features.heading')}</h2>
          <p className={s.blockLead}>{t('features.lead')}</p>
          <div className={s.cards}>
            {FEATURES.map((feature) => (
              <article key={feature.key} className={s.card}>
                <span className={s.cardIcon}>{feature.icon}</span>
                <h3 className={s.cardTitle}>{t(`features.${feature.key}.title`)}</h3>
                <p className={s.cardText}>{t(`features.${feature.key}.desc`)}</p>
              </article>
            ))}
          </div>
        </section>

        <section className={s.block}>
          <h2 className={s.blockHeading}>{t('platforms.heading')}</h2>
          <p className={s.blockLead}>{t('platforms.lead')}</p>
          <div className={s.split}>
            {PLATFORMS.map((platform) => (
              <div key={platform.key} className={s.panel}>
                <h3 className={s.panelTitle}>
                  {platform.icon}
                  {t(`platforms.${platform.key}.title`)}
                </h3>
                <p className={s.cardText}>{t(`platforms.${platform.key}.desc`)}</p>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className={s.legalStrip}>
        <div className={s.wrap}>
          <nav className={s.legalLinks} aria-label={t('legalLabel')}>
            {LEGAL.map((item) => (
              <Link key={item.href} href={item.href}>
                {item.icon}
                {common(`nav.${item.key}`)}
              </Link>
            ))}
          </nav>
        </div>
      </div>

      <Footer nav={false} contact />
    </>
  )
}
