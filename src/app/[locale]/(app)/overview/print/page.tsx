import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { Link } from '@/i18n/navigation'
import { apiFetch } from '@/lib/api'
import {
  canExport,
  orgOvertimeConfig,
  orgPayPeriodEndDay,
  type OrgMember,
  type OrgMembership,
} from '@/lib/org'
import { groupAbsencesByMember, isDeductible, type OrgAbsence } from '@/lib/org-absences'
import type { OrgWorkType } from '@/lib/org-catalog'
import { canReadOrgRates, type OrgWorkplaceRate } from '@/lib/org-rates'
import {
  buildTimesheetMatrix,
  hourlyMemberHours,
  nonPieceRateMemberIds,
  type OrgEntry,
} from '@/lib/org-timesheet'
import { filterEntriesByWorkplace, type OrgWorkplace } from '@/lib/org-workplaces'
import { requireSession } from '@/lib/require-session'
import { hourlyIncome, parseAnchor, resolveMonthSpan } from '@/lib/stats'
import { OrgTimesheetDoc } from './OrgTimesheetDoc'
import { PrintOptionsBar } from './PrintOptionsBar'
import s from '../overview.module.css'

/**
 * **Bản in bảng công tổ chức** — `specs/org_signable_timesheet/` (O14), W3.
 *
 * Route riêng `/overview/print` (chốt OQ-1), nằm **dưới** `/overview` vì URL tự nói lên
 * nó là *bản in của cái bảng công vừa xem*. Không nhồi vào `/slip`: phiếu một người in
 * **dọc**, bảng cả đội in **ngang**, và gộp hai bố cục vào một route là buộc `@media
 * print` phục vụ hai thứ — đúng điều `slip.module.css` đã cảnh báo.
 *
 * ⚠️ **Không** khai `export const dynamic = 'error'` (khác Rule 7 của `CLAUDE.md`, đúng
 * theo `design.web.md`): trang đọc cookie session nên không prerender được.
 * `(app)/layout.tsx` đã khai `force-dynamic` cho toàn bộ `(app)/*`.
 *
 * 🔴 **Ba bề mặt một con số (REQ-7).** Mọi số ở đây đến từ `buildTimesheetMatrix` +
 * `dayColumnTotals` — **cùng hai hàm** mà `/overview` và `bff/export/timesheet-csv` gọi.
 * Đây là bề mặt thứ ba và là bề mặt **đắt nhất khi sai**: nó là tờ giấy hai bên đã ký.
 */

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'orgTimesheetDoc' })
  // Tiêu đề tab **là** thứ Chrome đặt vào đầu trang PDF và làm tên tệp mặc định khi
  // "Save as PDF" — nên nó là nội dung của chứng từ, không phải chi tiết trang trí.
  return { title: t('docTitle') }
}

export default async function OrgTimesheetPrintPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  /**
   * `anchor` + `workplace` mang **đúng trạng thái** người dùng đang xem ở `/overview`
   * (REQ-4, REQ-5). `money=off` là công tắc ẩn cột tiền — đặt ở query param chứ không
   * `useState` để trạng thái **sống qua lượt in** và link **chia sẻ được**.
   */
  searchParams: Promise<{ anchor?: string; workplace?: string; money?: string }>
}) {
  const { locale } = await params
  setRequestLocale(locale)
  const { anchor: rawAnchor, workplace: rawWorkplace, money } = await searchParams

  const t = await getTranslations({ locale, namespace: 'orgTimesheetDoc' })
  const tOrg = await getTranslations({ locale, namespace: 'org' })
  const tErrors = await getTranslations({ locale, namespace: 'errors' })
  const tSlip = await getTranslations({ locale, namespace: 'slip' })
  const tWorkplace = await getTranslations({ locale, namespace: 'orgWorkplace' })

  const membership = await requireSession(locale, () =>
    apiFetch<OrgMembership | null>('/organizations/me'),
  )

  // Chưa thuộc tổ chức nào: dùng **đúng** khối thông báo + đúng chữ của `/overview`.
  // Hai màn cùng một tình huống nói hai câu khác nhau là chỗ để người dùng tưởng mình
  // gặp hai vấn đề.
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

  const role = membership.role

  /*
   * 🔴 REQ-8 — Nhân sự **không mở được**, và phải nhận một câu ĐỌC ĐƯỢC, không phải
   * trang trắng: trang trắng đọc thành "web bị lỗi", và người dùng sẽ báo bug thay vì
   * hiểu ra đây là giới hạn quyền.
   *
   * ⚪ Chuỗi tái dùng `errors.ORG_005` (*"Việc này cần quyền Quản lý trở lên"*) — nó mô
   * tả **chính xác** luật ở đây (mọi vai trừ Nhân sự) và đã có ở cả 2 locale. Khai một
   * câu thứ hai cùng nghĩa là tạo hai bản sẽ lệch nhau ở lần sửa copy đầu tiên.
   */
  if (role === 'MEMBER') {
    return (
      <div className={s.emptyOrg}>
        <h1>{t('docTitle')}</h1>
        <p>{tErrors('ORG_005')}</p>
        <Link className={s.emptyOrgCta} href="/overview">
          {tSlip('backToOverview')}
        </Link>
      </div>
    )
  }

  /*
   * Kỳ = kỳ lương **của tổ chức** (O13), không phải `pay_period_end_day` của người đang
   * xem — đó là cài đặt P10 của từng cá nhân, và hai Kế toán cùng tổ chức sẽ in ra hai
   * tờ khác nhau cho cùng một kỳ.
   *
   * 🔴 `parseAnchor(rawAnchor)`, **không** `parseAnchor(undefined)` (REQ-4): khoá cứng
   * vào kỳ đang chạy nghĩa là sang ngày đầu kỳ mới thì **không in được kỳ vừa đóng** —
   * đúng lúc cần nhất, vì đối soát luôn diễn ra **sau** khi kỳ đã đóng. Lỗi này đã xảy
   * ra thật một lần ở O19 (`/slip`), sửa 2026-08-01.
   */
  const payPeriodEndDay = orgPayPeriodEndDay(membership)
  const span = resolveMonthSpan(parseAnchor(rawAnchor), payPeriodEndDay)

  /*
   * 🔴 **`showMoney`, KHÔNG phải `canSeeMoney(role)`** — chỗ dễ sai nhất của cả spec.
   *
   * `withMoney` quyết định `buildTimesheetMatrix` có **TÍNH** cột tiền hay không. Nếu
   * truyền `canSeeMoney(role)` rồi chỉ ẩn ở tầng render thì số tiền **vẫn nằm trong
   * HTML**, và bản gửi chủ đầu tư rò đúng thứ mà công tắc này tồn tại để che — ai mở
   * "xem mã nguồn trang" cũng đọc được.
   *
   * Hai biến, **đừng gộp** (chốt OQ-2):
   * - `canSeeFullDoc` — vai được xem bản có tiền: Chủ + Kế toán (`canExport`).
   * - `showMoney` — bản đang render có tiền hay không.
   *
   * Quản lý ⇒ `canSeeFullDoc` sai ⇒ **luôn** ẩn tiền, không phụ thuộc query param. Đó
   * là công tắc **khoá ở "ẩn"**, không phải nút bấm được rồi nhận 403 (W6 hiện trạng
   * thái khoá kèm lý do).
   */
  const canSeeFullDoc = canExport(role)
  const showMoney = canSeeFullDoc && money !== 'off'

  const [members, entries, orgWorkTypes, memberRates, absences, workplaces] = await requireSession(
    locale,
    () =>
      Promise.all([
        apiFetch<OrgMember[]>('/organizations/members'),
        apiFetch<OrgEntry[]>(`/entries?scope=org&from=${span.start}&to=${span.end}`),
        apiFetch<OrgWorkType[]>('/work-types?scope=org'),
        /*
         * 🔴 Đơn giá riêng theo người — tầng 3 của `resolve_rate`. Thiếu nó thì cột thu
         * nhập tính bằng đơn giá **chung**, tức **tờ giấy sai số tiền** với tổ chức đã
         * khai đơn giá riêng.
         *
         * ⚪ Bỏ hẳn lời gọi khi không render tiền: với Quản lý (hoặc khi Chủ chọn ẩn
         * tiền) thì kéo về bảng đơn giá là mang dữ liệu **không dùng đến** vào tiến
         * trình render một tài liệu cố ý không có tiền.
         */
        showMoney && canReadOrgRates(role)
          ? apiFetch<OrgWorkplaceRate[]>('/workplace-rates?scope=org')
          : Promise.resolve([] as OrgWorkplaceRate[]),
        /*
         * Ngày vắng của nhóm **lương tháng cố định** (O17) — lời gọi thứ 6, thêm ở W4
         * đúng lúc có chỗ đọc nó.
         *
         * 🔴 **Không suy ra ngày vắng từ việc thiếu bản ghi công.** Với nhóm khoán, ngày
         * không có bản ghi nghĩa là *"không làm, không tiền"*; với nhóm lương tháng nó
         * nghĩa là *"chưa ai xác nhận gì"*. Suy ra thì mọi kế toán và bảo vệ **mất sạch
         * lương** ngay hôm bật tính năng, và số `0` trông y hệt một số đã tính đúng.
         */
        apiFetch<OrgAbsence[]>(`/member-absences?from=${span.start}&to=${span.end}`),
        // Chỉ để đặt TÊN công trình lên đầu phiếu (REQ-1.1); việc lọc không cần danh
        // sách này. (Tới 2026-08-03 lời gọi này nằm sau cờ `orgV2Enabled()`, cờ đã xoá.)
        apiFetch<OrgWorkplace[]>('/workplaces?scope=org'),
      ]),
  )

  /*
   * REQ-5 — lọc công trình **sau khi fetch**: backend không có bộ lọc theo công trình.
   * Ba trạng thái, giữ **nguyên** ngữ nghĩa của `/overview` và CSV: `undefined` = tất cả ·
   * `null` = chưa gán · id = đúng công trình đó.
   */
  const selectedWorkplace =
    rawWorkplace === undefined ? undefined : rawWorkplace === 'none' ? null : rawWorkplace
  const visibleEntries = filterEntriesByWorkplace(entries, selectedWorkplace)

  /*
   * Nhóm **lương tháng cố định** (O17) bị loại khỏi tổng: thu nhập thật của họ là
   * `lương cơ bản − ngày vắng`, do `monthlySalaryIncome()` sở hữu. Cộng thêm thu nhập
   * suy từ bản ghi công là **trả lương hai lần**, và không có gì kêu vì cả hai con số
   * đều đúng theo công thức của nó.
   */
  const monthlyIds = members.filter((m) => m.salary_model === 'MONTHLY').map((m) => m.id)

  /*
   * O22 — nhóm lương GIỜ cũng bị loại (`nonPieceRateMemberIds` — MỘT hàm với
   * `/overview` + CSV): tiền của họ là `giờ × đơn giá giờ`, tính sẵn ở đây rồi đưa
   * xuống tài liệu. `income: null` = không thấy đơn giá ⇒ in `—`.
   */
  const ot = orgOvertimeConfig(membership)
  const hourlyData = new Map<
    string,
    { totalHours: number; hoursByDay: Map<string, number>; income: number | null }
  >()
  for (const member of members) {
    if (member.salary_model !== 'HOURLY') continue
    const { totalHours, hoursByDay, weightedByDay } = hourlyMemberHours(visibleEntries, member, span)
    const income =
      showMoney && typeof member.hourly_rate === 'number'
        ? hourlyIncome({
            entries: [...hoursByDay].map(([date, hours]) => ({ date, hours, weighted_hours: weightedByDay.get(date) })),
            hourlyRate: member.hourly_rate,
            otThresholdHours: ot.thresholdHours,
            otMultiplier: ot.multiplier,
            rateScheme: ot.rateScheme,
          })
        : null
    hourlyData.set(member.id, { totalHours, hoursByDay, income })
  }

  const matrix = buildTimesheetMatrix(visibleEntries, orgWorkTypes, members, span, {
    withMoney: showMoney,
    memberRates,
    excludeFromTotalsMemberIds: nonPieceRateMemberIds(members),
  })

  /*
   * `Set`/`Map` chứ không `.find()` trong vòng lặp render: bảng có thể ~50 hàng × 31 ngày,
   * nên một phép tìm tuyến tính trong ô sẽ thành O(n × m). Cùng khuôn `OrgTimesheetMatrix`.
   */
  const monthlyIdSet = new Set(monthlyIds)
  // 0.6 / REQ-2 — hàng vắng bị bản ghi công thay thế không in "V".
  const absentDaysByMember = new Map(
    [...groupAbsencesByMember(absences)].map(([id, list]) => [
      id,
      new Set(list.filter(isDeductible).map((a) => a.date)),
    ]),
  )

  /*
   * Tên bộ lọc công trình, resolve **ở trang** chứ không trong tài liệu: tài liệu chỉ nhận
   * một chuỗi đã sẵn sàng in, nó không tra danh sách công trình. `undefined` = không lọc
   * ⇒ dòng đó vắng hẳn khỏi đầu phiếu (REQ-1.1).
   *
   * ⚪ `orgWorkplace.filterUnassigned` là đúng chuỗi mà **ô lọc** ở `/overview` dùng cho
   * nhóm "chưa gán", nên đầu phiếu gọi bộ lọc đang áp bằng cùng cái tên người dùng vừa
   * bấm. (`csvTimesheet.workplaceNone` cùng nội dung nhưng thuộc bề mặt CSV.)
   */
  const workplaceLabel =
    selectedWorkplace === undefined
      ? undefined
      : selectedWorkplace === null
        ? tWorkplace('filterUnassigned')
        : (workplaces.find((w) => w.id === selectedWorkplace)?.name ?? selectedWorkplace)

  /*
   * URL của trạng thái **đối nghịch** cho công tắc ẩn tiền (W6) — dựng ở server để thanh
   * tuỳ chọn không phải đọc `useSearchParams`, và để `anchor`/`workplace` đang áp **không
   * bị rơi** khi bật/tắt tiền: rơi một trong hai là người dùng đang xem tháng 7 bấm công
   * tắc rồi âm thầm nhảy về tháng 8.
   */
  const toggleParams = new URLSearchParams()
  if (rawAnchor) toggleParams.set('anchor', rawAnchor)
  if (rawWorkplace) toggleParams.set('workplace', rawWorkplace)
  if (showMoney) toggleParams.set('money', 'off')
  const toggleQuery = toggleParams.toString()

  /*
   * Trang **chỉ** lo dữ liệu + quyền; mọi thứ lên giấy nằm trong `OrgTimesheetDoc` (W4)
   * và luật in nằm trong `OrgTimesheetDoc.module.css` (W5).
   *
   * ⚠️ Đừng render thêm bảng nào ở đây: hai bảng cho cùng một kỳ trên cùng tờ giấy là
   * lỗi không ai phát hiện trước khi đã tốn một tờ giấy.
   */
  return (
    <OrgTimesheetDoc
      locale={locale}
      orgName={membership.organization.name}
      span={span}
      matrix={matrix}
      showMoney={showMoney}
      workplaceLabel={workplaceLabel}
      monthlyIds={monthlyIdSet}
      hourlyData={hourlyData}
      absentDaysByMember={absentDaysByMember}
      bar={
        <PrintOptionsBar
          printLabel={t('printButton')}
          toggleLabel={t('moneyToggle')}
          lockedLabel={t('moneyLockedForManager')}
          moneyHidden={!showMoney}
          /*
           * 🔴 Khoá theo **`!canSeeFullDoc`**, không theo `!showMoney`: Chủ đang xem bản
           * ẩn tiền cũng có `showMoney === false`, nhưng họ **bật lại được**. Lẫn hai thứ
           * này là khoá luôn công tắc của Chủ ngay khi họ tắt tiền một lần — và họ không
           * có đường quay lại nào ngoài sửa URL bằng tay.
           */
          locked={!canSeeFullDoc}
          toggleHref={toggleQuery ? `/overview/print?${toggleQuery}` : '/overview/print'}
        />
      }
    />
  )
}
