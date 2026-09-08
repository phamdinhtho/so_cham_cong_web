import type { Metadata } from 'next'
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
  IconChat,
  IconCheck,
  IconCheckCircle,
  IconChevronDown,
  IconChevronRight,
  IconClock,
  IconCloud,
  IconCompass,
  IconDoc,
  IconDownload,
  IconHome,
  IconInfo,
  IconLock,
  IconMail,
  IconMonitor,
  IconPayments,
  IconShield,
  IconSmartphone,
  IconTrash,
  IconUsers,
  IconWifiOff,
} from '@/components/icons'
import { NewsletterForm } from '@/components/NewsletterForm'
import { PhoneMockup } from '@/components/PhoneMockup'
import { ProductShot } from '@/components/ProductShot'
import { TeamGridMockup } from '@/components/TeamGridMockup'
import { TopBar } from '@/components/TopBar'
import { WorkTypeBadge } from '@/components/WorkTypeBadge'
import { Link } from '@/i18n/navigation'
import { ENTITY_COLOR_PALETTE } from '@/lib/entity-colors'
import { CONTACT_EMAIL, type NavKey } from '@/lib/nav'
import { jsonLdProps, publicPageMetadata } from '@/lib/seo'
import { SITE_URL, absoluteUrl } from '@/lib/site'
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
 * canonical + hreflang + Open Graph của trang chủ — xem `src/lib/seo.ts` cho
 * lý do khối này phải sinh ở từng trang.
 *
 * ⚠️ `title` bọc `absolute`: layout đã khai template `%s — Sổ Chấm Công`, để
 * chuỗi trần ở đây là ra "Sổ Chấm Công — … — Sổ Chấm Công". Các trang con
 * (privacy, contact…) thì NGƯỢC LẠI, cần template nối brand nên để chuỗi trần.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'home' })
  const common = await getTranslations({ locale, namespace: 'common' })

  const title = `${common('brand')} — ${t('subtitle')}`
  const meta = publicPageMetadata({
    locale,
    path: '/',
    title,
    description: t('metaDescription'),
    siteName: common('brand'),
  })
  return { ...meta, title: { absolute: title } }
}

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

/** "Dành cho ai" — mỗi nghề một cặp (chỗ chấm công của nghề đó lệch chuẩn ở
 *  đâu → thứ trong app trả lời nó). Section này gánh hai việc: người đọc tự
 *  nhận ra mình, và Google nhận ra các cụm từ khoá dài ("chấm công công
 *  trình", "chấm công quán ăn"…) mà trang trước đây không nói chữ nào. */
const WHO_ITEMS: { key: string; icon: ReactNode }[] = [
  { key: 'construction', icon: <IconHome /> },
  { key: 'factory', icon: <IconClock /> },
  { key: 'shop', icon: <IconPayments /> },
  { key: 'monthly', icon: <IconShield /> },
  { key: 'freelance', icon: <IconDoc /> },
  { key: 'accountant', icon: <IconChart /> },
]

/** Chỉ liệt kê thứ ĐÃ code thật (đối chiếu `docs/feature-status.md` 2026-08-03).
 *
 *  🔴 Bản trước có 4 ô (tạo tổ chức / mời / 3 vai / danh sách đội) và ô "Đang
 *  phát triển" ghi *"chấm công thay cho cả đội, thống kê toàn tổ chức"* — câu đó
 *  đúng lúc viết (29/07) và SAI từ 31/07: O3, O5a, O9, O11, O12, O13, O17, O19,
 *  O5b đều đã ship. Trang chủ khi đó **bán thấp hơn sản phẩm ~10 tính năng**,
 *  ở đúng phần chủ dự án gọi là quan trọng nhất của bản web.
 *
 *  Thứ tự cố ý theo vòng đời một kỳ lương: chấm → xem bảng → (ai được làm gì)
 *  → kỳ → mô hình lương → đơn giá → tiền → phiếu → nhật ký → khoá sổ. */
const BIZ_ITEMS: { key: string; icon: ReactNode }[] = [
  { key: 'teamEntry', icon: <IconUsers /> },
  { key: 'matrix', icon: <IconCategory /> },
  { key: 'roles', icon: <IconBadgeCheck /> },
  { key: 'period', icon: <IconCalendarCheck /> },
  { key: 'salaryModel', icon: <IconChart /> },
  { key: 'workplaces', icon: <IconHome /> },
  { key: 'money', icon: <IconPayments /> },
  { key: 'slip', icon: <IconDoc /> },
  { key: 'audit', icon: <IconClock /> },
  { key: 'lock', icon: <IconLock /> },
]

/** Thang quyền, vẽ theo ĐÚNG thứ tự giảm dần quyền — đây là điểm bán chính của
 *  chế độ tổ chức nên được vẽ thành hình, không để lẫn trong một dòng bullet.
 *
 *  🔴 BỐN vai, khớp `OrgRole` trong `src/lib/org.ts` — bản trước thiếu Kế toán,
 *  tức trang chủ mô tả sai mô hình quyền của chính sản phẩm. "Quản lý không
 *  thấy tiền, Kế toán mới thấy" là điểm bán, không phải chi tiết kỹ thuật. */
const BIZ_ROLES = ['owner', 'manager', 'accountant', 'member'] as const

const PRIVACY_ITEMS: { key: string; icon: ReactNode }[] = [
  { key: 'offline', icon: <IconSmartphone /> },
  { key: 'otp', icon: <IconShield /> },
  { key: 'lock', icon: <IconLock /> },
  { key: 'erase', icon: <IconTrash /> },
]

/** 11 câu, và thứ tự có chủ đích: 5 câu đầu là câu của người sắp TRẢ TIỀN
 *  người khác (đội nhóm, quyền xem tiền, người không tài khoản) — nhóm này
 *  quyết định nhanh và bỏ đi nhanh nhất. Toàn bộ danh sách cũng là nguồn của
 *  khối JSON-LD `FAQPage` ở cuối trang — thêm/bớt ở đây là schema tự khớp. */
const FAQ_ITEMS = [
  'cost',
  'team',
  'money',
  'noAccount',
  'monthly',
  'period',
  'offline',
  'naming',
  'dispute',
  'excel',
  'ios',
] as const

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
              {/*
                Lối vào hướng dẫn sử dụng — trước 07/09/2026 trang chủ KHÔNG có
                đường nào tới `/guide` dù nó đã nằm trong `NAV`, vì trang chủ dùng
                chân trang 4 cột (bỏ qua hàng link của `NAV`).

                Là LINK CHỮ, không phải nút thứ ba: cụm CTA đã có "Tạo tài khoản"
                + "Đăng nhập", thêm nút nữa là ba nút ngang cấp và loãng mất hành
                động chính. Đặt NGOÀI `HomeAuthCta` vì nó đúng cho cả người đã và
                chưa đăng nhập — giống nút "Liên hệ" ở topbar.

                🔴 Màu khai tay trong `.heroGuide`, xem cảnh báo đầu
                `home.module.css`: `a` global lấy `--brand-dark` (xanh đậm), trên
                nền banner tối thì gần như vô hình.
              */}
              <p className={s.heroGuide}>
                <Link href="/guide">
                  {t('ctaGuide')}
                  <IconChevronRight />
                </Link>
              </p>
              {/* Hai chế độ — tín hiệu sớm nhất trên trang rằng đây không chỉ
                  là app chấm công cá nhân. Đặt SAU cụm CTA: nó là thông tin
                  định vị, không phải nút, không được tranh chỗ với "Tạo tài
                  khoản". */}
              <p className={s.modeStrip}>
                <span className={s.modeLabel}>{t('modes.label')}</span>
                <span className={s.modeChip}>
                  <IconCheckCircle /> {t('modes.personal')}
                </span>
                <span className={s.modeChip}>
                  <IconUsers /> {t('modes.org')}
                </span>
              </p>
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
          <span className={s.eyebrow} data-reveal>
            <IconCompass /> {t('steps.eyebrow')}
          </span>
          <h2 className={s.blockHeading} data-reveal>
            {t('steps.heading')}
          </h2>
          <p className={s.blockLead} data-reveal>
            {t('steps.lead')}
          </p>
          {/*
            Ảnh màn Thống kê — bằng chứng cho bước 3 ("xem lại"), và là chỗ DUY
            NHẤT trên trang chủ hiện ra một con số tiền thật của sản phẩm:
            thu nhập → tạm ứng → khoản trừ → **thực nhận**. Đúng chuỗi mà cả
            v2.0.0 tồn tại để trả lời ("chủ còn nợ tôi bao nhiêu").

            Lấy từ bộ ảnh Play Store v2.0.0 (đã được duyệt công khai) chứ không
            phải `public/guide/`: 11/12 ảnh web trong đó không đăng được — trạng
            thái rỗng, dấu `[test-accounts]`, hoặc tiền hiện ra có phần thập phân.
            Xem docblock `TeamGridMockup`.
          */}
          <div className={s.stepsShot} data-reveal>
            <ProductShot
              src="/assets/img/home/home-thong-ke-v2.webp"
              w={540}
              h={900}
              kind="phone"
              alt={t('shots.statsAlt')}
              caption={t('shots.statsCaption')}
            />
          </div>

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
          <span className={s.eyebrow} data-reveal>
            <IconCheckCircle /> {t('features.eyebrow')}
          </span>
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
      </div>

      {/* Band nền so le — cùng kỹ thuật full-bleed với `.heroBanner`/`.newsletter`:
          wrapper tràn viewport, `-inner`/`.wrap` giữ `--maxw`. Trang trước đây
          là ~3.500px một màu nền từ sau banner tới newsletter, section nọ dính
          section kia; hai band (`who` + `faq`) cắt nó thành các chương. */}
      <div className={s.band}>
        <div className={s.wrap}>
          <section className={s.block}>
            <span className={s.eyebrow} data-reveal>
              <IconChat /> {t('who.eyebrow')}
            </span>
            <h2 className={s.blockHeading} data-reveal>
              {t('who.heading')}
            </h2>
            <p className={s.blockLead} data-reveal>
              {t('who.lead')}
            </p>
            <div className={s.whoGrid} data-reveal-group>
              {WHO_ITEMS.map((item) => (
                <article key={item.key} className={s.whoCard}>
                  <h3 className={s.whoTitle}>
                    <span className={s.cardIcon}>{item.icon}</span>
                    {t(`who.items.${item.key}.title`)}
                  </h3>
                  {/* Cặp "chỗ lệch của nghề → thứ trả lời nó" — giữ ĐÚNG cấu
                      trúc hai đoạn, không gộp thành một câu: người đọc lướt chỉ
                      đọc dòng đầu (in nghiêng, là vấn đề của họ), thấy đúng mới
                      đọc tiếp phần trả lời. */}
                  <p className={s.whoNeed}>{t(`who.items.${item.key}.need`)}</p>
                  <p className={s.whoAnswer}>
                    <IconCheck />
                    <span>{t(`who.items.${item.key}.answer`)}</span>
                  </p>
                </article>
              ))}
            </div>
          </section>
        </div>
      </div>

      <div className={s.wrap}>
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
                  phải nghe được 4 mức, nên không `aria-hidden` như các khối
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
            </div>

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

            {/*
              Minh hoa bang cong doi — dat GIUA cac the va cum CTA: nguoi doc vua
              doc xong "lam duoc gi", thay hinh, roi moi toi nut. Dat truoc cac the
              la hinh phai ganh viec giai thich ma no khong lam duoc.

              Dung mock token, KHONG anh chup: ca 12 anh chup web trong
              `public/guide/` deu khong dang duoc len trang ban hang — xem docblock
              cua `TeamGridMockup` liet ke tung cai va vi sao.
            */}
            <div className={s.bizShot} data-reveal>
              <TeamGridMockup />
            </div>

            <div className={s.bizFooter} data-reveal-group>
              {/* Nói thẳng phần chưa có — xem BIZ_ITEMS. */}
              <p className={s.bizSoon}>
                <IconClock />
                <span>
                  <strong>{t('business.soonLabel')}</strong> {t('business.soon')}
                </span>
              </p>
              {/* ⚠️ CTA chính trỏ `/register`: sau đăng ký, đường tạo tổ chức là
                  mục "Tổ chức" trên nav (`/org` tự vào onboarding khi chưa thuộc
                  tổ chức nào — xem `APP_NAV` trong `src/lib/nav.ts`). Đừng thêm
                  nút thứ ba trỏ thẳng `/org`: người chưa đăng nhập sẽ chỉ gặp
                  trang login, thêm một bước mà không thêm thông tin. */}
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
          </div>
        </section>

        <section className={s.block}>
          <span className={s.eyebrow} data-reveal>
            <IconShield /> {t('privacy.eyebrow')}
          </span>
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
          <span className={s.eyebrow} data-reveal>
            <IconMonitor /> {t('platforms.eyebrow')}
          </span>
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
                {/*
                  🔴 Khoa message viet LITERAL, khong truyen qua bien: `check:messages`
                  chi do duoc `t('...')` dang chuoi hang. Nhet khoa vao `PLATFORMS`
                  roi goi `t(platform.shot.altKey)` la mat lop kiem do — cung cai bay
                  da ghi o `OrgPeriodNav.tsx`, va next-intl thi loi luc CHAY.

                  Chi panel Android co anh: day la anh chup THAT duy nhat trong
                  `public/guide/` dang duoc len trang ban hang (khong trang thai rong,
                  khong dau `[test-accounts]`, khong loi dinh dang tien).
                */}
                {platform.key === 'mobile' ? (
                  <ProductShot
                    src="/assets/img/home/home-doi-v2.webp"
                    w={540}
                    h={900}
                    kind="phone"
                    alt={t('shots.appTeamAlt')}
                    caption={t('shots.appTeamCaption')}
                  />
                ) : null}
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Band thứ hai — xem chú thích ở band `who`. */}
      <div className={s.band}>
        <div className={s.wrap}>
          <section className={s.block}>
            <span className={s.eyebrow} data-reveal>
              <IconInfo /> {t('faq.eyebrow')}
            </span>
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
                // ngay đây là khối bấm mở được. Nội dung 11 câu này cũng là nguồn
                // của khối JSON-LD `FAQPage` cuối trang — sửa ở messages là cả
                // hai cùng đổi, không thể lệch.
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
        </div>
      </div>

      <div className={s.wrap}>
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
                <Link className={s.btnPrimary} href="/register">
                  {t('install.web')}
                </Link>
              </div>

              {/*
                🔴 Khối này là LỐI THOÁT của người dùng iOS, không phải chú thích
                thêm cho đẹp. Trước 2026-09-01 nút App Store là ngõ cụt: nó nói
                "chưa phát hành" rồi hết — người dùng iPhone đọc xong không có
                việc gì để làm, trong khi bản web đã đủ MỌI chức năng cho họ.
                Nên nút "dùng trên web" đã đổi thành nút CHÍNH ở hàng trên, và
                đây là hướng dẫn cài lên màn hình chính để nó dùng như một app.
              */}
              <div className={s.iosHint}>
                <p className={s.iosHintTitle}>{t('install.iosTitle')}</p>
                <p className={s.iosHintSteps}>{t('install.iosSteps')}</p>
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
            docsLinks={
              <>
                {/*
                  Hướng dẫn đứng ĐẦU cột "Tài liệu": nó là tài liệu người dùng thật
                  sự cần đọc, ba trang dưới là trang phải có.

                  Cố ý KHÔNG thêm vào `LEGAL` — mảng đó còn dùng cho dải link pháp
                  lý phía trên (`aria-label` là "pháp lý"), mà hướng dẫn sử dụng
                  không phải văn bản pháp lý.
                */}
                <li>
                  <Link href="/guide">{common('nav.guide')}</Link>
                </li>
                {LEGAL.map((item) => (
                  <li key={item.href}>
                    <Link href={item.href}>{common(`nav.${item.key}`)}</Link>
                  </li>
                ))}
              </>
            }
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

      {/* Dữ liệu có cấu trúc (schema.org) — thứ đưa FAQ lên rich result và nói
          với Google "đây là một phần mềm, miễn phí, chạy web + Android" thay vì
          để nó tự đoán từ chữ. Ba node trong một `@graph`:

          - `WebSite`: tên + URL gốc, khai cả hai ngôn ngữ.
          - `SoftwareApplication`: mô tả sản phẩm. `offers.price: 0` là mệnh đề
            kiểm chứng được (cùng tinh thần `.statStrip`: không bịa số) — và CỐ Ý
            không có `aggregateRating`: app chưa phát hành công khai, sao đánh
            giá lúc này là số bịa, đúng thứ statStrip đã từ chối. Cũng cố ý
            không có `downloadUrl` trỏ Play Store: link đó còn 404 tới khi app
            được cấp production access (xem chú thích `PLAY_STORE_URL`) — người
            bấm từ trang thì đọc được dòng giải thích, Googlebot thì chỉ thấy 404.
          - `FAQPage`: build từ ĐÚNG mảng `FAQ_ITEMS` đang render ở trên — nội
            dung schema và nội dung nhìn thấy không thể lệch nhau, đó là điều
            kiện Google đặt ra cho FAQ rich result.

          Escape/serialize: xem `jsonLdProps` trong `src/lib/seo.ts`. */}
      <script
        {...jsonLdProps({
          '@context': 'https://schema.org',
          '@graph': [
            {
              '@type': 'WebSite',
              name: common('brand'),
              url: SITE_URL,
              inLanguage: ['vi', 'en'],
              image: `${SITE_URL}/assets/img/home/home-thong-ke-v2.webp`,
            },
            {
              '@type': 'SoftwareApplication',
              name: common('brand'),
              applicationCategory: 'BusinessApplication',
              operatingSystem: 'Web, Android',
              description: t('metaDescription'),
              url: absoluteUrl(locale, '/'),
              offers: { '@type': 'Offer', price: '0', priceCurrency: 'VND' },
              /*
               * `screenshot` la field schema.org DANH RIENG cho `SoftwareApplication`
               * — Google doc no cho ket qua giau (rich result) cua ung dung. Truoc
               * 08/09/2026 ca khoi JSON-LD khong co field anh nao, tuc phan SEO-ve-anh
               * duy nhat cua trang la `og:image` (chi dung cho social, khong cho
               * Search).
               *
               * URL phai TUYET DOI (`SITE_URL`), khong phai `/guide/...`: Google
               * khong resolve duong dan tuong doi trong JSON-LD — cung ly do da ghi
               * o `src/lib/site.ts`.
               *
               * Chi khai anh chup THAT. Hai mock dung bang token (`PhoneMockup`,
               * `TeamGridMockup`) khong vao day: `screenshot` nghia la anh man hinh
               * that cua ung dung, khai mot hinh ve vao do la noi sai.
               */
              screenshot: [
                `${SITE_URL}/assets/img/home/home-thong-ke-v2.webp`,
                `${SITE_URL}/assets/img/home/home-doi-v2.webp`,
              ],
            },
            {
              '@type': 'FAQPage',
              mainEntity: FAQ_ITEMS.map((key) => ({
                '@type': 'Question',
                name: t(`faq.${key}.q`),
                acceptedAnswer: { '@type': 'Answer', text: t(`faq.${key}.a`) },
              })),
            },
          ],
        })}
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
