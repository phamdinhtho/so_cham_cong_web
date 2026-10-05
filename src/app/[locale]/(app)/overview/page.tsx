import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { Link } from '@/i18n/navigation'
import { OrgOverview } from '@/components/OrgOverview'
import { OverviewPanel, type OverviewAlert } from '@/components/OverviewPanel'
import { ADVANCE_DEDUCTIONS_PATH, apiFetch } from '@/lib/api'
import { resolveAppMode } from '@/lib/mode-server'
import { orgPayPeriodEndDay, type OrgMember, type OrgMembership } from '@/lib/org'
import { isStaleOrgSelection } from '@/lib/org-select'
import { resolveMemberships, resolveSelectedOrgId } from '@/lib/org-select-server'
import { expandLeaveDays, shiftReconcile, type Shift, type ShiftAssignment } from '@/lib/org-shifts'
import type { LeaveRequest } from '@/lib/org-leave'
import { canReadOrgRates, type OrgWorkplaceRate } from '@/lib/org-rates'
import {
  filterEntriesByWorkplace,
  workplaceFilterOptions,
  hasBranches,
  branchLabelKey,
  type OrgWorkplace,
} from '@/lib/org-workplaces'
import { emptyTeamDays, type PeriodLock } from '@/lib/org-period-lock'
import type { OrgWorkType } from '@/lib/org-catalog'
import type { OrgAbsence } from '@/lib/org-absences'
import type { OrgEntry } from '@/lib/org-timesheet'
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
  shiftMonthSpan,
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
export default async function OverviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  /* `anchor` chỉ dùng ở nhánh Tổ chức (O13 REQ-4). Nhánh Cá nhân cố ý vẫn neo hôm nay. */
  searchParams: Promise<{ anchor?: string; workplace?: string }>
}) {
  const { locale } = await params
  const { anchor: rawAnchor, workplace: rawWorkplace } = await searchParams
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
    return (
      <OrgOverviewSection locale={locale} rawAnchor={rawAnchor} rawWorkplace={rawWorkplace} />
    )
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
      apiFetch<AdvanceDeduction[]>(ADVANCE_DEDUCTIONS_PATH),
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
  if (stats.unconvertibleCount > 0) {
    /*
     * 🔴 F-012 — trước 2026-09-04 những bản ghi này bị bỏ qua **im lặng**: giờ
     * có đếm, tiền thì không. Người dùng nhìn "8 giờ" cạnh "0 đ" trên đúng
     * trang họ mang đi đối soát và không có gì giải thích.
     *
     * Dùng lại đúng khuôn `alerts` sẵn có, cùng cách nói với đường Doanh nghiệp
     * (`org.timesheetIncomplete`) — không dựng một kiểu cảnh báo thứ hai.
     */
    alerts.push({
      key: 'unconvertible',
      href: '/entries',
      values: { count: stats.unconvertibleCount },
    })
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
async function OrgOverviewSection({
  locale,
  rawAnchor,
  rawWorkplace,
}: {
  locale: string
  rawAnchor?: string
  /**
   * Bộ lọc công trình (O12 REQ-3) — đi qua **URL** như `?anchor=`, không phải state.
   *
   * Ba trạng thái: **vắng** = tất cả · `'none'` = chưa gán công trình · id = công trình
   * đó. Dùng URL vì `OrgOverview` là **Server Component**, và vì một bộ lọc nên chia sẻ
   * được bằng link — cùng lý do `?anchor=` tồn tại.
   */
  rawWorkplace?: string
}) {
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
    /*
     * 🔴 `membership === null` có HAI nghĩa từ rbac_tenant (2026-08-31), không
     * còn một: hoặc "chưa thuộc tổ chức nào" thật, hoặc **cookie `scc_org_id`
     * trỏ công ty không còn là của mình** — `GET /organizations/me` trả
     * `200 data: null` cho cả hai (ngoại lệ có chủ đích của backend,
     * design.api.md § cảnh báo).
     *
     * Không phân biệt là mời một người **đang có công ty** đi tạo công ty mới.
     * Danh sách membership (không org-scoped nên luôn đúng) tách được hai ca;
     * `cache()` dùng chung lượt HTTP với layout.
     */
    if (isStaleOrgSelection(await resolveSelectedOrgId(), await resolveMemberships())) {
      /*
       * ⛔ KHÔNG `return null`: dải cảnh báo ở layout chỉ cao một dòng, phần
       * còn lại của trang trống trơn đọc như trang hỏng (bắt được khi kiểm
       * bằng trình duyệt 31/08). Dải là lời **cảnh báo**, khối này là **việc
       * cần làm** — cùng khuôn OrgDeletionBanner (ngày tháng) + OrgPanel
       * (hành động).
       */
      return (
        <div className={s.emptyOrg}>
          <h1>{tOrg('staleSelectionTitle')}</h1>
          <p>{tOrg('staleSelectionBody')}</p>
        </div>
      )
    }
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

  /*
   * ✅ **O13 ĐÃ TỚI (2026-08-01)** — kỳ giờ theo **ngày chốt của TỔ CHỨC**.
   *
   * Bản trước ghi *"kỳ = THÁNG DƯƠNG LỊCH"* và giải thích rằng **không** được dùng
   * `pay_period_end_day` của P10 vì đó là cài đặt **của từng người dùng** — hai Quản lý
   * cùng một tổ chức đặt ngày chốt khác nhau sẽ thấy hai bảng công khác nhau cho cùng
   * một tổ chức. Lý lẽ đó **vẫn đúng nguyên vẹn**; thứ đã đổi là giờ có một ngày chốt
   * **cấp tổ chức** để dùng thay, nên không còn phải chọn giữa "sai đều" và "sai khác
   * nhau". Bản cũ tự ghi: *"khi O13 tới, chỗ phải đổi là đúng biến `span` này"* — đây
   * chính là chỗ đó.
   *
   * 📌 Vẫn dùng `resolveMonthSpan`, **không** viết helper tính cuối tháng mới: với
   * `0` (theo tháng dương lịch) `hasCustomPayPeriod` trả `false` và hàm ra đúng tháng
   * dương lịch. Một hàm, hai chế độ.
   *
   * 🔴 **Đảo quyết định "không nhận `?anchor=`".** Comment cũ nói *"màn này neo hôm
   * nay, không có bộ chuyển kỳ"* — đúng khi `/overview` chỉ là bảng điều khiển của hôm
   * nay, **hết đúng** từ khi bảng công người × ngày nằm ở đây và đây là màn **duy nhất**
   * xem được cả đội trong một kỳ. Không lùi kỳ được nghĩa là bảng công của kỳ vừa đóng
   * không ai mở lại được, đúng lúc người ta cần nó.
   *
   * ⚠️ Trên Vercel `new Date()` phía server là **UTC**, nên từ 00:00–07:00 giờ Việt
   * Nam nó trả ngày hôm trước. Hệ quả có giới hạn: sáng sớm ngày đầu kỳ có thể còn thấy
   * kỳ trước. Sửa đúng cần múi giờ của tổ chức (chưa có trường đó) — lệch **đã biết**,
   * cùng loại với `todayIso` mà `/org` đang dùng.
   */
  const payPeriodEndDay = orgPayPeriodEndDay(membership)
  const span = resolveMonthSpan(parseAnchor(rawAnchor), payPeriodEndDay)
  const prevSpan = shiftMonthSpan(span, payPeriodEndDay, -1)
  const nextSpan = shiftMonthSpan(span, payPeriodEndDay, 1)

  /*
   * BA lời gọi trong MỘT `Promise.all`, đúng khuôn `OrgSettingsSection`.
   *
   * 🔴 Lời gọi thứ ba (`/workplace-rates?scope=org`) là **đơn giá riêng theo người** —
   * tầng 3 của `resolve_rate`. Thiếu nó thì thu nhập tính bằng đơn giá **chung**, tức
   * **con số sai** với tổ chức đã khai đơn giá riêng, và mâu thuẫn thấy được bằng mắt
   * với ma trận đơn giá ở `/settings`. Bản đầu của `design.web.md` bỏ sót nó.
   *
   * `apiFetch` trực tiếp — **không qua BFF**: BFF chỉ dành cho auth + endpoint tổng
   * hợp, còn Server Component đọc thì gọi thẳng (`docs/api-integration.md`).
   */
  const [entries, orgWorkTypes, memberRates, absences, workplaces, shiftAssignments, periodLock, mySettlement] = await requireSession(locale, () =>
    Promise.all([
      apiFetch<OrgEntry[]>(`/entries?scope=org&from=${span.start}&to=${span.end}`),
      apiFetch<OrgWorkType[]>('/work-types?scope=org'),
      /*
       * Manager KHÔNG đọc được `/workplace-rates?scope=org` (403 — đây là dữ liệu
       * tiền). Trả mảng rỗng thay vì để 403 làm vỡ cả trang: cột tiền của Manager
       * dù sao cũng bị ẩn, nên thiếu đơn giá riêng không ảnh hưởng gì họ thấy.
       * Cùng khuôn `OrgSettingsSection` đã dùng với `canReadOrgRates`.
       */
      canReadOrgRates(membership.role)
        ? apiFetch<OrgWorkplaceRate[]>('/workplace-rates?scope=org')
        : Promise.resolve([] as OrgWorkplaceRate[]),
      /*
       * O17 — ngay vang bi tru luong. KHONG gate theo vai: day la du lieu cham cong,
       * va Quan ly can thay de doc dung hang cua nhom luong thang.
       */
      apiFetch<OrgAbsence[]>(`/member-absences?from=${span.start}&to=${span.end}`),
      /*
       * O12 — công trình cấp tổ chức, để dựng bộ lọc.
       *
       * ⚠️ Trước 2026-08-03 lời gọi này nằm sau cờ `orgV2Enabled()`: backend chưa deploy
       * trả **200 OK kèm công trình CÁ NHÂN** của người xem. Cờ đã bị xoá (quyết định chủ
       * dự án) ⇒ backend đang chạy **bắt buộc** phải có A5. Không gate theo vai — mọi vai
       * đọc được (REQ-1.2).
       */
      apiFetch<OrgWorkplace[]>('/workplaces?scope=org'),
      /*
       * O7 — ca xếp của kỳ, cho dải đối chiếu kế hoạch vs thực tế. `.catch(() => [])`
       * cùng lý do với `periodLock` ngay dưới: backend chưa deploy endpoint này thì
       * dải chỉ vắng mặt, không được kéo sập cả trang tổng quan.
       */
      apiFetch<ShiftAssignment[]>(
        `/shift-assignments?scope=org&from=${span.start}&to=${span.end}`,
      ).catch(() => [] as ShiftAssignment[]),
      /*
       * ════════════════════════════════════════════════════════════════════════
       * O5b — trạng thái **khoá sổ** của kỳ đang xem. Lời gọi thứ **SÁU**.
       * ════════════════════════════════════════════════════════════════════════
       *
       * 🔴 `.catch(() => null)` **có chủ đích và có giới hạn**: nó chỉ áp cho đường
       * **ĐỌC**. Hai tình huống phải cho ra **cùng** kết quả `null`:
       *
       *   1. **404** — backend chưa deploy endpoint này (cờ bật mà server cũ)
       *   2. **kỳ này chưa khoá** — server trả `data: null`, hoàn toàn bình thường
       *
       * Để 404 nổi lên sẽ làm **vỡ cả trang `/overview`** vì một tính năng người dùng
       * còn chưa bật. Chế độ hỏng đó đã gặp thật 2026-08-02 với `/workplaces` và tốn
       * phần lớn một buổi.
       *
       * ⚠️ Đường **GHI** (`period-lock-actions.ts`) **không** nuốt lỗi — người bấm
       * "Chốt sổ" phải biết nó thất bại.
       *
       * ⚪ **Không gate theo vai**: REQ-6 nói badge "đã chốt sổ" phải thấy được cho
       * **mọi vai**, kể cả Nhân sự — họ cần biết con số trên phiếu công là số cuối cùng.
       */
      apiFetch<PeriodLock | null>(`/period-locks/current?anchor=${span.start}`).catch(() => null),
      /*
       * O9 phần sau (REQ-2.2) — trạng thái "đã trả" của CHÍNH người xem.
       * `.catch(() => null)` cùng lý do với `periodLock` ngay trên: backend chưa
       * deploy endpoint mới thì dòng này chỉ vắng mặt, không kéo sập /overview.
       */
      apiFetch<{ paid: boolean; paid_at: string | null }>(
        `/payroll-settlements/mine?date=${span.start}`,
      ).catch(() => null),
    ]),
  )

  /*
   * Lọc **sau khi** fetch, không thêm tham số vào `/entries`: backend chưa có bộ lọc
   * theo công trình, và bảng công của một kỳ vốn đã nằm hết trong bộ nhớ để tính tổng.
   *
   * `undefined` = tất cả · `null` = chưa gán · id = công trình đó. Ba trạng thái, xem
   * `filterEntriesByWorkplace`.
   */
  const selectedWorkplace =
    rawWorkplace === undefined ? undefined : rawWorkplace === 'none' ? null : rawWorkplace
  /*
   * 🔴 `org_branches` REQ-2 — điều kiện là `hasBranches()`, KHÔNG phải `length > 0`.
   *
   * Bản cũ hiện dải lọc ngay từ **một** chi nhánh, tức một tổ chức một điểm vẫn thấy
   * chữ "chi nhánh" và một bộ lọc chỉ có một lựa chọn. REQ-2 nói *"dưới 2 chi nhánh thì
   * ẩn hoàn toàn"*, và `hasBranches` còn đếm **chưa lưu trữ** — hai chi nhánh mà một cái
   * đã đóng cửa thì họ đang vận hành một điểm.
   */
  const filterOptions = hasBranches(workplaces) ? workplaceFilterOptions(workplaces, entries) : []
  const visibleEntries = filterEntriesByWorkplace(entries, selectedWorkplace)

  /*
   * O7 REQ-4 — đối chiếu theo ngày-người. Trên `entries` ĐẦY ĐỦ, không phải
   * `visibleEntries`: kế hoạch không biết gì về bộ lọc công trình, đối chiếu
   * qua dữ liệu đã lọc sẽ đếm "vắng" oan người làm ở công trình khác.
   * `rejected` bị loại — công bị từ chối không phải là có đến làm.
   * `null` khi kỳ không xếp ca nào: đội chưa dùng tính năng thì 0/0/0/0 là nhiễu.
   */
  // 0.6 / REQ-1 — đơn nghỉ đã duyệt trong kỳ: người đang nghỉ phép hợp lệ không là "vắng".
  // Chỉ hỏi khi có ca xếp; lỗi ⇒ [] (đối soát vẫn chạy như trước, chỉ thiếu nhóm 5).
  /*
   * O7 vòng 3 REQ-14 — buổi ca không gán ai: người chấm vào đó là đúng kế hoạch.
   * `.catch` ⇒ [] cùng lý do dòng ca xếp: backend chưa có `/shifts` thì đối chiếu chạy như cũ.
   */
  const periodShifts = await apiFetch<Shift[]>(`/shifts?scope=org&from=${span.start}&to=${span.end}`).catch(
    () => [] as Shift[],
  )
  const hasPlan = shiftAssignments.length > 0 || periodShifts.length > 0
  const approvedLeaves = hasPlan
    ? await apiFetch<LeaveRequest[]>(
        `/leave-requests?scope=org&status=approved&from=${span.start}&to=${span.end}`,
      ).catch(() => [] as LeaveRequest[])
    : []
  const shiftStats = hasPlan
    ? shiftReconcile(
        shiftAssignments.map((a) => ({ memberId: a.member_id, date: a.date })),
        entries
          .filter((e) => e.status !== 'rejected' && e.member_id != null)
          .map((e) => ({
            memberId: e.member_id as string,
            date: e.date,
            workTypeId: e.work_type_id,
            workplaceId: e.workplace_id,
            shiftId: e.shift_id ?? null,
          })),
        expandLeaveDays(approvedLeaves, span),
        periodShifts
          .filter((sh) => sh.assigned_count === 0)
          .map((sh) => ({ id: sh.id, date: sh.date, workTypeId: sh.work_type_id, workplaceId: sh.workplace_id })),
      )
    : null

  return (
    <OrgOverview
      locale={locale}
      organization={membership.organization}
      role={membership.role}
      members={members}
      span={span}
      payPeriodEndDay={payPeriodEndDay}
      prevHref={`/overview?anchor=${prevSpan.start}`}
      nextHref={`/overview?anchor=${nextSpan.start}`}
      entries={visibleEntries}
      workplaceOptions={filterOptions}
      // REQ-1 (K7) — chữ trên màn hình theo loại hình kinh doanh (O32).
      branchLabelKey={branchLabelKey(membership.organization.business_type)}
      selectedWorkplace={selectedWorkplace}
      anchorForLinks={span.start}
      shiftStats={shiftStats}
      leaveDays={expandLeaveDays(approvedLeaves, span)}
      /* O25 REQ-3 — trên entries ĐẦY ĐỦ (chưa lọc công trình), cùng lý do shiftStats. */
      emptyDays={emptyTeamDays(entries, span, todayLocalIso())}
      orgWorkTypes={orgWorkTypes}
      memberRates={memberRates}
      absences={absences}
      todayIso={todayLocalIso()}
      periodLock={periodLock}
      /* O9 phần sau — dòng "đã trả/chưa trả" của chính người xem (REQ-2.2). */
      mySettlement={mySettlement}
      /* O22 — hàng của chính người xem, cho danh sách công của Nhân sự lương giờ. */
      selfMember={members.find((m) => m.id === membership.member_id)}
    />
  )
}
