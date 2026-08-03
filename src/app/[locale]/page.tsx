import { getFormatter, getTranslations, setRequestLocale } from 'next-intl/server'
import type { ReactNode } from 'react'
import { AppStoreMark, GooglePlayMark } from '@/components/BrandMarks'
import { Footer, FooterColumns } from '@/components/Footer'
import { HomeAuthCta } from '@/components/HomeAuthCta'
import { HomeMotion } from '@/components/HomeMotion'
import {
  IconBadgeCheck,
  IconBell,
  IconCalendarCheck,
  IconCategory,
  IconChart,
  IconCheck,
  IconChevronDown,
  IconChevronRight,
  IconClock,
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
 * Render tĩnh hoàn toàn (`dynamic = 'error'`) — **phía server** cố ý không gọi
 * `/auth/me`: đọc cookie ở đây là biến trang bán sản phẩm thành trang động,
 * phải render lại cho từng lượt xem.
 *
 * ⚠️ **Sửa 2026-08-03.** Bản trước của comment này còn viết thêm *"Người đã đăng
 * nhập vào `/entries` qua nav của app, không qua đây"* — câu đó **là bug**, không
 * phải quyết định: chủ dự án bấm logo (`TopBar` → `href="/"`) để về trang chủ và
 * thấy nút "Đăng nhập" dù đang có session. Trang chủ **có** là đường đi thật.
 * Cụm nút giờ đi qua `HomeAuthCta` — Client Component hỏi `/bff/auth/me` **sau
 * khi hydrate**, nên trang vẫn `● SSG`. Chi tiết + 2 cách bị loại:
 * `docs/feature-status.md`.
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
 *  workspace root: `docs/business_specs/organization_mode.spec.md`). Chấm công
 *  cho cả đội / thống kê toàn tổ chức chưa có → nằm ở ô "Đang phát triển". */
const BIZ_ITEMS: { key: string; icon: ReactNode }[] = [
  { key: 'createOrg', icon: <IconUsers /> },
  { key: 'invite', icon: <IconQrCode /> },
  { key: 'roles', icon: <IconBadgeCheck /> },
  { key: 'team', icon: <IconCalendarCheck /> },
]

/** Thang quyền, vẽ theo ĐÚNG thứ tự giảm dần quyền — đây là điểm bán chính của
 *  chế độ tổ chức nên được vẽ thành hình, không để lẫn trong một dòng bullet. */
const BIZ_ROLES = ['owner', 'manager', 'member'] as const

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
            {/* Liên hệ → trang `/contact` (specs/contact REQ-12), KHÔNG còn
                `mailto:`. Lý do đổi: `mailto:` hỏng IM LẶNG trên máy chưa đặt ứng
                dụng thư mặc định — bấm vào không có gì xảy ra và người dùng kết
                luận nút bị lỗi. Trang thật thì luôn mở được, và còn thu được ngữ
                cảnh (nền tảng/ngôn ngữ/tài khoản) để hỗ trợ không phải hỏi lại.
                ⚠️ `cta` của TopBar vẫn tự ẩn ở ≤720px (bug overflow đã đo, xem
                TopBar.tsx) — nên nút này KHÔNG phải lối vào duy nhất. `/contact`
                đã nằm trong `NAV` (`src/lib/nav.ts`) nên hiện cả ở chân trang,
                luôn thấy ở mọi khổ màn hình (REQ-11.1). */}
            <Link className={`${s.btnSecondary} ${s.btnTopbar} ${s.btnContact}`} href="/contact">
              <IconMail />
              {t('contact')}
            </Link>
            {/* Cụm Đăng nhập/Tạo tài khoản đi qua `HomeAuthCta` — trang này SSG
                nên bản thân nó KHÔNG biết người xem đã đăng nhập chưa (bug
                2026-08-03). "Liên hệ" ở trên thì đứng ngoài: nó đúng cho cả hai
                trạng thái, bọc vào chỉ làm nó biến mất một nhịp lúc chờ. */}
            <HomeAuthCta
              anonymous={
                <>
                  <Link className={`${s.btnSecondary} ${s.btnTopbar}`} href="/login">
                    {t('ctaLogin')}
                  </Link>
                  <Link className={`${s.btnPrimary} ${s.btnTopbar}`} href="/register">
                    {t('ctaCreate')}
                  </Link>
                </>
              }
              signedIn={
                <Link className={`${s.btnPrimary} ${s.btnTopbar}`} href="/entries">
                  {t('ctaApp')}
                </Link>
              }
            />
          </>
        }
      />

      {/* Banner full-bleed: CỐ Ý nằm NGOÀI `.wrap`. Nền banner phải tràn hết
          chiều ngang viewport, mà `.wrap` giới hạn `--maxw` — nên `.wrap` chỉ
          mở lại SAU khi banner đóng (ở section "Dùng thế nào"). Bề rộng nội dung
          trong banner do `.heroBannerInner` giữ, khớp đúng `--maxw` nên chữ vẫn
          thẳng hàng với các section bên dưới. */}
      <div className={s.heroBanner}>
        <div className={s.heroBannerInner}>
          <section className={s.hero}>
            <div data-reveal-group>
              <span className={s.eyebrow}>
                <IconCloud /> {t('eyebrow')}
              </span>
              <h1 className={s.title}>{t('title')}</h1>
              <p className={s.lead}>{t('lead')}</p>
              {/* Cụm nút hero PHẢI sửa cùng lúc với cụm ở topbar, không phải
                  "làm thêm cho đủ": `cta` của TopBar tự ẩn ở ≤720px (xem
                  TopBar.tsx), nên trên điện thoại đây là cụm nút DUY NHẤT thấy
                  được. Sửa một chỗ là sửa bug chỉ trên desktop. */}
              <div className={s.ctaRow}>
                <HomeAuthCta
                  anonymous={
                    <>
                      <Link className={s.btnPrimary} href="/register">
                        {t('ctaCreate')}
                      </Link>
                      <Link className={s.btnSecondary} href="/login">
                        {t('ctaLogin')}
                      </Link>
                    </>
                  }
                  signedIn={
                    <Link className={s.btnPrimary} href="/entries">
                      {t('ctaApp')}
                    </Link>
                  }
                />
              </div>
              <p className={s.ctaNote}>{t('ctaNote')}</p>
            </div>

            {/* aria-hidden: minh hoạ bằng số giả, đọc lên chỉ làm người dùng
                trình đọc màn hình tưởng đây là số liệu của họ. Nội dung thật
                tương đương đã nằm ở tiêu đề + đoạn dẫn bên trên. */}
            <div className={s.preview} data-reveal data-parallax data-count-trigger aria-hidden>
              <div className={s.previewHead}>
                <strong className={s.previewTitle}>{t('preview.title')}</strong>
                <span className={s.previewPeriod}>{t('preview.period')}</span>
              </div>

              <div className={s.tiles}>
                <div className={s.tile}>
                  <span className={s.tileLabel}>{t('preview.workUnits')}</span>
                  <span
                    className={s.tileValue}
                    data-count={PREVIEW.workUnits}
                    data-count-decimals={1}
                  >
                    {format.number(PREVIEW.workUnits, oneDecimal)}
                  </span>
                </div>
                <div className={s.tile}>
                  <span className={s.tileLabel}>{t('preview.hours')}</span>
                  <span className={s.tileValue} data-count={PREVIEW.hours} data-count-decimals={0}>
                    {format.number(PREVIEW.hours)}
                  </span>
                </div>
                <div className={s.tile}>
                  <span className={s.tileLabel}>{t('preview.days')}</span>
                  <span className={s.tileValue} data-count={PREVIEW.days} data-count-decimals={0}>
                    {format.number(PREVIEW.days)}
                  </span>
                </div>
                <div className={s.tile}>
                  <span className={s.tileLabel}>{t('preview.income')}</span>
                  <span
                    className={`${s.tileValue} ${s.tileValueMoney}`}
                    data-count={PREVIEW.income}
                    data-count-decimals={0}
                  >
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
                    <span className={s.rowNum} data-count={row.value} data-count-decimals={1}>
                      {format.number(row.value, oneDecimal)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <section className={s.statStrip} data-reveal-group>
            {STATS.map((key) => (
              <div key={key} className={s.stat}>
                <span className={s.statValue}>{t(`stats.${key}Value`)}</span>
                <span className={s.statLabel}>{t(`stats.${key}Label`)}</span>
              </div>
            ))}
          </section>
        </div>
      </div>

      <div className={s.wrap}>
        <section className={s.block}>
          <h2 className={s.blockHeading} data-reveal>
            {t('steps.heading')}
          </h2>
          <p className={s.blockLead} data-reveal>
            {t('steps.lead')}
          </p>
          <div className={s.steps} data-reveal-group>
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
          <h2 className={s.blockHeading} data-reveal>
            {t('features.heading')}
          </h2>
          <p className={s.blockLead} data-reveal>
            {t('features.lead')}
          </p>
          <div className={s.cards} data-reveal-group>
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
            <div className={s.bizIntro} data-reveal-group>
              <span className={s.eyebrow}>
                <IconUsers /> {t('business.eyebrow')}
              </span>
              <h2 className={s.bizHeading}>{t('business.heading')}</h2>
              <p className={s.bizLead}>{t('business.lead')}</p>

              {/* `ul` + `aria-label`: thang quyền là một DANH SÁCH có thứ tự ý
                  nghĩa, không phải trang trí — người dùng trình đọc màn hình
                  phải nghe được 3 mức, nên không `aria-hidden` như các khối
                  minh hoạ khác trên trang. Mũi tên thì `aria-hidden` vì "Owner
                  ›  Manager" đọc lên không thêm nghĩa gì. */}
              <ul className={s.roleLadder} data-reveal-group aria-label={t('business.rolesLabel')}>
                {BIZ_ROLES.map((role, i) => (
                  <li key={role} className={s.roleStep}>
                    {i > 0 && <IconChevronRight />}
                    <span className={s.roleChip}>
                      <strong className={s.roleName}>{t(`business.roles.${role}.name`)}</strong>
                      <span className={s.roleDesc}>{t(`business.roles.${role}.desc`)}</span>
                    </span>
                  </li>
                ))}
              </ul>

              {/* ⚠️ CTA chính trỏ `/register`, KHÔNG phải route tạo tổ chức:
                  chế độ tổ chức hiện chỉ chạy trong app Flutter, web phase 3
                  (dashboard Owner/Manager) chưa có route nào. Chủ dự án đã chốt
                  2026-07-29 là sẽ làm chức năng doanh nghiệp trên web — khi
                  route đó tồn tại thì đổi `href` ở đây, đừng thêm nút thứ ba. */}
              <div className={s.ctaRow}>
                <Link className={s.btnPrimary} href="/register">
                  {t('business.ctaPrimary')}
                </Link>
                <Link className={s.btnSecondary} href="/contact">
                  <IconMail />
                  {t('business.ctaSecondary')}
                </Link>
              </div>
            </div>

            <div className={s.bizCardsCol}>
              <div className={s.bizCards} data-reveal-group>
                {BIZ_ITEMS.map((item) => (
                  <div key={item.key} className={s.bizCard}>
                    <span className={s.bizCardIcon}>{item.icon}</span>
                    <div>
                      <h3 className={s.bizCardTitle}>{t(`business.items.${item.key}.title`)}</h3>
                      <p className={s.bizCardText}>{t(`business.items.${item.key}.desc`)}</p>
                    </div>
                  </div>
                ))}
              </div>
              {/* Nói thẳng phần chưa có — xem BIZ_ITEMS. */}
              <p className={s.bizSoon}>
                <IconClock />
                <span>
                  <strong>{t('business.soonLabel')}</strong> {t('business.soon')}
                </span>
              </p>
            </div>
          </div>
        </section>

        <section className={s.block}>
          <h2 className={s.blockHeading} data-reveal>
            {t('privacy.heading')}
          </h2>
          <p className={s.blockLead} data-reveal>
            {t('privacy.lead')}
          </p>
          <div className={s.privacyGrid} data-reveal-group>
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
          <h2 className={s.blockHeading} data-reveal>
            {t('platforms.heading')}
          </h2>
          <p className={s.blockLead} data-reveal>
            {t('platforms.lead')}
          </p>
          <div className={s.split} data-reveal-group>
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
          <h2 className={s.blockHeading} data-reveal>
            {t('faq.heading')}
          </h2>
          <p className={s.blockLead} data-reveal>
            {t('faq.lead')}
          </p>
          <div className={s.faq} data-reveal-group>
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
          <div className={s.installBlock} data-reveal-group>
            <div>
              <h2 className={s.blockHeading}>{t('install.heading')}</h2>
              <p className={s.blockLead}>{t('install.lead')}</p>

              <div className={s.chipRow} data-reveal-group="chips">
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

      {/* `id` để 2 trang kết quả của newsletter link về đây bằng `/#newsletter`
          (lối đăng ký lại — REQ-2.1 và ca bấm nhầm huỷ nhận). Không dựng form
          đăng ký thứ hai trên trang kết quả: hai form gọi cùng endpoint là hai
          chỗ phải sửa mỗi lần đổi copy. */}
      <div className={s.newsletter} id="newsletter">
        <div className={s.newsletterInner} data-reveal-group>
          <div>
            <h2 className={s.newsletterHeading}>{t('newsletter.heading')}</h2>
            <p className={s.newsletterLead}>{t('newsletter.lead')}</p>
          </div>
          {/* Chuỗi resolve sẵn ở đây rồi truyền vào: `NewsletterForm` là Client
              Component mà namespace `home` cố tình không nằm trong
              `clientMessages` của layout — xem comment trong NewsletterForm.tsx. */}
          <div>
            <NewsletterForm
              locale={locale}
              placeholder={t('newsletter.placeholder')}
              submitLabel={t('newsletter.submit')}
              submittingLabel={t('newsletter.submitting')}
              note={t('newsletter.note')}
              invalidMessage={t('newsletter.invalid')}
              sentMessageTemplate={t('newsletter.sent', { email: '{email}' })}
              alreadyMessage={t('newsletter.already')}
              recentlySentMessage={t('newsletter.recentlySent', { email: CONTACT_EMAIL })}
              rateLimitedMessage={t('newsletter.rateLimited')}
              errorMessage={t('newsletter.error', { email: CONTACT_EMAIL })}
            />
            <p className={s.newsletterPrivacy}>
              {t('newsletter.privacyNote')}{' '}
              <Link href="/privacy">{t('newsletter.privacyLink')}</Link>
            </p>
          </div>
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
                  <Link href="/settings">{common('nav.settings')}</Link>
                </li>
                <li>
                  {/*
                    🔴 Sửa 2026-07-30: trước đây trỏ `/stats` + `common('nav.stats')`.
                    Cả route lẫn khoá message đều đã bị xoá khi gộp 3 trang thành
                    `/reconcile` — và next-intl resolve khoá **lúc chạy**, nên
                    `npm run build` vẫn pass còn trang chủ thì lỗi
                    `MISSING_MESSAGE` ngay khi mở. Đúng cái bẫy mà
                    `specs/_templates/design.web.md` đã ghi: "lệch key là lỗi
                    runtime, không phải warning".
                  */}
                  <Link href="/reconcile">{common('nav.reconcile')}</Link>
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
                {/* Trang liên hệ đứng TRƯỚC địa chỉ email: form gửi được ngay
                    không cần ứng dụng thư, còn email thô thì phụ thuộc máy người
                    dùng có mail client hay không (REQ-11). */}
                <li>
                  <Link href="/contact">{common('nav.contact')}</Link>
                </li>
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

      {/* Phần JS của lớp chuyển động — không render gì, chỉ gắn `data-revealed`
          / `--parallax-y` lên DOM ở trên. Đặt CUỐI cây để nó chạy sau khi mọi
          phần tử nó cần đã có mặt.

          ⚠️ Đây là Client Component DUY NHẤT chạy các rule `[data-reveal]` ở
          globals.css. Attribute `data-reveal*` vì vậy chỉ được đặt trong file
          này — đưa vào một component dùng chung (Footer, TopBar) là trang nào
          không mount `HomeMotion` sẽ ẩn mất khối đó VĨNH VIỄN, vì `motion-ready`
          do PREFS_SCRIPT gắn ở MỌI trang còn JS gỡ ẩn thì không. */}
      <HomeMotion locale={locale} />
    </>
  )
}
