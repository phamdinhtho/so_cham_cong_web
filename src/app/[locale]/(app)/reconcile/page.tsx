import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { ReconcilePanel } from '@/components/ReconcilePanel'
import { ADVANCE_DEDUCTIONS_PATH, apiFetch } from '@/lib/api'
import { resolveAppMode } from '@/lib/mode-server'
import {
  canSeeMoney,
  orgPayPeriodEndDay,
  orgOvertimeConfig,
  orgStandardWorkDays,
  type OrgMember,
  type OrgMembership,
} from '@/lib/org'
import type { OrgAbsence } from '@/lib/org-absences'
import type { PeriodLock } from '@/lib/org-period-lock'
import type { OrgAllowance } from '@/lib/org-allowances'
import type { OrgWorkType } from '@/lib/org-catalog'
import { canReadOrgRates, type OrgWorkplaceRate } from '@/lib/org-rates'
import type { OrgEntry } from '@/lib/org-timesheet'
import { requireSession } from '@/lib/require-session'
import { OrgReconcile } from './OrgReconcile'
import type { OrgAdvance } from './org-advance-types'
import s from './OrgReconcile.module.css'
import type {
  AdvanceDeduction,
  Allowance,
  DayOff,
  Entry,
  UserSetting,
  WorkType,
  Workplace,
  WorkplaceRate,
} from '@/lib/models'
import {
  advanceDeductionOverlapsSpan,
  computePeriodStats,
  isWithinSpan,
  parseAnchor,
  readPayPeriodEndDay,
  resolveMonthSpan,
  shiftMonthSpan,
  todayLocalIso,
} from '@/lib/stats'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'reconcile' })
  return { title: t('metaTitle') }
}

/**
 * **Đối soát** — gộp `/stats` + `/allowances` + `/advance-deductions` thành một
 * màn, theo yêu cầu 2026-07-30: ít màn hình, mỗi màn thể hiện đầy đủ các tính
 * năng và số liệu liên quan với nhau.
 *
 * Không có `export const dynamic = 'error'`: trang đọc cookie session.
 *
 * 7 lời gọi song song — nhiều, nhưng đây là **cái giá của việc gộp màn**, và nó
 * đúng: trước đây người dùng phải mở 3 trang (3 lượt tải, mỗi lượt cũng gọi
 * `/user-settings` + `/entries`) để ghép được cùng lượng thông tin.
 */
export default async function ReconcilePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ anchor?: string }>
}) {
  const { locale } = await params
  setRequestLocale(locale)
  const { anchor: rawAnchor } = await searchParams

  /*
   * ── Rẽ theo chế độ TRƯỚC khi gọi API — route thứ **tư và cuối cùng** ──
   *
   * `/overview`, `/settings`, `/entries`, `/slip` đã rẽ. `/reconcile` là route
   * **duy nhất còn lại** hiện dữ liệu cá nhân ở chế độ Tổ chức (O9 REQ-6).
   *
   * Nhánh cá nhân dưới đây gọi **8** endpoint mà chế độ Tổ chức không dùng cái nào.
   */
  if ((await resolveAppMode()) === 'org') {
    return <OrgReconcileSection locale={locale} rawAnchor={rawAnchor} />
  }

  const t = await getTranslations({ locale, namespace: 'reconcile' })

  const [
    entries,
    workTypes,
    settings,
    advanceDeductions,
    allowances,
    dayOffs,
    workplaceRates,
    workplaces,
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
    ]),
  )

  const payPeriodEndDay = readPayPeriodEndDay(settings)
  const span = resolveMonthSpan(parseAnchor(rawAnchor), payPeriodEndDay)
  const stats = computePeriodStats(
    entries,
    workTypes,
    span,
    advanceDeductions,
    allowances,
    dayOffs,
    workplaceRates,
  )

  const prev = shiftMonthSpan(span, payPeriodEndDay, -1)
  const next = shiftMonthSpan(span, payPeriodEndDay, 1)

  // Tạm ứng/khoản trừ hiển thị + sửa ngay tại đây → chỉ lấy của kỳ đang xem, để
  // danh sách khớp đúng con số ở chuỗi tiền phía trên.
  // `advanceDeductionOverlapsSpan` chứ không `isWithinSpan(item.date)`: khoản trừ theo ngày
  // bắt đầu từ kỳ trước vẫn thuộc kỳ này.
  const adsInSpan = advanceDeductions
    .filter((item) => advanceDeductionOverlapsSpan(item, span))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))

  const today = todayLocalIso()
  const defaultDate = isWithinSpan(today, span) ? today : span.end

  return (
    <>
      <h1>{t('title')}</h1>
      {/*
        📌 `<PersonalScopeNotice />` ĐÃ XOÁ KHỎI REPO 2026-07-31
        (`org_advance_deduction` W6).

        Dải băng *"đang xem dữ liệu cá nhân, không phải của tổ chức"* tồn tại **chỉ vì**
        một số route chưa có bản tổ chức. `/reconcile` là **route cuối cùng** — sau
        `OrgReconcileSection` bên dưới thì không còn tình huống nào để cảnh báo.

        Giữ lại một component cảnh báo về một tình huống **không còn xảy ra** là để một
        lời nói dối nằm trong repo, chờ ai đó dùng lại.
      */}
      <ReconcilePanel
        locale={locale}
        stats={stats}
        payPeriodEndDay={payPeriodEndDay}
        prevHref={`/reconcile?anchor=${prev.start}`}
        nextHref={`/reconcile?anchor=${next.start}`}
        allowances={[...allowances].sort((a, b) => a.sort_order - b.sort_order)}
        advanceDeductions={adsInSpan}
        workplaces={workplaces}
        defaultDate={defaultDate}
      />
    </>
  )
}

/**
 * Nhánh **chế độ Tổ chức** của `/reconcile` — **O9** (tạm ứng & thực nhận).
 * Spec `../../../../../../specs/org_advance_deduction/`.
 *
 * Cùng khuôn `OrgOverviewSection` / `OrgSlipSection` / `OrgDayEntriesSection`: hàm
 * riêng trong cùng file, chỉ lấy dữ liệu rồi giao cho component render.
 */
async function OrgReconcileSection({ locale, rawAnchor }: { locale: string; rawAnchor?: string }) {
  /*
   * `tOrg`, KHÔNG phải `t` — nhánh cá nhân phía trên đã dùng `t` cho namespace
   * `reconcile`. `scripts/check-messages.mjs` dò biến ↔ namespace bằng regex **không
   * có phạm vi**: hai lần khai `const t` khác namespace trong một file làm nó **bỏ qua
   * trọn file**, tức mọi khoá của cả trang mất lớp kiểm tra đó.
   */
  const tOrg = await getTranslations({ locale, namespace: 'org' })

  const membership = await requireSession(locale, () =>
    apiFetch<OrgMembership | null>('/organizations/me'),
  )

  if (!membership) {
    return (
      <div className={s.wrap}>
        <h1 className={s.title}>{tOrg('onboardTitle')}</h1>
        <p className={s.lead}>{tOrg('dashboardNoOrg')}</p>
      </div>
    )
  }

  const role = membership.role
  const withMoney = canSeeMoney(role)

  /*
   * ✅ **O13 ĐÃ TỚI (2026-08-01)** — kỳ theo ngày chốt của **tổ chức**.
   *
   * Bản trước khoá cứng ở tháng dương lịch và ghi lý do: **không** được dùng
   * `pay_period_end_day` của P10 vì đó là cài đặt của **từng người dùng**, nên hai Kế
   * toán cùng tổ chức đặt ngày chốt khác nhau sẽ thấy *"hai con số thực nhận khác nhau
   * cho cùng một người"*. Lý lẽ đó vẫn đúng; thứ đã đổi là giờ có một ngày chốt **cấp
   * tổ chức**. Bản cũ tự ghi *"khi O13 tới, chỗ phải sửa là đúng biến `span` này"* —
   * đây là chỗ đó.
   */
  const payPeriodEndDay = orgPayPeriodEndDay(membership)
  const span = resolveMonthSpan(parseAnchor(rawAnchor), payPeriodEndDay)
  const prevSpan = shiftMonthSpan(span, payPeriodEndDay, -1)
  const nextSpan = shiftMonthSpan(span, payPeriodEndDay, 1)

  /*
   * ⚠️ **7 lời gọi** cho vai thấy tiền — và cả ba lời gọi tiền đều bắt buộc:
   *
   * - thiếu `/workplace-rates?scope=org` → **sai số tiền** (đơn giá riêng theo người,
   *   tầng 3 của `resolve_rate`)
   * - thiếu `/allowances?scope=org` → **thiếu phụ cấp** trong thực nhận
   * - thiếu `/advance-deductions?scope=org` → **thực nhận = thu nhập gộp**, tức nói
   *   dối rằng chủ chưa ứng đồng nào
   *
   * Cả ba đều là lỗi đã xảy ra thật trong repo này (hoặc suýt xảy ra ở chính spec này).
   *
   * 🔴 Quản lý: **không gọi** ba endpoint tiền. Server trả 403 cho chúng, nên gọi rồi
   * bắt lỗi là ba bước để đạt cùng kết quả — và bước giữa ghi một dòng lỗi vào log mỗi
   * lần Quản lý mở trang, làm nhiễu đúng chỗ ta cần đọc khi có sự cố thật.
   */
  const [members, entries, workTypes, memberRates, allowances, advances, absences, periodLock] = await requireSession(
    locale,
    () =>
      Promise.all([
        apiFetch<OrgMember[]>('/organizations/members'),
        apiFetch<OrgEntry[]>(`/entries?scope=org&from=${span.start}&to=${span.end}`),
        apiFetch<OrgWorkType[]>('/work-types?scope=org'),
        canReadOrgRates(role)
          ? apiFetch<OrgWorkplaceRate[]>('/workplace-rates?scope=org')
          : Promise.resolve([] as OrgWorkplaceRate[]),
        withMoney
          ? apiFetch<OrgAllowance[]>('/allowances?scope=org')
          : Promise.resolve([] as OrgAllowance[]),
        withMoney
          ? apiFetch<OrgAdvance[]>(
              `/advance-deductions?scope=org&from=${span.start}&to=${span.end}`,
            )
          : Promise.resolve([] as OrgAdvance[]),
        /*
         * Lời gọi **thứ bảy, thêm cho O17** — ngày vắng bị trừ lương của kỳ.
         *
         * ⚪ **KHÔNG** gate theo `withMoney`, khác ba lời gọi tiền ngay trên. Ngày vắng
         * là dữ liệu **chấm công**, và Quản lý đọc được nó — họ chỉ không thấy **số
         * tiền** bị trừ. Gate nhầm ở đây sẽ làm bảng của Quản lý thiếu hẳn thông tin
         * *"người này vắng mấy ngày"*, thứ họ có quyền và có lý do để biết.
         */
        apiFetch<OrgAbsence[]>(`/member-absences?from=${span.start}&to=${span.end}`),
        /*
         * Lời gọi **thứ tám, thêm cho O5b** — trạng thái khoá sổ của kỳ (REQ-6.1).
         *
         * ⚪ **KHÔNG** gate theo `withMoney`, cùng lý do như ngày vắng ngay trên: trạng thái
         * khoá không phải dữ liệu tiền, và Quản lý cần biết để không gõ vào một kỳ đã chốt.
         *
         * `.catch(() => null)` chỉ cho đường **đọc** — backend chưa deploy (404) và "kỳ này
         * chưa khoá" phải cho cùng kết quả `null`, nếu không cả trang `/reconcile` vỡ.
         */
        apiFetch<PeriodLock | null>(`/period-locks/current?anchor=${span.start}`).catch(
          () => null,
        ),
      ]),
  )

  // Ngày mặc định của ô nhập: hôm nay nếu còn trong kỳ, ngược lại là ngày cuối kỳ —
  // cùng cách nhánh cá nhân làm, để ghi bù cho kỳ trước không phải sửa ngày mỗi lần.
  const today = todayLocalIso()
  const defaultDate = isWithinSpan(today, span) ? today : span.end

  return (
    <OrgReconcile
      locale={locale}
      role={role}
      span={span}
      payPeriodEndDay={payPeriodEndDay}
      prevHref={`/reconcile?anchor=${prevSpan.start}`}
      nextHref={`/reconcile?anchor=${nextSpan.start}`}
      members={members}
      selfMemberId={membership.member_id}
      entries={entries}
      workTypes={workTypes}
      memberRates={memberRates}
      allowances={allowances}
      advances={advances}
      absences={absences}
      standardWorkDays={orgStandardWorkDays(membership)}
      defaultDate={defaultDate}
      periodLock={periodLock}
      /* O22 — luật làm-thêm cho tiền của nhóm lương giờ. */
      otThresholdHours={orgOvertimeConfig(membership).thresholdHours}
      otMultiplier={orgOvertimeConfig(membership).multiplier}
      rateScheme={orgOvertimeConfig(membership).rateScheme}
    />
  )
}
