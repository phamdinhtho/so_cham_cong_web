import { getFormatter, getTranslations, setRequestLocale } from 'next-intl/server'
import type { ReactNode } from 'react'
import { AppStoreMark, GooglePlayMark } from '@/components/BrandMarks'
import { Footer, FooterColumns } from '@/components/Footer'
import {
  IconBadgeCheck,
  IconBell,
  IconCalendarCheck,
  IconCategory,
  IconChart,
  IconCheck,
  IconChevronDown,
  IconCloud,
  IconDoc,
  IconDownload,
  IconLock,
  IconMail,
  IconMonitor,
  IconPayments,
  IconQrCode,
  IconShield,
  IconSmartphone,
  IconTrash,
  IconUsers,
  IconWifiOff,
} from '@/components/icons'
import { NewsletterForm } from '@/components/NewsletterForm'
import { PhoneMockup } from '@/components/PhoneMockup'
import { TopBar } from '@/components/TopBar'
import { WorkTypeBadge } from '@/components/WorkTypeBadge'
import { Link } from '@/i18n/navigation'
import { ENTITY_COLOR_PALETTE } from '@/lib/entity-colors'
import { CONTACT_EMAIL, type NavKey } from '@/lib/nav'
import { WORK_TYPE_ICONS } from '@/lib/work-type-icons'
import s from '@/styles/home.module.css'

/** URL Play Store — `applicationId` thật trong `so_cham_cong_app/android/app/build.gradle`.
 *
 * ⚠️ Link này sẽ ra trang "không tìm thấy" cho tới khi app được cấp production
 * access: `so_cham_cong_app/docs/release-checklist.md` cho thấy app còn ở closed
 * testing (mốc đủ 14 ngày tester là 2026-08-06, bước "Apply for production" chưa
 * tick). Chủ dự án chốt dùng link thật luôn (2026-07-29) — ghi lại để lúc đó
 * không ai tưởng là bug. */
const PLAY_STORE_URL =
  'https://play.google.com/store/apps/details?id=com.sochamcong.so_cham_cong_app'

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
  { key: 'allowances', icon: <IconPayments /> },
  { key: 'exports', icon: <IconDoc /> },
  { key: 'offline', icon: <IconWifiOff /> },
]

const STATS = ['free', 'ads', 'types', 'platforms'] as const
const STEPS = ['declare', 'log', 'review'] as const

/** Chỉ liệt kê thứ ĐÃ code thật trong app (O1 của
 *  `so_cham_cong_app/docs/business_specs/organization_mode.spec.md`). Chấm công
 *  cho cả đội / thống kê toàn tổ chức chưa có → nằm ở ô "Đang phát triển". */
const BIZ_ITEMS: { key: string; icon: ReactNode }[] = [
  { key: 'createOrg', icon: <IconUsers /> },
  { key: 'invite', icon: <IconQrCode /> },
  { key: 'roles', icon: <IconBadgeCheck /> },
  { key: 'team', icon: <IconCalendarCheck /> },
]

const PRIVACY_ITEMS: { key: string; icon: ReactNode }[] = [
  { key: 'offline', icon: <IconSmartphone /> },
  { key: 'otp', icon: <IconShield /> },
  { key: 'lock', icon: <IconLock /> },
  { key: 'erase', icon: <IconTrash /> },
]

const FAQ_ITEMS = ['cost', 'period', 'offline', 'naming'] as const

const INSTALL_CHIPS: { key: string; icon: ReactNode }[] = [
  { key: 'tap', icon: <IconCheck /> },
  { key: 'offline', icon: <IconWifiOff /> },
  { key: 'types', icon: <IconCategory /> },
  { key: 'allowances', icon: <IconPayments /> },
  { key: 'slip', icon: <IconDoc /> },
  { key: 'csv', icon: <IconDownload /> },
  { key: 'reminder', icon: <IconBell /> },
  { key: 'lock', icon: <IconLock /> },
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
            {/* Liên hệ = mailto thật, không phải anchor xuống footer: người bấm
                "Liên hệ" muốn gửi được thư ngay, không phải bị cuộn đi chỗ khác.
                ⚠️ `cta` của TopBar tự ẩn ở ≤720px (bug overflow đã đo, xem
                TopBar.tsx) — nên trên mobile nút này không có. Đường đi thay thế
                là email trong footer, luôn hiện. */}
            <a
              className={`${s.btnSecondary} ${s.btnTopbar} ${s.btnContact}`}
              href={`mailto:${CONTACT_EMAIL}`}
            >
              <IconMail />
              {t('contact')}
            </a>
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

        <section className={s.statStrip}>
          {STATS.map((key) => (
            <div key={key} className={s.stat}>
              <span className={s.statValue}>{t(`stats.${key}Value`)}</span>
              <span className={s.statLabel}>{t(`stats.${key}Label`)}</span>
            </div>
          ))}
        </section>

        <section className={s.block}>
          <h2 className={s.blockHeading}>{t('steps.heading')}</h2>
          <p className={s.blockLead}>{t('steps.lead')}</p>
          <div className={s.steps}>
            {STEPS.map((key, i) => (
              <div key={key} className={s.step}>
                <span className={s.stepNum} aria-hidden>
                  {i + 1}
                </span>
                <h3 className={s.cardTitle}>{t(`steps.${key}.title`)}</h3>
                <p className={s.cardText}>{t(`steps.${key}.desc`)}</p>
              </div>
            ))}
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
          <div className={s.bizBlock}>
            <div>
              <span className={s.eyebrow}>
                <IconUsers /> {t('business.eyebrow')}
              </span>
              <h2 className={s.blockHeading} style={{ marginTop: 14 }}>
                {t('business.heading')}
              </h2>
              <p className={s.blockLead} style={{ marginBottom: 0 }}>
                {t('business.lead')}
              </p>
            </div>
            <div>
              <ul className={s.bizList}>
                {BIZ_ITEMS.map((item) => (
                  <li key={item.key} className={s.bizItem}>
                    {item.icon}
                    <span>{t(`business.${item.key}`)}</span>
                  </li>
                ))}
              </ul>
              {/* Nói thẳng phần chưa có — xem BIZ_ITEMS. */}
              <p className={s.bizSoon}>
                <strong>{t('business.soonLabel')}</strong> {t('business.soon')}
              </p>
            </div>
          </div>
        </section>

        <section className={s.block}>
          <h2 className={s.blockHeading}>{t('privacy.heading')}</h2>
          <p className={s.blockLead}>{t('privacy.lead')}</p>
          <div className={s.privacyGrid}>
            {PRIVACY_ITEMS.map((item) => (
              <div key={item.key} className={s.privacyItem}>
                <span className={s.privacyIcon}>{item.icon}</span>
                <div>
                  <h3 className={s.privacyTitle}>{t(`privacy.${item.key}.title`)}</h3>
                  <p className={s.privacyText}>{t(`privacy.${item.key}.desc`)}</p>
                </div>
              </div>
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

        <section className={s.block}>
          <h2 className={s.blockHeading}>{t('faq.heading')}</h2>
          <p className={s.blockLead}>{t('faq.lead')}</p>
          <div className={s.faq}>
            {FAQ_ITEMS.map((key, i) => (
              // `<details>` thật, không JS: mở được cả khi script lỗi, và Google
              // đọc được nội dung câu trả lời. Mở sẵn câu đầu để người ta thấy
              // ngay đây là khối bấm mở được.
              <details key={key} className={s.faqItem} open={i === 0}>
                <summary className={s.faqSummary}>
                  {t(`faq.${key}.q`)}
                  <IconChevronDown />
                </summary>
                <p className={s.faqAnswer}>{t(`faq.${key}.a`)}</p>
              </details>
            ))}
          </div>
        </section>

        <section className={s.block}>
          <div className={s.installBlock}>
            <div>
              <h2 className={s.blockHeading}>{t('install.heading')}</h2>
              <p className={s.blockLead}>{t('install.lead')}</p>

              <div className={s.chipRow}>
                {INSTALL_CHIPS.map((chip) => (
                  <span key={chip.key} className={s.featChip}>
                    {chip.icon}
                    {t(`install.chips.${chip.key}`)}
                  </span>
                ))}
              </div>

              <div className={s.installRow}>
                <a className={s.storeBtn} href={PLAY_STORE_URL}>
                  <GooglePlayMark />
                  <span>
                    <span className={s.storeSmall}>{t('install.playSmall')}</span>
                    {t('install.playName')}
                  </span>
                </a>
                {/* Chưa có bản iOS nào. `aria-disabled` + `title` nói rõ trạng
                    thái; không dùng `href` giả để không ai bấm vào rồi đi đâu cả. */}
                <span
                  className={`${s.storeBtn} ${s.storeBtnSoon}`}
                  role="link"
                  aria-disabled="true"
                  title={t('install.appStoreSoon')}
                >
                  <AppStoreMark />
                  <span>
                    <span className={s.storeSmall}>{t('install.appSmall')}</span>
                    {t('install.appName')}
                  </span>
                </span>
                <Link className={s.btnSecondary} href="/register">
                  {t('install.web')}
                </Link>
              </div>

              <p className={s.installNote}>{t('install.note')}</p>
            </div>

            <PhoneMockup />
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

      <div className={s.newsletter}>
        <div className={s.newsletterInner}>
          <div>
            <h2 className={s.newsletterHeading}>{t('newsletter.heading')}</h2>
            <p className={s.newsletterLead}>{t('newsletter.lead')}</p>
          </div>
          {/* Chuỗi resolve sẵn ở đây rồi truyền vào: `NewsletterForm` là Client
              Component mà namespace `home` cố tình không nằm trong
              `clientMessages` của layout — xem comment trong NewsletterForm.tsx. */}
          <NewsletterForm
            placeholder={t('newsletter.placeholder')}
            submitLabel={t('newsletter.submit')}
            note={t('newsletter.note')}
            invalidMessage={t('newsletter.invalid')}
            openedMessage={t('newsletter.opened', { email: CONTACT_EMAIL })}
          />
        </div>
      </div>

      <Footer
        columns={
          <FooterColumns
            brand={common('brand')}
            about={t('footerCols.about')}
            productHeading={t('footerCols.productHeading')}
            productLinks={
              <>
                <li>
                  <Link href="/entries">{common('nav.entries')}</Link>
                </li>
                <li>
                  <Link href="/work-types">{common('nav.workTypes')}</Link>
                </li>
                <li>
                  <Link href="/stats">{common('nav.stats')}</Link>
                </li>
              </>
            }
            docsHeading={t('footerCols.docsHeading')}
            docsLinks={LEGAL.map((item) => (
              <li key={item.href}>
                <Link href={item.href}>{common(`nav.${item.key}`)}</Link>
              </li>
            ))}
            contactHeading={t('footerCols.contactHeading')}
            contactLinks={
              <>
                <li>
                  <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
                </li>
                <li>
                  <Link href="/login">{t('ctaLogin')}</Link>
                </li>
                <li>
                  <Link href="/register">{t('ctaCreate')}</Link>
                </li>
              </>
            }
          />
        }
      />
    </>
  )
}
