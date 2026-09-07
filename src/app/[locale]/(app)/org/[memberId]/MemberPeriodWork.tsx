import { getTranslations } from 'next-intl/server'
import { canSeeMoney, isMonthlySalary, type OrgMember, type OrgRole } from '@/lib/org'
import type { OrgWorkType } from '@/lib/org-catalog'
import type { OrgWorkplaceRate } from '@/lib/org-rates'
import {
  buildEntryRows,
  formatIsoDate,
  type OrgEntry,
  type OrgEntryStatus,
} from '@/lib/org-timesheet'
import type { DateSpan } from '@/lib/stats'
import s from './profile.module.css'

/**
 * **Khối công trong kỳ** của hồ sơ nhân sự — REQ-3.
 *
 * ## Dùng `buildEntryRows()`, ⛔ KHÔNG `buildTimesheetMatrix()`
 *
 * Ma trận cho **một** người là **một hàng** — 31 cột cho một hàng là cách khó nhất để
 * đọc dữ liệu của một người, và toàn bộ trục "người" trở thành trang trí.
 * `buildEntryRows` được viết ra **chính vì** lý do đó (xem docstring của nó), và nó đã
 * có test — nên khối này **không thêm một phép tính nào**.
 *
 * ## `span` tới từ page, khối này KHÔNG tự tính kỳ
 *
 * Ba khối tự tính kỳ là ba cơ hội lệch nhau, và người đọc sẽ tin cả ba.
 */
export async function MemberPeriodWork({
  locale,
  role,
  span,
  member,
  entries,
  workTypes,
  memberRates,
}: {
  locale: string
  /** Vai của **người đang xem**, không phải của `member`. */
  role: OrgRole
  span: DateSpan
  member: OrgMember
  /** Đã lọc còn bản ghi của `member` ở page (`/entries?scope=org` không lọc theo người). */
  entries: OrgEntry[]
  workTypes: OrgWorkType[]
  /**
   * Đơn giá riêng theo người — tầng 3 của `resolve_rate`. Thiếu nó thì cột thu nhập
   * tính bằng **đơn giá chung**, tức sai với đúng người đang có đơn giá riêng.
   */
  memberRates: OrgWorkplaceRate[]
}) {
  const t = await getTranslations({ locale, namespace: 'orgMemberProfile' })
  const tOrg = await getTranslations({ locale, namespace: 'org' })

  /*
   * 🔴 **Nhóm lương tháng: cột thu nhập KHÔNG hiện ở bảng công.**
   *
   * Không phải để gọn: tiền của họ là `lương cơ bản − ngày vắng` (khối tiền, qua
   * `monthlySalaryIncome()`), **không** đến từ bản ghi công. In một cột "thu nhập" cạnh
   * từng ngày công của họ là hiện **con số thứ hai cho cùng một kỳ** — và cộng nhẩm cột
   * đó sẽ ra một tổng không khớp khối tiền ngay bên dưới, đúng lúc hai bên đang đối soát.
   *
   * Bản ghi công của họ **vẫn hiện** (nó là bằng chứng họ đã làm gì); chỉ **quy đổi tiền**
   * là không.
   */
  const withMoney = canSeeMoney(role) && !isMonthlySalary(member)

  const { rows, totals } = buildEntryRows(entries, workTypes, span, { withMoney, memberRates })

  const decimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 })
  const money = new Intl.NumberFormat(locale)

  /*
   * 🔴 Khoá LITERAL, không `tOrg(`myEntriesStatus${x}`)` — `check-messages` dò bằng regex
   * nên template literal là vô hình với nó, và next-intl lỗi **lúc chạy**.
   */
  const statusLabel = (status: OrgEntryStatus): string => {
    switch (status) {
      case 'pending':
        return tOrg('myEntriesStatusPending')
      case 'rejected':
        return tOrg('myEntriesStatusRejected')
      case 'approved':
        return tOrg('myEntriesStatusApproved')
    }
  }

  return (
    <section className={s.section}>
      <h2 className={s.sectionTitle}>{t('workTitle')}</h2>

      {rows.length === 0 ? (
        /*
         * ⚠️ *"chưa có bản ghi công trong kỳ"* — ⛔ **không** hiện `0`. `0 công` nghĩa là
         * *"đã tính và ra không"*, khác hẳn *"chưa có gì để tính"*. Đây đúng là bẫy
         * `0`-vs-không-có mà cả dự án đang tránh.
         */
        <p className={s.empty}>{t('workEmpty')}</p>
      ) : (
        <>
          <div className={s.tableWrap}>
            <table className={s.table}>
              <thead>
                <tr>
                  <th scope="col">{tOrg('myEntriesColDate')}</th>
                  <th scope="col">{tOrg('myEntriesColWorkType')}</th>
                  <th scope="col" className={s.numHead}>
                    {tOrg('myEntriesColHours')}
                  </th>
                  <th scope="col" className={s.numHead}>
                    {tOrg('myEntriesColUnits')}
                  </th>
                  {withMoney ? (
                    <th scope="col" className={s.numHead}>
                      {tOrg('myEntriesColIncome')}
                    </th>
                  ) : null}
                  <th scope="col">{tOrg('myEntriesColStatus')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <th scope="row" className={s.dateCell}>
                      {formatIsoDate(row.date, locale)}
                    </th>
                    <td data-label={tOrg('myEntriesColWorkType')}>
                      {/* Loại công đã xoá mềm: `?scope=org` không trả nó nữa, nhưng bản
                          ghi cũ vẫn trỏ tới. Ô trống ở đây đọc thành "không có loại
                          công", mà sự thật là "không tra được tên". */}
                      {row.workTypeName ?? (
                        <span className={s.gone}>{tOrg('myEntriesUnknownWorkType')}</span>
                      )}
                    </td>
                    <td className={s.num} data-label={tOrg('myEntriesColHours')}>
                      {decimal.format(row.hours)}
                    </td>
                    <td className={s.num} data-label={tOrg('myEntriesColUnits')}>
                      {/* `?` = có bản ghi nhưng không quy đổi được — **không** phải `0`. */}
                      {row.workUnits === undefined ? '?' : decimal.format(row.workUnits)}
                    </td>
                    {withMoney ? (
                      <td className={s.num} data-label={tOrg('myEntriesColIncome')}>
                        {row.income === undefined ? '?' : money.format(Math.round(row.income))}
                      </td>
                    ) : null}
                    <td data-label={tOrg('myEntriesColStatus')}>
                      <span className={row.status === 'approved' ? s.statusOk : s.statusWarn}>
                        {statusLabel(row.status)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row" colSpan={2}>
                    {tOrg('myEntriesTotal')}
                  </th>
                  {/* Tổng **giờ** cố ý để trống: con số người ta đối soát là công quy đổi
                      và tiền, còn một cột tổng thừa làm hai cột tổng thật khó thấy hơn.
                      Cùng cách `OrgMyEntriesList` làm. */}
                  <td />
                  <td className={s.num} data-label={tOrg('myEntriesColUnits')}>
                    {totals.workUnits === undefined ? '' : decimal.format(totals.workUnits)}
                  </td>
                  {withMoney ? (
                    <td className={s.num} data-label={tOrg('myEntriesColIncome')}>
                      {totals.income === undefined
                        ? totals.unpricedCount > 0
                          ? '?'
                          : ''
                        : money.format(Math.round(totals.income))}
                    </td>
                  ) : null}
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>

          {totals.unconvertibleCount + totals.unpricedCount > 0 ? (
            <p className={s.note}>{tOrg('timesheetIncomplete')}</p>
          ) : null}
        </>
      )}
    </section>
  )
}
