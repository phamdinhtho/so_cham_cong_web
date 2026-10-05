import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { Link } from '@/i18n/navigation'
import { OrgPeriodNav } from '@/components/OrgPeriodNav'
import { WorkSlip, type WorkSlipRow } from '@/components/WorkSlip'
import { ADVANCE_DEDUCTIONS_PATH, apiFetch } from '@/lib/api'
import { resolveAppMode } from '@/lib/mode-server'
import {
  canSeeMoney,
  orgOvertimeConfig,
  orgPayPeriodEndDay,
  orgStandardWorkDays,
  type OrgMember,
  type OrgMembership,
} from '@/lib/org'
import { canReadOrgRates, type OrgWorkplaceRate } from '@/lib/org-rates'
import { deductedDayCount, groupAbsencesByMember, type OrgAbsence } from '@/lib/org-absences'
import type { OrgAllowance } from '@/lib/org-allowances'
import type { OrgWorkType } from '@/lib/org-catalog'
import { buildEntryRows, hourlyMemberHours, type OrgEntry, memberPremiumHours } from '@/lib/org-timesheet'
import type { OrgAdvance } from '../reconcile/org-advance-types'
import { requireSession } from '@/lib/require-session'
import s from './slip.module.css'
import type {
  AdvanceDeduction,
  Allowance,
  AuthUser,
  DayOff,
  Entry,
  UserSetting,
  WorkType,
  Workplace,
  WorkplaceRate,
} from '@/lib/models'
import {
  allowanceDailyRate,
  allowancesForMember,
  buildRateLookup,
  computePeriodStats,
  hasCustomPayPeriod,
  hourlyIncome,
  isWithinSpan,
  membershipWindow,
  monthlySalaryIncome,
  monthSpanLabelParts,
  netIncomeFrom,
  parseAnchor,
  readPayPeriodEndDay,
  resolveMonthSpan,
  resolveUnitRate,
  shiftMonthSpan,
  spanDays,
  monthlyPremium,
} from '@/lib/stats'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'slip' })
  return { title: t('metaTitle') }
}

/**
 * **Phiếu công** (P11) — bảng công của kỳ, tối ưu để **in / lưu PDF** rồi gửi cho
 * chủ qua Zalo/Messenger.
 *
 * ## Vì sao là `@media print`, không phải sinh PDF
 *
 * Bản app dựng phiếu bằng cách **capture widget Flutter thành PNG rồi nhúng vào
 * PDF** — và đánh đổi đã ghi rõ trong spec: **chữ trong PDF không chọn/copy
 * được**, cộng bẫy font tiếng Việt của thư viện `pdf`.
 *
 * Web có sẵn HTML + CSS, nên chỉ cần một stylesheet in:
 *   - **Chữ chọn/copy được** trong PDF → tốt hơn bản app, không phải bằng.
 *   - **Không thêm dependency nào** (không `puppeteer`, không canvas, không pdf lib).
 *   - Không có bẫy font: font đã là font của trang.
 *
 * Đánh đổi thành thật: người dùng phải đi qua hộp thoại In của browser thay vì
 * một chạm "chia sẻ", và lề/khổ giấy do browser quyết. Với ca dùng thật (gửi bảng
 * công cho chủ) thì đó là đổi rẻ.
 *
 * `?hideMoney=1` — P11 nói rõ: nhiều người chỉ muốn gửi để đối chiếu **số ngày**,
 * không muốn lộ đơn giá/thu nhập.
 *
 * Không có `export const dynamic = 'error'`: trang đọc cookie session.
 */
export default async function SlipPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ anchor?: string; hideMoney?: string; member?: string }>
}) {
  const { locale } = await params
  setRequestLocale(locale)
  const { anchor: rawAnchor, hideMoney, member } = await searchParams

  /*
   * ── Rẽ theo chế độ TRƯỚC khi gọi API, cùng khuôn `/overview` và `/settings` ──
   *
   * Nhánh cá nhân dưới đây gọi **9** endpoint song song mà chế độ Tổ chức không dùng
   * cái nào. Rẽ sau khi gọi là bắt người dùng chờ 9 lượt gọi để xem một tờ phiếu
   * không liên quan.
   *
   * Vì sao **cùng một route** `/slip` chứ không phải `/org-slip`: với người dùng chỉ
   * có **một** thứ gọi là "phiếu công", và họ không biết mình đang ở "nhánh" nào.
   * `/overview` + `/settings` đã rẽ theo chế độ ngay trong route — thêm route thứ hai
   * cho cùng một khái niệm là chỗ để hai bản trôi khỏi nhau.
   */
  if ((await resolveAppMode()) === 'org') {
    return (
      <OrgSlipSection
        locale={locale}
        memberId={member}
        hideMoney={hideMoney === '1'}
        rawAnchor={rawAnchor}
      />
    )
  }

  const t = await getTranslations({ locale, namespace: 'slip' })

  const [
    entries,
    workTypes,
    settings,
    advanceDeductions,
    allowances,
    dayOffs,
    workplaceRates,
    workplaces,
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
      apiFetch<Workplace[]>('/workplaces'),
      apiFetch<AuthUser>('/auth/me'),
    ]),
  )

  const payPeriodEndDay = readPayPeriodEndDay(settings)
  const span = resolveMonthSpan(parseAnchor(rawAnchor), payPeriodEndDay)

  // 🔴 Cùng `computePeriodStats`, đủ 7 tham số — phiếu công là thứ người dùng mang
  // đi đối soát với chủ, nên nó tuyệt đối không được lệch với Đối soát.
  const stats = computePeriodStats(
    entries,
    workTypes,
    span,
    advanceDeductions,
    allowances,
    dayOffs,
    workplaceRates,
  )

  const workTypeById = new Map(workTypes.map((w) => [w.id, w]))
  const workplaceById = new Map(workplaces.map((w) => [w.id, w]))
  const ratesByPair = buildRateLookup(workplaceRates)

  const rows = entries
    .filter((e) => isWithinSpan(e.date, span))
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((entry) => {
      const workType = workTypeById.get(entry.work_type_id)
      return {
        id: entry.id,
        date: entry.date,
        workTypeName: workType?.name ?? t('unknownWorkType'),
        hours: entry.hours,
        // Số công của TỪNG dòng, cùng công thức `computePeriodStats` dùng —
        // `coefficient × (hours / standard_hours)`. `standard_hours <= 0` thì bỏ
        // qua thay vì chia cho 0 (khớp cách `computePeriodStats` xử lý).
        workUnits:
          workType && workType.standard_hours > 0
            ? workType.coefficient * (entry.hours / workType.standard_hours)
            : 0,
        income:
          workType && workType.standard_hours > 0
            ? workType.coefficient *
              (entry.hours / workType.standard_hours) *
              resolveUnitRate(workType, entry.workplace_id, ratesByPair)
            : 0,
        workplaceName: entry.workplace_id
          ? (workplaceById.get(entry.workplace_id)?.name ?? null)
          : null,
        note: entry.note,
      }
    })

  const label = monthSpanLabelParts(span)
  const periodLabel = hasCustomPayPeriod(payPeriodEndDay)
    ? t('periodCustom', {
        month: label.month,
        year: label.year,
        start: label.startShort,
        end: label.endShort,
      })
    : t('periodDefault', { month: label.month, year: label.year })

  return (
    <WorkSlip
      locale={locale}
      personName={user.full_name ?? user.user_name}
      periodLabel={periodLabel}
      spanStart={span.start}
      rows={rows}
      stats={stats}
      hideMoney={hideMoney === '1'}
      showWorkplaceColumn={workplaces.length > 0}
    />
  )
}

/**
 * Nhánh **chế độ Tổ chức** của `/slip` — **O19: phiếu công cho nhân sự không có tài
 * khoản**.
 *
 * ## Vấn đề O19 giải
 *
 * Với nhân sự **có** app, "bằng chứng công" chính là cái app: họ tự mở ra xem. Với
 * nhân sự **không** có tài khoản (`is_managed`) — thợ theo ngày, người lớn tuổi, người
 * không dùng smartphone — chủ chấm hộ, và **họ không có đường nào nhìn thấy dữ liệu
 * của mình**. Đó là quan hệ một chiều: chủ giữ toàn bộ con số, thợ chỉ có niềm tin.
 * Tờ giấy hai bên ký phá thế một chiều đó mà không cần thợ phải có smartphone.
 *
 * Nên **không** chặn phiếu này theo `is_managed`: nhân sự có tài khoản vẫn có thể muốn
 * một bản giấy, và luật *"chỉ người không tài khoản mới in được"* là luật không ai
 * đoán ra được.
 *
 * ## Không có API mới
 *
 * Dùng đúng 5 endpoint đã có (`../../specs/org_entries/`): `/organizations/me`,
 * `/organizations/members`, `/entries?scope=org`, `/work-types?scope=org`,
 * `/workplace-rates?scope=org`. Vì vậy đây là **thay đổi chỉ-web** — code thẳng theo
 * `CLAUDE.md`, không mở spec mới.
 *
 * ## Bốn con số phiếu Cá nhân có mà phiếu này KHÔNG có
 *
 * `ngày nghỉ` · `đã ứng` · `khoản trừ` · `thực nhận`. Ngày nghỉ là khái niệm **cá
 * nhân** (P7); ba cái còn lại là **tạm ứng cấp tổ chức = O9, chưa tồn tại**. Chúng
 * **không được** in dưới dạng `0` — xem `WorkSlipTotals`. Chính spec O19 liệt "đã tạm
 * ứng · thực nhận (O9)" là phần đến sau, nên thiếu ở đây là **đúng hạn, không phải lỗ**.
 */
async function OrgSlipSection({
  locale,
  memberId,
  hideMoney,
  rawAnchor,
}: {
  locale: string
  memberId?: string
  hideMoney: boolean
  rawAnchor?: string
}) {
  /*
   * `tSlip` + `tOrg`, KHÔNG phải `t`.
   *
   * `scripts/check-messages.mjs` (kiểm tra 5) dò biến ↔ namespace bằng regex, không có
   * phạm vi: hai lần khai **cùng một tên biến** với hai namespace khác nhau trong một
   * file làm nó **bỏ qua trọn file**. Nhánh cá nhân phía trên đã dùng `t` cho `slip`,
   * nên ở đây phải tên khác — nếu không, mọi khoá của cả trang mất lớp kiểm tra đó
   * (lớp đã bắt được lỗi runtime thật ở repo này).
   */
  const tSlip = await getTranslations({ locale, namespace: 'slip' })
  const tOrg = await getTranslations({ locale, namespace: 'org' })

  const membership = await requireSession(locale, () =>
    apiFetch<OrgMembership | null>('/organizations/me'),
  )

  // Bật chế độ Tổ chức mà chưa thuộc tổ chức nào là trạng thái **hợp lệ**, không phải
  // lỗi — cùng khuôn `/overview`. Không tự chuyển hướng: bị đẩy sang một URL khác thì
  // người dùng không hiểu chuyện gì vừa xảy ra.
  if (!membership) {
    return (
      <div className={s.notice}>
        <h1>{tOrg('onboardTitle')}</h1>
        <p>{tOrg('dashboardNoOrg')}</p>
        <Link className={s.noticeCta} href="/org">
          {tOrg('dashboardNoOrgCta')}
        </Link>
      </div>
    )
  }

  const role = membership.role
  const members = await requireSession(locale, () =>
    apiFetch<OrgMember[]>('/organizations/members'),
  )

  /*
   * ✅ **O13 ĐÃ TỚI (2026-08-01)** — kỳ theo ngày chốt của **tổ chức**.
   *
   * Bản trước khoá cứng tháng dương lịch, với lý do: **không** dùng `pay_period_end_day`
   * của P10 vì đó là cài đặt của **từng người dùng**, nên hai Quản lý cùng tổ chức đặt
   * ngày chốt khác nhau sẽ in ra *"hai tờ phiếu khác nhau cho cùng một người, cùng một
   * tháng — và cả hai đều mang đi ký"*. Lý lẽ đó vẫn đúng nguyên; thứ đã đổi là giờ có
   * một ngày chốt **cấp tổ chức** để dùng thay.
   */
  /*
   * ⚠️ `rawAnchor`, KHÔNG phải `undefined` — sửa 2026-08-01.
   *
   * Bản O19 viết `parseAnchor(undefined)`, tức nhánh tổ chức **khoá cứng vào tháng
   * đang chạy**. Hai hệ quả, cái sau nặng hơn cái trước:
   *
   * 1. Sang mùng 1 là **không in được phiếu của tháng vừa xong** — đúng lúc người ta
   *    cần nó nhất, vì đối soát bao giờ cũng diễn ra **sau** khi kỳ đã đóng.
   * 2. `/reconcile` (cùng chế độ Tổ chức) **có** tôn trọng `?anchor=`. Nên hai màn có
   *    thể đứng ở hai kỳ khác nhau cho cùng một người và ra hai con số khác nhau —
   *    đúng loại lệch mà cả epic tiền nong này tồn tại để chống.
   */
  const payPeriodEndDay = orgPayPeriodEndDay(membership)
  const span = resolveMonthSpan(parseAnchor(rawAnchor), payPeriodEndDay)
  const prevSpan = shiftMonthSpan(span, payPeriodEndDay, -1)
  const nextSpan = shiftMonthSpan(span, payPeriodEndDay, 1)

  /*
   * Mọi link phát ra từ tờ phiếu phải **mang kỳ theo**. Thiếu một chỗ là người dùng
   * đang xem tháng 7 bấm một nút rồi âm thầm nhảy về tháng 8, không có gì báo.
   */
  const anchorQuery = rawAnchor ? `anchor=${rawAnchor}` : ''
  const anchorParam = anchorQuery ? `&${anchorQuery}` : ''

  /*
   * Ai in được phiếu của ai:
   *
   * - **Nhân sự** (`MEMBER`): chỉ chính mình, không có chỗ chọn. Backend đã lọc
   *   `member_id` (REQ-2.1) nên đây là **bố cục**, không phải phân quyền.
   * - **Owner / Quản lý / Kế toán**: chọn một người. Chưa chọn thì hiện **danh sách
   *   chọn**, không phải phiếu rỗng — tờ phiếu không có tên người là tờ giấy vô dụng.
   */
  const selfMemberId = membership.member_id
  const targetId = role === 'MEMBER' ? selfMemberId : memberId
  const target = targetId ? members.find((m) => m.id === targetId) : undefined

  /*
   * Nhân sự mà backend không trả `member_id` — **lỗ hợp đồng đã ghi** trong
   * `OrgMembership.member_id`, không phải bug ở đây.
   *
   * Vẫn **không** in phiếu mang tên "Không rõ": phiếu công là chứng từ, và chứng từ
   * không có tên người thì vô giá trị đúng lúc cần nó nhất (tranh chấp công). Nói thật
   * ra tốt hơn một tờ giấy trông như hợp lệ.
   */
  if (role === 'MEMBER' && !target) {
    return (
      <div className={s.notice}>
        <h1>{tSlip('title')}</h1>
        <p>{tSlip('orgNoSelfMember')}</p>
        <Link className={s.noticeCta} href="/overview">
          {tSlip('backToOverview')}
        </Link>
      </div>
    )
  }

  if (!target) {
    return (
      <OrgSlipMemberPicker
        locale={locale}
        members={members}
        hideMoney={hideMoney}
        anchorParam={anchorParam}
      />
    )
  }

  /*
   * BA lời gọi trong MỘT `Promise.all`, đúng khuôn `/overview`.
   *
   * 🔴 Lời gọi thứ ba (`/workplace-rates?scope=org`) là **đơn giá riêng theo người** —
   * tầng 3 của `resolve_rate`. Thiếu nó thì tiền tính bằng đơn giá **chung**, tức
   * **con số sai** trên tờ giấy hai bên sắp ký, và lệch với `/overview` cho cùng kỳ.
   */
  const [entries, orgWorkTypes, memberRates, advances, orgAllowances, absences] = await requireSession(
    locale,
    () =>
      Promise.all([
        apiFetch<OrgEntry[]>(`/entries?scope=org&from=${span.start}&to=${span.end}`),
        apiFetch<OrgWorkType[]>('/work-types?scope=org'),
        // Quản lý KHÔNG đọc được endpoint này (403 — dữ liệu tiền). Trả mảng rỗng thay
        // vì để 403 làm vỡ cả trang: cột tiền của Quản lý dù sao cũng bị ẩn.
        canReadOrgRates(role)
          ? apiFetch<OrgWorkplaceRate[]>('/workplace-rates?scope=org')
          : Promise.resolve([] as OrgWorkplaceRate[]),
        /*
         * 🔴 Tạm ứng & khoản trừ — **O9**, thêm 2026-07-31. Đây là thứ mở khoá 3 ô trống
         * mà O19 cố ý để lại trên tờ phiếu.
         *
         * ⚠️ Quản lý: **không gọi** (403 — dữ liệu tiền). Với họ `hideMoney` đã bật nên
         * cả 3 dòng biến mất; gọi rồi bắt lỗi chỉ để ném đi là ghi nhiễu vào log.
         */
        canSeeMoney(role)
          ? apiFetch<OrgAdvance[]>(
              `/advance-deductions?scope=org&from=${span.start}&to=${span.end}`,
            )
          : Promise.resolve([] as OrgAdvance[]),
        /*
         * 🔴 Phụ cấp — **BẮT BUỘC**, không phải tuỳ chọn.
         *
         * Bản nháp đầu của task này truyền `allowanceIncome: 0` kèm một comment *"phụ cấp
         * chưa lên phiếu công"*. **Comment không sửa được lỗi.** Hệ quả thật: tờ phiếu in
         * ra hiện *"thực nhận"* **khác** `/reconcile` cho **cùng một người, cùng một kỳ**
         * — đúng loại lệch số mà cả epic này tồn tại để chống, và nó lộ ra đúng lúc hai
         * bên ngồi đối soát với tờ giấy trên tay.
         *
         * Một con số trên **chứng từ** mà không khớp con số trên màn hình thì tờ chứng từ
         * đó vô giá trị.
         */
        canSeeMoney(role)
          ? apiFetch<OrgAllowance[]>('/allowances?scope=org')
          : Promise.resolve([] as OrgAllowance[]),
      apiFetch<OrgAbsence[]>(`/member-absences?from=${span.start}&to=${span.end}`),
      ]),
  )

  /*
   * Cộng tạm ứng/khoản trừ của **riêng người này** — `list_org` trả cả tổ chức với
   * Chủ/Kế toán, nên phải lọc theo `member_id` ở đây.
   *
   * ⚪ Cùng lý do đã ghi ở `memberEntries`: đây là **lựa chọn của người dùng** ("in
   * phiếu cho anh Tư"), không phải giới hạn quyền — nên lọc ở web là đúng chỗ.
   */
  /*
   * Phụ cấp phân bổ cho kỳ — **cùng công thức** `/reconcile` dùng:
   * `Σ allowanceDailyRate(a) × số ngày của kỳ`.
   *
   * ⛔ Không cộng thẳng `a.amount`: `allowanceDailyRate` quy đổi theo `frequency`, nên
   * một phụ cấp theo GIỜ cộng thẳng sẽ ra 1/8 giá trị thật. (Đã mắc đúng lỗi đó ở bản
   * nháp của `OrgReconcile` cùng ngày.)
   */
  /*
   * 🔴 `allowancesForMember` — LỌC THEO NGƯỜI (sửa 2026-08-09, lỗi sai số tiền).
   *
   * Trước đây dòng này cộng **toàn bộ** phụ cấp của tổ chức, nên một phụ cấp gắn
   * `member_id` của đúng một nhân sự vẫn được in lên phiếu công của **mọi** người —
   * và tờ phiếu không có dòng nào giải thích khoản dư đó.
   *
   * 📌 Ngay dưới (`a.member_id !== target.id`) tạm ứng **đã** lọc đúng từ đầu. Chỗ
   * bỏ sót là phụ cấp, không phải cả file.
   */
  const slipAllowanceIncome =
    allowancesForMember(orgAllowances, target.id).reduce(
      (sum, a) => sum + allowanceDailyRate(a),
      0,
    ) * spanDays(span)

  /*
   * ══════════════════════════════════════════════════════════════════════════════
   * 🔴 O17 REQ-4.2 — người này hưởng lương tháng thì TỜ PHIẾU ĐỔI HÌNH DẠNG
   * ══════════════════════════════════════════════════════════════════════════════
   *
   * Không phải ẩn bớt vài dòng: bảng *"ngày × loại công × giờ × thành tiền"* của họ sẽ
   * **trống rỗng** và không giải thích được con số cuối. Thay bằng bảng *"những ngày bị
   * trừ + lý do"*, tức đúng thứ trả lời câu *"vì sao thực nhận thấp hơn lương"*.
   *
   * ⚠️ `base_salary` **vắng key** với Quản lý — nhưng Quản lý cũng `hideMoney`, nên tờ
   * phiếu của họ không có số tiền nào. Dùng `?? 0` ở đây sẽ in "lương cơ bản 0 đ" lên
   * một tờ chứng từ; để `undefined` thì nhánh dưới không chạy và phiếu không có dòng đó.
   */
  const isMonthly = target.salary_model === 'MONTHLY'
  const isHourly = target.salary_model === 'HOURLY'
  const memberAbsences = groupAbsencesByMember(absences).get(target.id) ?? []
  const monthlyBlock =
    isMonthly && typeof target.base_salary === 'number'
      ? {
          baseSalary: target.base_salary,
          standardWorkDays: orgStandardWorkDays(membership),
          absences: memberAbsences,
        }
      : undefined

  /*
   * Thu nhập kỳ của họ — qua **`monthlySalaryIncome()`**, hàm duy nhất có công thức này.
   * Bằng `0` khi không phải nhóm lương tháng, để phép cộng bên dưới không phải rẽ nhánh.
   */
  const monthlyIncome = monthlyBlock
    ? monthlySalaryIncome({
        baseSalary: monthlyBlock.baseSalary,
        // F-004 — xem ghi chú ở `OrgReconcile`; hai chỗ phải ra CÙNG một số.
        deductedDays: deductedDayCount(groupAbsencesByMember(absences), target.id, target),
        standardWorkDays: monthlyBlock.standardWorkDays,
        ...membershipWindow(span.start, span.end, target.joined_at, target.left_at),
      }) +
      // org_time_blocks REQ-9 — phụ trội chỉ ở `by_time`; `ot` khai ở dưới nên đọc thẳng config.
      (orgOvertimeConfig(membership).rateScheme === 'by_time'
        ? monthlyPremium({
            baseSalary: monthlyBlock.baseSalary,
            standardWorkDays: monthlyBlock.standardWorkDays,
            premiumHours: memberPremiumHours(entries, target, span),
          })
        : 0)
    : 0

  let slipAdvances = 0
  let slipDeductions = 0
  for (const a of advances) {
    if (a.member_id !== target.id) continue
    const amount = Number(a.amount)
    if (!Number.isFinite(amount)) continue
    if (a.type === 'advance') slipAdvances += amount
    else slipDeductions += amount
  }

  /*
   * Lọc theo `member_id` ở web — và đây **không** phải tầng phân quyền thứ hai (thứ mà
   * `buildEntryRows` ghi rõ là không dựng).
   *
   * Khác biệt: Owner gọi `?scope=org` thì backend trả **cả tổ chức**, vì Owner *được*
   * xem cả tổ chức. Chọn ra một người là **lựa chọn của người dùng** ("in phiếu cho
   * anh Tư"), không phải giới hạn quyền. Với `MEMBER` thì backend đã lọc sẵn nên phép
   * lọc này vô hại — nó chỉ khớp đúng những hàng đã về.
   */
  const memberEntries = entries.filter((e) => e.member_id === target.id)

  const withMoney = canSeeMoney(role) && !hideMoney
  const { rows, totals } = buildEntryRows(memberEntries, orgWorkTypes, span, {
    withMoney,
    memberRates,
  })

  /*
   * ══════════════════════════════════════════════════════════════════════════════
   * 🔴 O22 REQ-6 — người này hưởng lương GIỜ thì tiền đến từ `hourlyIncome()`
   * ══════════════════════════════════════════════════════════════════════════════
   *
   * MỘT hàm với `/reconcile` + ma trận `/overview` — ba màn phải ra cùng một số cho
   * cùng người, cùng kỳ. `totals.income` của họ (công quy đổi × đơn giá loại công)
   * KHÔNG được lên phiếu: với họ loại công chỉ là nhãn ca.
   *
   * ⚠️ `hourly_rate` **vắng key** khi không được xem — không `?? 0`; phiếu in dấu gạch.
   */
  const ot = orgOvertimeConfig(membership)
  const hourlyBlock = (() => {
    if (!isHourly) return undefined
    const { totalHours: hourlyHours, hoursByDay, weightedByDay } = hourlyMemberHours(memberEntries, target, span)
    let overtimeHours = 0
    for (const dayHours of hoursByDay.values()) {
      overtimeHours += Math.max(0, dayHours - ot.thresholdHours)
    }
    const income =
      typeof target.hourly_rate === 'number'
        ? hourlyIncome({
            entries: [...hoursByDay].map(([date, dayHours]) => ({
              date,
              hours: dayHours,
              weighted_hours: weightedByDay.get(date),
            })),
            hourlyRate: target.hourly_rate,
            otThresholdHours: ot.thresholdHours,
            otMultiplier: ot.multiplier,
            rateScheme: ot.rateScheme,
          })
        : 0
    return {
      totalHours: hourlyHours,
      overtimeHours,
      income,
      hourlyRate: typeof target.hourly_rate === 'number' ? target.hourly_rate : undefined,
    }
  })()

  const slipRows: WorkSlipRow[] = rows.map((row) => ({
    id: row.id,
    date: row.date,
    workTypeName: row.workTypeName ?? tSlip('unknownWorkType'),
    hours: row.hours,
    // ⚪ Truyền THẲNG `undefined` sang, không `?? 0`: `undefined` nghĩa là loại công đã
    // bị xoá khỏi danh mục nên không quy đổi được, và `WorkSlipRow` in **dấu gạch** cho
    // nó. Một cột "0 công" cho công đã làm là con số sai, không phải chỗ trống.
    workUnits: row.workUnits,
    income: row.income,
    // Tổ chức chưa có "nơi làm việc" trên bản ghi (`create_org` luôn ghi
    // `workplace_id: null` — đó là O5). Nên tắt hẳn cột, không phải để trống.
    workplaceName: null,
    note: row.note,
  }))

  /*
   * Tổng **giờ** cộng tại chỗ vì `TimesheetTotals` không có field đó — ma trận công
   * hiện *số công*, không hiện giờ, nên nó chưa từng cần.
   *
   * ⚪ Cộng ở đây **không** vi phạm luật "không nhân bản công thức tiền/công": `hours`
   * là **cột thô** do người dùng nhập, phép cộng nó không có hệ số, không có
   * `standard_hours`, không có đơn giá. Thứ bị cấm nhân bản là
   * `coefficient × (hours / standard_hours)` — và số đó vẫn lấy từ
   * `totals.workUnits` do `buildEntryRows` tính.
   *
   * Cộng trên `rows` (không phải `memberEntries`) để chắc chắn tổng giờ và tổng công
   * đếm trên **cùng một tập bản ghi**.
   */
  const totalHours = rows.reduce((sum, row) => sum + row.hours, 0)

  const label = monthSpanLabelParts(span)
  /*
   * 🔴 **REQ-3.1 — tờ phiếu PHẢI ghi khoảng ngày khi kỳ khác tháng dương lịch.**
   *
   * Bản trước dùng cứng `periodDefault` (*"Tháng 7/2026"*). Với kỳ 26/06–25/07 thì dòng
   * đó **đúng tên nhưng thiếu nghĩa**: đây là chứng từ hai bên ký, và *"Tháng 7"* hiểu
   * được theo hai cách — 01–31/07 hay 26/06–25/07. Hai cách đó lệch nhau 6 ngày công.
   */
  const periodLabel = hasCustomPayPeriod(payPeriodEndDay)
    ? tSlip('periodCustom', {
        month: label.month,
        year: label.year,
        start: label.startShort,
        end: label.endShort,
      })
    : tSlip('periodDefault', { month: label.month, year: label.year })

  return (
    <WorkSlip
      locale={locale}
      personName={target.display_name}
      periodLabel={periodLabel}
      spanStart={span.start}
      rows={slipRows}
      /*
       * 🔴 **Ba ô trống của O19 đã được lấp** (O9, 2026-07-31).
       *
       * Khi làm phiếu công cấp tổ chức, tôi cố ý **không** in `đã ứng` / `khoản trừ` /
       * `thực nhận` — vì in `0` lên tờ giấy thợ mang về đối soát nợ là nói *"đã trừ tạm
       * ứng và không có"*, trong khi sản phẩm **chưa theo dõi tạm ứng cấp tổ chức**.
       * Giờ nó theo dõi, nên ba dòng đó xuất hiện.
       *
       * ⛔ `dayOffCount` **vẫn không** truyền: ngày nghỉ là khái niệm **cá nhân** (P7),
       * không có tương đương ở tổ chức. Vắng field ⇒ không render dòng.
       *
       * `?? 0` cho `workUnits`/`income` **là đúng**, khác luật `?? 0` bị cấm cho trường
       * tiền: `totals` chỉ trả `undefined` khi `withMoney: false`, mà lúc đó
       * `hideMoney` cũng bật nên `WorkSlip` không render dòng tiền nào. Con số `0` này
       * không bao giờ lên giấy.
       */
      stats={{
        totalWorkUnits: totals.workUnits ?? 0,
        /* Nhóm lương giờ: chỉ đếm giờ ĐÃ ĐÓNG (ca đang mở chưa có số — O23 REQ-5). */
        totalHours: hourlyBlock ? hourlyBlock.totalHours : totalHours,
        /*
         * 🔴 Nhóm lương tháng: thu nhập là `monthlyIncome`, **không** phải tổng bản ghi
         * công. Họ có thể còn bản ghi cũ từ hồi hưởng khoán — cộng cả hai là in **hai
         * lần tiền của cùng một khoảng thời gian** lên một tờ chứng từ sắp được ký.
         *
         * `WorkSlip` không render "Tổng thu nhập" cho biến thể lương tháng (nó hiện
         * "Lương cơ bản" thay), nhưng vẫn truyền đúng để `netIncome` bên dưới đúng.
         */
        totalIncome: monthlyBlock
          ? monthlyIncome
          : hourlyBlock
            ? hourlyBlock.income
            : (totals.income ?? 0),
        ...(withMoney
          ? {
              totalAdvances: slipAdvances,
              totalDeductions: slipDeductions,
              /*
               * **Cùng** `netIncomeFrom` cho cả BA nhóm (REQ-2.5) — chỉ khác nguồn
               * `entriesIncome`. Tạm ứng và khoản trừ áp giống hệt nhau.
               */
              netIncome: netIncomeFrom({
                entriesIncome: monthlyBlock
                  ? monthlyIncome
                  : hourlyBlock
                    ? hourlyBlock.income
                    : (totals.income ?? 0),
                allowanceIncome: slipAllowanceIncome,
                totalAdvances: slipAdvances,
                totalDeductions: slipDeductions,
              }),
            }
          : {}),
      }}
      monthly={monthlyBlock}
      hourly={
        hourlyBlock
          ? {
              hourlyRate: withMoney ? hourlyBlock.hourlyRate : undefined,
              overtimeHours: hourlyBlock.overtimeHours,
              otMultiplier: ot.multiplier,
            }
          : undefined
      }
      hideMoney={!withMoney}
      showWorkplaceColumn={false}
      /* Quản lý không thấy tiền ở bất kỳ trạng thái nào → không render nút bật/tắt. */
      canToggleMoney={canSeeMoney(role)}
      toggleMoneyHref={`/slip?member=${target.id}${hideMoney ? '' : '&hideMoney=1'}${anchorParam}`}
      backHref="/overview"
      backLabel={tSlip('backToOverview')}
      toolbarExtra={
        <>
          {/*
            🔴 **REQ-4.1 — link chuyển kỳ mang theo `member` VÀ `hideMoney`.**

            Đây đúng là lỗi đã sửa một lần rồi ở chính file này (2026-08-01: nhánh tổ
            chức bỏ qua `anchor`). Mất `member` thì bấm "kỳ trước" rơi về màn chọn người
            và phải làm lại từ đầu; mất `hideMoney` thì một tờ phiếu đang cố ý **ẩn cột
            tiền** bỗng hiện đơn giá — đúng lúc người dùng đang đưa màn hình cho người
            khác xem.
          */}
          <OrgPeriodNav
            locale={locale}
            span={span}
            payPeriodEndDay={payPeriodEndDay}
            prevHref={`/slip?member=${target.id}${hideMoney ? '&hideMoney=1' : ''}&anchor=${prevSpan.start}`}
            nextHref={`/slip?member=${target.id}${hideMoney ? '&hideMoney=1' : ''}&anchor=${nextSpan.start}`}
          />
          {role === 'MEMBER' ? null : (
            <Link className={s.pickAnother} href={anchorQuery ? `/slip?${anchorQuery}` : '/slip'}>
              {tSlip('orgPickAnother')}
            </Link>
          )}
        </>
      }
    />
  )
}

/**
 * Chọn in phiếu cho ai — bước đứng trước tờ phiếu, dành cho Owner/Quản lý/Kế toán.
 *
 * Danh sách **link**, không phải `<select>`: giữ được Server Component (không gửi JS
 * nào về máy), mỗi người là một URL chia sẻ/bookmark được, và ở quy mô thật của phân
 * khúc này (PK1/PK2, dưới ~20 người) một lưới link đọc nhanh hơn dropdown phải bấm mở.
 */
async function OrgSlipMemberPicker({
  locale,
  members,
  hideMoney,
  anchorParam,
}: {
  locale: string
  members: OrgMember[]
  hideMoney: boolean
  anchorParam: string
}) {
  const tSlip = await getTranslations({ locale, namespace: 'slip' })

  /*
   * Sắp theo tên bằng `localeCompare` với đúng locale — `'Ẩn' < 'Ánh'` chỉ đúng khi
   * so sánh có nhận thức tiếng Việt, còn so sánh mã ký tự thì đẩy mọi tên có dấu
   * xuống cuối danh sách.
   */
  const sorted = [...members].sort((a, b) => a.display_name.localeCompare(b.display_name, locale))

  return (
    <div className={s.picker}>
      <h1 className={s.pickerTitle}>{tSlip('orgPickTitle')}</h1>
      <p className={s.pickerLead}>{tSlip('orgPickLead')}</p>

      {sorted.length === 0 ? (
        <p className={s.pickerEmpty}>{tSlip('orgPickEmpty')}</p>
      ) : (
        <ul className={s.pickerList}>
          {sorted.map((m) => (
            <li key={m.id}>
              <Link
                className={s.pickerItem}
                href={`/slip?member=${m.id}${hideMoney ? '&hideMoney=1' : ''}${anchorParam}`}
              >
                <span className={s.pickerName}>{m.display_name}</span>
                {/*
                  Nhãn "không có tài khoản" là thông tin CHÍNH ở màn này, không phải chi
                  tiết phụ: đây đúng là nhóm mà O19 tồn tại vì họ — người không tự xem
                  được dữ liệu của mình. Nó giúp chủ biết nên in cho ai trước.
                */}
                {m.is_managed ? (
                  <span className={s.pickerBadge}>{tSlip('orgPickManaged')}</span>
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
      )}

      <Link className={s.noticeCta} href="/overview">
        {tSlip('backToOverview')}
      </Link>
    </div>
  )
}
