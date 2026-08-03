import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { Link } from '@/i18n/navigation'
import { apiFetch } from '@/lib/api'
import {
  canExport,
  orgPayPeriodEndDay,
  orgV2Enabled,
  type OrgMember,
  type OrgMembership,
} from '@/lib/org'
import type { OrgWorkType } from '@/lib/org-catalog'
import { canReadOrgRates, type OrgWorkplaceRate } from '@/lib/org-rates'
import {
  buildTimesheetMatrix,
  dayColumnTotals,
  dayHeadLabel,
  formatIsoDate,
  type OrgEntry,
} from '@/lib/org-timesheet'
import { filterEntriesByWorkplace, type OrgWorkplace } from '@/lib/org-workplaces'
import { requireSession } from '@/lib/require-session'
import { parseAnchor, resolveMonthSpan } from '@/lib/stats'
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

  const [members, entries, orgWorkTypes, memberRates, workplaces] = await requireSession(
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
        // Chỉ để đặt TÊN công trình lên đầu phiếu (REQ-1.1); việc lọc không cần danh
        // sách này. Sau cờ `orgV2Enabled()` như mọi lời gọi O12.
        orgV2Enabled()
          ? apiFetch<OrgWorkplace[]>('/workplaces?scope=org')
          : Promise.resolve([] as OrgWorkplace[]),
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

  const matrix = buildTimesheetMatrix(visibleEntries, orgWorkTypes, members, span, {
    withMoney: showMoney,
    memberRates,
    excludeFromTotalsMemberIds: monthlyIds,
  })
  const columnTotals = dayColumnTotals(matrix)

  const decimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 })
  const money0 = new Intl.NumberFormat(locale)

  const workplaceName =
    selectedWorkplace === undefined
      ? undefined
      : selectedWorkplace === null
        ? null
        : (workplaces.find((w) => w.id === selectedWorkplace)?.name ?? selectedWorkplace)

  /*
   * ⚠️ **Phần render dưới đây là bộ xương của W3, không phải tài liệu cuối.**
   *
   * `OrgTimesheetDoc.tsx` (**W4**) + `.module.css` (**W5**) là chỗ chứa cái lên giấy:
   * chia khối theo `chunkMatrixDays`, tổng phụ từng khối, hàng từng nhân sự, `—` + nhãn
   * mô hình cho nhóm lương tháng, và **chỗ ký hai bên**.
   *
   * 🔴 **W4 phải CHUYỂN khối này vào component, không thêm bảng thứ hai** — hai bảng
   * cho cùng một kỳ trên cùng tờ giấy là lỗi không ai phát hiện trước khi in.
   *
   * 📌 Lời gọi `/member-absences` **cố ý chưa có ở đây** (`design.web.md` kê 6, đây mới
   * 5): nó chỉ phục vụ dấu "vắng" của nhóm lương tháng, mà dấu đó do W4 render. Fetch
   * trước khi có ai đọc là thêm một lượt gọi API vào mọi lần mở trang để lấy dữ liệu
   * không dùng. W4 thêm lời gọi thứ 6 cùng lúc với chỗ đọc nó.
   */
  return (
    <div>
      <header>
        <h1>{t('docTitle')}</h1>
        <p>{membership.organization.name}</p>
        <p>
          {t('period', {
            start: formatIsoDate(span.start, locale),
            end: formatIsoDate(span.end, locale),
          })}
        </p>
        {/* Tên công trình chỉ lên đầu phiếu khi ĐANG lọc (REQ-1.1) — không lọc thì dòng
            này vắng hẳn, chứ không ghi "Tất cả": tờ giấy nói về cả tổ chức là trạng thái
            mặc định, không phải một bộ lọc cần khai báo.

            ⚪ `orgWorkplace.filterUnassigned` là đúng chuỗi mà **ô lọc** ở `/overview`
            dùng cho nhóm "chưa gán", nên đầu phiếu gọi bộ lọc đang áp bằng cùng cái tên
            người dùng vừa bấm. (`csvTimesheet.workplaceNone` cùng nội dung nhưng thuộc
            bề mặt CSV.) */}
        {selectedWorkplace !== undefined ? (
          <p>{t('workplace', { name: workplaceName ?? tWorkplace('filterUnassigned') })}</p>
        ) : null}
        {/* REQ-2.1 — bản ẩn tiền phải NÓI RA. Trống không giải thích sẽ đọc thành "tổ
            chức trả 0 đồng". */}
        {showMoney ? null : <p>{t('noMoneyNotice')}</p>}
      </header>

      <table>
        <thead>
          <tr>
            <th>{t('colMember')}</th>
            <th>{t('colSalaryModel')}</th>
            {matrix.days.map((day) => (
              <th key={day}>{dayHeadLabel(day, span)}</th>
            ))}
            <th>{t('colTotal')}</th>
            {/* Cột tiền **không tồn tại** khi ẩn — không render rồi để trống: một cột
                "Thu nhập" toàn ô rỗng đọc thành "chưa ai có thu nhập". */}
            {showMoney ? <th>{t('colIncome')}</th> : null}
          </tr>
        </thead>
        <tfoot>
          <tr>
            <th colSpan={2}>{t('rowDayTotal')}</th>
            {columnTotals.map((total, index) => (
              // `undefined` ≠ `0`: ngày không ai chấm ⇒ ô **trống**. `0` ở đó đọc thành
              // "cả đội làm 0 công" thay vì "không có gì để cộng".
              <td key={matrix.days[index]}>{total === undefined ? '' : decimal.format(total)}</td>
            ))}
            <td />
            {showMoney ? <td /> : null}
          </tr>
          <tr>
            <th colSpan={2}>{t('rowGrandTotal')}</th>
            {matrix.days.map((day) => (
              <td key={day} />
            ))}
            <td>
              {matrix.totals.workUnits === undefined ? '' : decimal.format(matrix.totals.workUnits)}
            </td>
            {showMoney ? (
              <td>
                {matrix.totals.income === undefined
                  ? ''
                  : money0.format(Math.round(matrix.totals.income))}
              </td>
            ) : null}
          </tr>
        </tfoot>
      </table>
    </div>
  )
}
