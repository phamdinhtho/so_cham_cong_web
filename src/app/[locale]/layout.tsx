import type { Metadata, Viewport } from 'next'
import { NextIntlClientProvider } from 'next-intl'
import { getMessages, getTranslations, setRequestLocale } from 'next-intl/server'
import { notFound } from 'next/navigation'
import { Roboto } from 'next/font/google'
import Script from 'next/script'
import type { ReactNode } from 'react'
import { routing, type AppLocale } from '@/i18n/routing'
import { PREFS_SCRIPT } from '@/lib/prefs'
import { SITE_URL } from '@/lib/site'
import { Providers } from '../providers'
import '../globals.css'

/**
 * Subset `vietnamese` là BẮT BUỘC, không phải tối ưu hoá — locale mặc định là
 * `vi`. Thiếu nó thì chữ có dấu rơi sang font fallback trong khi chữ không dấu
 * vẫn là Roboto, tức một câu hiện ra bằng hai font.
 *
 * KHÔNG khai `weight` là CỐ Ý: Roboto có bản variable (`font-data.json` liệt
 * `variable` cạnh 100..900), nên bỏ trống thì next/font sinh ra @font-face với
 * `font-weight: 100 900` — MỘT file mỗi subset, phủ cả dải. Khai
 * `weight: ['400','500',...]` vẫn hợp lệ nhưng ép về file static, tức một file
 * cho mỗi cặp (weight × subset). Đây là lý do bản Be Vietnam Pro trước đây phải
 * liệt 5 weight; đừng thêm lại `weight` khi cần chữ đậm hơn — dải 100–900 đã có
 * sẵn, cứ dùng `font-weight` trong CSS.
 *
 * Không khai `style` nên chỉ tải `normal`; site này không dùng chữ nghiêng.
 */
const roboto = Roboto({
  subsets: ['latin', 'vietnamese'],
  display: 'swap',
  variable: '--font-roboto',
})

/**
 * Khai báo trang này TỰ hỗ trợ cả sáng và tối → render ra
 * `<meta name="color-scheme" content="light dark">`.
 *
 * Không phải trang trí: **Auto Dark Mode của Chrome** (`chrome://flags/
 * #enable-force-dark`, và mặc định bật trên một số bản Android) tự tô tối mọi
 * trang mà nó cho là "không hỗ trợ dark", rồi bỏ qua trang nào có khai báo hỗ
 * trợ. CSS của ta đặt `color-scheme: light` khi ở theme sáng (đúng, để
 * scrollbar/form control sáng theo) — nhưng Chrome đọc đúng nghĩa đó là "trang
 * này chỉ có sáng" và tô tối đè lên, khiến theme sáng của ta hiện ra tối và
 * người dùng tưởng giao diện lỗi. Meta này nói rõ "tôi tự lo cả 2 theme, đừng
 * can thiệp"; giá trị THỰC của từng theme vẫn do `color-scheme` trong
 * globals.css quyết định.
 */
export const viewport: Viewport = {
  colorScheme: 'light dark',
}

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }))
}

function isAppLocale(locale: string): locale is AppLocale {
  return (routing.locales as readonly string[]).includes(locale)
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale } = await params
  if (!isAppLocale(locale)) notFound()

  const t = await getTranslations({ locale, namespace: 'home' })
  const common = await getTranslations({ locale, namespace: 'common' })

  return {
    /**
     * 🔴 `metadataBase` là điều kiện để MỌI URL tuyệt đối của site đúng —
     * canonical, hreflang, `og:url`, `og:image`. Thiếu nó thì Next in ra đường
     * dẫn tương đối, mà canonical/og:image tương đối bị Google và Facebook/Zalo
     * bỏ qua: thẻ có mặt trong HTML nhưng không có tác dụng, tức hỏng **im
     * lặng**. Giá trị lấy từ `src/lib/site.ts` (env → Vercel → localhost).
     */
    metadataBase: new URL(SITE_URL),
    title: {
      default: `${common('brand')} — ${t('subtitle')}`,
      template: `%s — ${common('brand')}`,
    },
    description: t('metaDescription'),
    applicationName: common('brand'),
    /**
     * Từ khoá: Google **không** dùng `<meta keywords>` để xếp hạng từ 2009. Giữ
     * ở đây vì Bing/Cốc Cốc và mấy bộ máy tìm kiếm nội địa vẫn đọc, và chi phí
     * là 1 dòng. ⚠️ Đừng coi đây là phần SEO có tác dụng — thứ thật sự xếp hạng
     * là copy trong `home` của `src/messages/*.json` và JSON-LD ở `page.tsx`.
     */
    keywords: t('metaKeywords').split('|'),
    robots: { index: true, follow: true },
    /**
     * PWA — cho phép cài bản web lên màn hình chính (`src/app/manifest.ts`).
     *
     * 🔴 `appleWebApp` là NỬA THỨ HAI, không phải trang trí: Safari iOS **không
     * đọc manifest** để bật chế độ toàn màn hình, nó chỉ đọc mấy thẻ
     * `apple-mobile-web-app-*` mà khối này sinh ra. Mà iOS chính là nền tảng
     * duy nhất chưa có app thật (chốt 2026-09-01), tức nếu chỉ khai manifest thì
     * người cần nhất lại là người không được gì.
     *
     * `statusBarStyle: 'default'` cố ý: `black-translucent` đẩy nội dung lên
     * dưới thanh trạng thái, cần padding riêng — chưa làm thì đừng bật.
     * Icon: `src/app/apple-icon.png` (Next tự gắn `<link rel="apple-touch-icon">`).
     */
    manifest: '/manifest.webmanifest',
    appleWebApp: {
      capable: true,
      title: common('brand'),
      statusBarStyle: 'default',
    },
    /**
     * Không khai `alternates`/`openGraph` ở đây: cả hai là **của từng trang**, và
     * metadata của Next merge NÔNG nên khai ở layout sẽ áp canonical của trang
     * chủ cho mọi trang con. Từng trang gọi `publicPageMetadata()`
     * (`src/lib/seo.ts`). Ảnh OG thì đến từ `opengraph-image.tsx` cạnh file này.
     */
  }
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: ReactNode
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  if (!isAppLocale(locale)) notFound()

  // Cho phép các trang con render tĩnh (generateStaticParams ở trên) —
  // xem https://next-intl.dev/docs/getting-started/app-router#static-rendering.
  setRequestLocale(locale)

  // Chỉ gửi sang client những namespace mà Client Component thật sự dùng.
  //
  // `NextIntlClientProvider` không nhận `messages` sẽ tự đẩy TOÀN BỘ file
  // message vào payload HTML của mọi trang — đo được 31/45 KB của `/stats` là
  // message, trong đó có cả nguyên văn chính sách quyền riêng tư. Các namespace
  // nội dung dài (`privacy`, `terms`, `deleteAccount`, `home`) và `stats` chỉ
  // dùng ở Server Component nên không cần gửi.
  //
  // ⚠️ Thêm Client Component mới dùng namespace ngoài danh sách này thì phải
  // thêm vào đây, nếu không nó lỗi "message not found" lúc chạy.
  const messages = await getMessages({ locale })
  const clientMessages = {
    common: messages.common,
    errors: messages.errors,
    notFound: messages.notFound,
    // `ErrorView` (Client — error boundary của React chỉ chạy ở client) dùng
    // `useTranslations('errorPage')`. 7 khoá ngắn.
    errorPage: messages.errorPage,
    auth: messages.auth,
    // `AssistantWidget` (S7) — cửa sổ trợ lý, Client Component nổi trên MỌI
    // trang trong `(app)`. 18 khoá ngắn.
    assistant: messages.assistant,
    // `QrScanDialog` (Client — quét mã đăng nhập / mã mời bằng camera) trong header `AppShell`, mọi trang `(app)`.
    // ~28 khoá; có nội suy runtime ({seconds}). Quên là MISSING_MESSAGE lúc CHẠY, build vẫn xanh.
    qrScan: messages.qrScan,
    entries: messages.entries,
    workTypes: messages.workTypes,
    // `AdvanceDeductionManager`/`...Form` là Client Component (state form +
    // `useTransition` gọi Server Action) và dùng
    // `useTranslations('advanceDeductions')`. 22 key — dưới ngưỡng ~40 đã ghi ở
    // `newsletter` bên dưới, nên vào đây thay vì truyền chuỗi qua props.
    advanceDeductions: messages.advanceDeductions,
    // `AllowanceManager` la Client Component (form + useTransition). 16 key.
    allowances: messages.allowances,
    // `TimesheetPanel` (Client) dung nhan ly do nghi tren tung dong ngay.
    dayOffs: messages.dayOffs,
    workplaces: messages.workplaces,
    reconcile: messages.reconcile,
    // `TimesheetPanel` (Client) dung useTranslations('timesheet'). 6 key.
    timesheet: messages.timesheet,
    // `RateMatrix` (Client) dung useTranslations('settings').
    settings: messages.settings,
    // `AccountMenu` + `AccountPanel` (ca 2 Client) dung namespace nay.
    account: messages.account,
    /*
     * `OrgPanel` + `OrgOnboarding` (cả 2 Client — form + `useTransition` gọi Server
     * Action) dùng `useTranslations('org')`. 83 key, namespace lớn nhất gửi sang
     * client, nhưng không có cách nào tránh: toàn bộ màn `/org` là tương tác
     * (đổi vai trò, ngưng/mở, mốc ngày, mã mời, chuyển quyền) nên gần như mọi key
     * đều dùng từ phía client.
     *
     * 🔴 Bỏ sót dòng này chính là lỗi đã xảy ra thật lúc thêm màn `/org`
     * (2026-07-30): `MISSING_MESSAGE: Could not resolve 'org'`. Cảnh báo ngay phía
     * trên đã nói đúng điều đó, và `npm run build` + `check:messages` **đều pass** —
     * nên `check:messages` giờ có kiểm tra 4 tự đối chiếu danh sách này với các
     * Client Component, thay vì trông vào việc người sửa đọc được cảnh báo.
     */
    org: messages.org,
    /*
     * O2 — 3 Client Component dùng chung namespace này: `OrgWorkTypeManager`,
     * `OrgRateMatrix`, `OrgAllowanceManager`. 75 khoá.
     *
     * 🔴 Ba agent làm 3 panel đó **đều** tự báo rằng dòng này là việc phải làm ở đây —
     * họ bị cấm sửa file này, và `check:messages` (kiểm tra 4) báo đúng cả 3. Thiếu nó
     * thì `MISSING_MESSAGE` lúc chạy trong khi `build` vẫn xanh.
     */
    orgCatalog: messages.orgCatalog,
    // `OrgWorkplaceManager` là Client Component (form + `useTransition` gọi Server
    // Action) và dùng `useTranslations('orgWorkplace')`. **24 key** — dưới ngưỡng ~40
    // ghi ở `newsletter` bên dưới, nên vào đây thay vì truyền chuỗi qua props.
    //
    // ⚠️ Cố ý KHÔNG nhét vào `orgCatalog`: namespace đó đang **75 key**, đã vượt ngưỡng
    // của chính nó, và mọi thứ trong `clientMessages` đi vào payload của MỌI trang.
    orgWorkplace: messages.orgWorkplace,
    // O23 — 3 Client Component dùng chung: `OrgClockCard` (nút Vào/Tan ca),
    // `OrgShiftPolicyForm`, và phần ô giờ của `OrgEntryRowForm`/khung giờ của
    // `OrgWorkTypeManager`. ~31 key. Cần ở client vì có nội suy runtime
    // ({start}–{end} của ORG_013, {time} của "đang trong ca") — truyền chuỗi
    // tĩnh qua props không nội suy được.
    orgClock: messages.orgClock,
    // org_qr_clock — `OrgQrDisplay` (màn hiện mã trên tablet) cần nội suy
    // runtime ({seconds} đếm ngược). ~8 key ngắn, chi phí payload không đáng kể.
    orgQr: messages.orgQr,
    // org_shift_schedule — `OrgShiftMatrix` (bảng xếp ca tuần) cần nội suy
    // runtime ({copied}/{skipped} của kết quả chép tuần). ~18 key ngắn.
    orgShifts: messages.orgShifts,
    // org_kiosk — KioskBoard + OrgKioskPanel + MemberActionControls đều client.
    kiosk: messages.kiosk,
    overview: messages.overview,
    slip: messages.slip,
    // `ContactForm` là Client Component và cần `useTranslations('contact')`.
    // ~49 key nên chi phí payload chấp nhận được — khác `home` (dài, cố ý để
    // ngoài và truyền chuỗi qua props, xem `NewsletterForm`).
    contact: messages.contact,
    // `NewsletterTokenResult` là Client Component (cần `useSearchParams` + gọi
    // BFF) và dùng `useTranslations('newsletter')`. ~16 key nên chi phí payload
    // nhỏ hơn `contact`.
    // 📌 Ngưỡng để đổi ý: nếu namespace này phình quá ~40 key thì chuyển sang
    // truyền chuỗi qua props từ 2 `page.tsx`, như `NewsletterForm` đang làm —
    // đừng để nó lớn dần rồi không ai xét lại.
    newsletter: messages.newsletter,
  }

  return (
    // suppressHydrationWarning vì PREFS_SCRIPT có thể set data-theme trước
    // paint đầu tiên (xem src/lib/prefs.ts).
    <html lang={locale} className={roboto.variable} suppressHydrationWarning>
      <head>
        {/* Material Symbols Rounded — icon của loại công (xem
            src/lib/work-type-icons.ts). Phải dùng <link> chứ không
            next/font/google: icon font này KHÔNG có trong danh sách font của
            next/font (đã kiểm `font-data.json`).
            `display=block` cố ý: font này render icon bằng ligature từ TÊN
            icon, nên nếu để `swap` thì trong lúc font đang tải người dùng thấy
            chữ thô "check_circle". `block` giữ chỗ trống rồi mới hiện. */}
        {/*
          Next 16 chỉ phát `<meta name="mobile-web-app-capable">` (tên chuẩn
          mới) cho `metadata.appleWebApp.capable` — đã kiểm bằng curl trên bản
          build thật. Safari trước iOS 15.4 KHÔNG đọc tên đó, nó chỉ hiểu bản có
          tiền tố `apple-`, và thiếu nó thì icon trên màn hình chính mở ra kèm
          thanh địa chỉ Safari thay vì toàn màn hình.

          Đây đúng là nền tảng ta đang phục vụ (chưa có app iOS), nên khai tay
          thêm 1 thẻ rẻ hơn nhiều so với việc mất chế độ app trên máy cũ.
          ⚠️ Đừng xoá vì "Next đã lo rồi" — nó lo cái tên KHÁC.
        */}
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/google-font-display, @next/next/no-page-custom-font --
            google-font-display: rule khuyên `swap`/`optional`, đúng cho font
            CHỮ. Đây là font ICON render bằng ligature, `swap` sẽ hiện chữ thô
            "check_circle" trước khi font tải xong — `block` là lựa chọn đúng
            cho icon font, đánh đổi có ý thức.
            no-page-custom-font: rule nói font phải nằm ở `pages/_document.js`
            — khái niệm của Pages Router. Đây LÀ root layout của App Router,
            áp cho mọi trang; cảnh báo này là false positive. */}
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Rounded:opsz,wght,FILL,GRAD@20..48,400..600,0..1,0&display=block"
        />
        {/* next/script strategy="beforeInteractive" chỉ chạy đúng 1 lần lúc
            tải trang thật — không phải cơ chế chịu được re-render phía
            client. LangToggle vì vậy cố tình dùng window.location.href (hard
            navigation) khi đổi locale thay vì router.replace mềm, nếu không
            script này không chạy lại → mất data-theme + React báo lỗi
            "script tag while rendering" (xem comment trong LangToggle.tsx). */}
        <Script id="prefs-script" strategy="beforeInteractive">
          {PREFS_SCRIPT}
        </Script>
      </head>
      <body>
        <NextIntlClientProvider messages={clientMessages}>
          <Providers>{children}</Providers>
        </NextIntlClientProvider>
      </body>
    </html>
  )
}
