import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { Link } from '@/i18n/navigation'
import { OrgOverview } from '@/components/OrgOverview'
import { OverviewPanel, type OverviewAlert } from '@/components/OverviewPanel'
import { apiFetch } from '@/lib/api'
import { resolveAppMode } from '@/lib/mode-server'
import { orgV2Enabled, type OrgMember, type OrgMembership } from '@/lib/org'
import { requireSession } from '@/lib/require-session'
import type {
  AdvanceDeduction,
  Allowance,
  AuthUser,
  DayOff,
  Entry,
  UserSetting,
  WorkType,
  WorkplaceRate,
} from '@/lib/models'
import {
  computePeriodStats,
  isWithinSpan,
  parseAnchor,
  readMonthlyGoal,
  readPayPeriodEndDay,
  resolveMonthSpan,
  spanDays,
  todayLocalIso,
} from '@/lib/stats'
import s from './overview.module.css'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'overview' })
  return { title: t('metaTitle') }
}

/**
 * **Tổng quan** — trang đích sau đăng nhập, trả lời *"giờ tôi cần làm gì"*.
 *
 * Không có `export const dynamic = 'error'`: trang đọc cookie session.
 *
 * 🔴 **Ba luật số học phải giữ, nếu không Tổng quan sẽ lệch với Đối soát** — dự án
 * này đã có 3 lỗi lệch số thật (bỏ phụ cấp, bỏ `workplace_id`, và `workplace_id`
 * không được khai ở model backend):
 *
 * 1. Gọi **đúng** `computePeriodStats` với **đủ 7 tham số**. Bốn tham số cuối đều
 *    default `[]`, nên bỏ sót là **sai im lặng, không lỗi biên dịch**. Cần số mới
 *    thì **thêm field vào `PeriodStats`**, tuyệt đối không tự tính riêng ở đây.
 * 2. Kỳ phải qua `readPayPeriodEndDay` + `resolveMonthSpan`. Dùng "tháng dương
 *    lịch" trong khi Đối soát dùng ngày chốt công 25 là ra hai con số khác nhau
 *    cho cùng chữ "tháng này".
 * 3. Mục tiêu công **phẳng**, không chia tỷ lệ ngày — xem `readMonthlyGoal`.
 */
export default async function OverviewPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  setRequestLocale(locale)

  /*
   * ── Rẽ theo chế độ TRƯỚC khi gọi API (yêu cầu chủ dự án 2026-07-30) ──
   *
   * Phải rẽ ở đây, không phải sau: nhánh cá nhân dưới đây gọi **8** endpoint song
   * song, mà chế độ Tổ chức không dùng cái nào trong 8 cái đó. Gọi rồi mới bỏ là
   * bắt người dùng chờ 8 lượt gọi để xem một bảng không liên quan.
   *
   * `resolveAppMode()` dùng `cache()` nên đây và `(app)/layout.tsx` chắc chắn thấy
   * CÙNG một câu trả lời — không có chuyện khung app hiện "Tổ chức" mà nội dung là
   * bảng cá nhân.
   */
  if ((await resolveAppMode()) === 'org') {
    return <OrgOverviewSection locale={locale} />
  }

  const t = await getTranslations({ locale, namespace: 'overview' })

  /*
   * `requireSession` bọc cả nhóm: khi session hết hạn giữa lúc đang dùng, page và
   * layout render SONG SONG nên redirect của layout không kịp — không có nó thì
   * người dùng thấy `Runtime ApiError: Authentication token missing` thay vì được
   * đưa về trang đăng nhập.
   */
  const [
    entries,
    workTypes,
    settings,
    advanceDeductions,
    allowances,
    dayOffs,
    workplaceRates,
    user,
  ] = await requireSession(locale, () =>
    Promise.all([
      apiFetch<Entry[]>('/entries'),
      apiFetch<WorkType[]>('/work-types'),
      apiFetch<UserSetting[]>('/user-settings'),
      apiFetch<AdvanceDeduction[]>('/advance-deductions'),
      apiFetch<Allowance[]>('/allowances'),
      apiFetch<DayOff[]>('/day-offs'),
      apiFetch<WorkplaceRate[]>('/workplace-rates'),
      apiFetch<AuthUser>('/auth/me'),
    ]),
  )

  const payPeriodEndDay = readPayPeriodEndDay(settings)
  // `parseAnchor(undefined)` → hôm nay. Cố ý không nhận `?anchor=`: màn này neo
  // vào hôm nay, không có bộ chuyển kỳ.
  const span = resolveMonthSpan(parseAnchor(undefined), payPeriodEndDay)

  const stats = computePeriodStats(
    entries,
    workTypes,
    span,
    advanceDeductions,
    allowances,
    dayOffs,
    workplaceRates,
  )

  const todayIso = todayLocalIso()
  const todayEntries = entries.filter((e) => e.date === todayIso)
  const todayDayOff = dayOffs.find((d) => d.date === todayIso) ?? null

  // Nhịp kỳ. `daysElapsed` kẹp trong kỳ: nếu hôm nay đã qua kỳ (người dùng mở app
  // sau ngày chốt công) thì "đã qua" là toàn kỳ, không phải một số lớn hơn tổng.
  const daysTotal = spanDays(span)
  const daysElapsed =
    todayIso > span.end ? daysTotal : Math.max(0, spanDays({ start: span.start, end: todayIso }))

  /*
   * Ngày trống = ngày ĐÃ QUA trong kỳ mà không có bản ghi công và cũng không được
   * đánh dấu nghỉ. Chỉ đếm tới hôm nay — đếm cả ngày tương lai thì mọi người đều
   * "trống 20 ngày" ngay đầu kỳ, và cảnh báo mất hết ý nghĩa.
   */
  const datesWithEntry = new Set(
    entries.filter((e) => isWithinSpan(e.date, span)).map((e) => e.date),
  )
  const datesWithDayOff = new Set(
    dayOffs.filter((d) => isWithinSpan(d.date, span)).map((d) => d.date),
  )
  let emptyDayCount = 0
  const [startYear, startMonth, startDay] = span.start.split('-').map(Number)
  const cursor = new Date(startYear, startMonth - 1, startDay)
  for (;;) {
    const iso = `${cursor.getFullYear()}-${`${cursor.getMonth() + 1}`.padStart(2, '0')}-${`${cursor.getDate()}`.padStart(2, '0')}`
    if (iso > span.end || iso > todayIso) break
    if (!datesWithEntry.has(iso) && !datesWithDayOff.has(iso)) emptyDayCount += 1
    cursor.setDate(cursor.getDate() + 1)
  }

  const alerts: OverviewAlert[] = []
  if (workTypes.length === 0) {
    // Chặn cứng: không có loại công thì không chấm được gì (backend validate
    // `work_type_id`). Đặt đầu danh sách vì nó vô hiệu hoá mọi thứ khác.
    alerts.push({ key: 'noWorkTypes', href: '/settings' })
  }
  if (emptyDayCount > 0) {
    alerts.push({ key: 'emptyDays', href: '/entries', values: { count: emptyDayCount } })
  }
  if (stats.netIncome < 0) {
    alerts.push({ key: 'negativeNet', href: '/reconcile' })
  }
  if (!user.email_verified) {
    /*
     * ⚠️ Không đáng tin tuyệt đối theo chiều ngược lại: `user.model.ts` đặt
     * `defaultValue: true` cho `email_verified`, trong khi `auth.service.ts` ghi
     * `false` lúc đăng ký thường. Tài khoản Google/Zalo không được set nên rơi vào
     * default `true`. Nghĩa là **vắng cảnh báo này ≠ đã xác minh**.
     * Không đặt CTA gửi lại OTP ở đây: `/auth/*` dùng hạn mức 30 req/15 phút tính
     * theo IP, mà `api.ts` chưa forward `x-forwarded-for` → cả web đang dùng chung
     * một hạn mức theo IP của server Next. Thêm nút dễ bấm ở trang đích là mời gọi
     * 429 cho mọi người.
     */
    alerts.push({ key: 'emailUnverified', href: '/account' })
  }
  if (!settings.some((setting) => setting.key === 'monthly_goal')) {
    // Mềm, không phải lỗi: web đang dùng mặc định vì app chưa từng "Sao lưu lên
    // máy chủ". Nói ra để con số mục tiêu không có vẻ tự bịa.
    alerts.push({ key: 'goalDefault' })
  }

  return (
    <>
      <h1>{t('title')}</h1>
      <OverviewPanel
        locale={locale}
        todayIso={todayIso}
        todayEntries={todayEntries}
        todayDayOff={todayDayOff}
        defaultWorkType={workTypes[0] ?? null}
        goal={readMonthlyGoal(settings)}
        workUnits={stats.totalWorkUnits}
        netIncome={stats.netIncome}
        daysElapsed={daysElapsed}
        daysTotal={daysTotal}
        emptyDayCount={emptyDayCount}
        alerts={alerts}
      />
    </>
  )
}

/**
 * Nhánh **chế độ Tổ chức** của `/overview`.
 *
 * Là hàm riêng trong cùng file, không phải file mới: nó chỉ lấy dữ liệu rồi giao
 * cho `OrgOverview` render — tách ra một file nữa là thêm một chỗ phải mở khi đọc
 * một nhánh của cùng một trang.
 */
async function OrgOverviewSection({ locale }: { locale: string }) {
  /*
   * Tên `tOrg`, KHÔNG phải `t` — dù `t` ngắn hơn và đây là scope riêng.
   *
   * `scripts/check-messages.mjs` (kiểm tra 5) dò biến ↔ namespace bằng regex, không
   * có phạm vi. Hai lần khai `const t` với hai namespace khác nhau trong cùng một
   * file làm nó **bỏ qua trọn file** để không báo sai — tức là mọi khoá của trang này
   * mất luôn lớp kiểm tra, đúng lớp vừa bắt được 2 lỗi runtime hôm nay.
   */
  const tOrg = await getTranslations({ locale, namespace: 'org' })

  const membership = await requireSession(locale, () =>
    apiFetch<OrgMembership | null>('/organizations/me'),
  )

  /*
   * Bật chế độ Tổ chức mà chưa thuộc tổ chức nào là trạng thái **hợp lệ**, không
   * phải lỗi: công tắc trong menu Tài khoản là đường vào duy nhất để tạo/tham gia.
   *
   * Không tự chuyển hướng sang `/org`: người dùng bấm "Tổ chức" rồi bị đẩy sang một
   * URL khác sẽ không hiểu chuyện gì vừa xảy ra. Một khối giải thích kèm một nút thì
   * họ tự quyết.
   */
  if (!membership) {
    return (
      <div className={s.emptyOrg}>
        <h1>{tOrg('onboardTitle')}</h1>
        <p>{tOrg('dashboardNoOrg')}</p>
        <Link className={s.emptyOrgCta} href="/org">
          {tOrg('dashboardNoOrgCta')}
        </Link>
      </div>
    )
  }

  /*
   * Danh sách nhân sự: MỌI vai trò đọc được (backend chỉ lọc `code` của lời mời),
   * nên không gọi có điều kiện theo vai trò — làm vậy là dựng tầng phân quyền thứ
   * hai ở web và nó sẽ lệch với tầng thật.
   */
  const members = await requireSession(locale, () =>
    apiFetch<OrgMember[]>('/organizations/members'),
  )

  return (
    <OrgOverview
      locale={locale}
      organization={membership.organization}
      role={membership.role}
      members={members}
      todayIso={todayLocalIso()}
      v2={orgV2Enabled()}
    />
  )
}
