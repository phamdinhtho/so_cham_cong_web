import { getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'
import {
  PRINT_CHUNK_DAYS,
  UNKNOWN_MEMBER_ROW_ID,
  chunkMatrixDays,
  dayColumnTotals,
  dayHeadLabel,
  formatIsoDate,
  type TimesheetMatrix,
} from '@/lib/org-timesheet'
import type { DateSpan } from '@/lib/stats'
import s from './OrgTimesheetDoc.module.css'

/**
 * **Cái lên giấy** — `specs/org_signable_timesheet/` (O14), W4.
 *
 * Bốn khối, đúng thứ tự của REQ-1: **đầu phiếu → ma trận theo khối → tổng → chỗ ký**.
 *
 * Server Component `async` (dùng `getTranslations`, không `useTranslations`) — nó không
 * có tương tác nào; thanh tuỳ chọn in mới cần client (W6).
 *
 * ## 🔴 Vì sao chia bảng thành khối thay vì thu nhỏ chữ (REQ-3.1)
 *
 * A4 ngang trừ lề còn ~277mm; 31 cột ngày cộng 4 cột chữ ⇒ ~6.5mm/cột. Ép chữ xuống cỡ
 * đó là **in ra một tờ giấy không đọc được** — vẫn "đủ mọi ngày" theo nghĩa kỹ thuật
 * nhưng vô dụng theo nghĩa chứng từ. `chunkMatrixDays` (W1) chia trục ngày thành khối
 * ≤ `PRINT_CHUNK_DAYS`, mỗi khối một bảng.
 *
 * ## 🔴 Tổng toàn kỳ chỉ ở KHỐI CUỐI
 *
 * Lặp tổng kỳ ở mọi khối sẽ khiến người đọc tưởng **tổng phụ là tổng kỳ** — và họ sẽ ký
 * vào tờ giấy đó. Nên cột `Tổng công`/`Thu nhập` (số **của cả kỳ**, theo từng người) và
 * dòng `Tổng cộng` chỉ xuất hiện một lần, ở bảng cuối.
 *
 * ## 🔴 Tiền đọc từ `matrix` GỐC, không từ khối
 *
 * `TimesheetCell` không lưu tiền theo ngày, nên tổng phụ tiền của một khối là số **không
 * suy ra được** — `chunkMatrixDays` cố ý để `chunk.totals.income` **luôn vắng** (xem ghi
 * chú đóng W1 trong `tasks.md`). Vì vậy mọi số tiền ở đây lấy từ `matrix.rows` /
 * `matrix.totals`, và chỉ in ở khối cuối.
 */
export async function OrgTimesheetDoc({
  locale,
  orgName,
  span,
  matrix,
  showMoney,
  workplaceLabel,
  monthlyIds,
  hourlyData,
  absentDaysByMember,
  bar,
}: {
  locale: string
  orgName: string
  span: DateSpan
  matrix: TimesheetMatrix
  /** `false` ⇒ tài liệu **không có** cột tiền nào và tự nói ra điều đó (REQ-2, REQ-2.1). */
  showMoney: boolean
  /**
   * Tên bộ lọc công trình đang áp, `undefined` = **không lọc** ⇒ dòng đó vắng hẳn khỏi
   * đầu phiếu (REQ-1.1). Trang đã resolve sẵn (kể cả nhóm "chưa gán") — tài liệu không
   * tự tra danh sách công trình.
   */
  workplaceLabel: string | undefined
  /** `row.id` của nhóm **lương tháng cố định** (O17) — REQ-6. */
  monthlyIds: ReadonlySet<string>
  /**
   * O22 — số của nhóm **lương giờ**, trang tính sẵn (cùng `hourlyMemberHours` +
   * `hourlyIncome` với `/overview`): giờ theo ngày, tổng giờ kỳ, và tiền
   * (`null` = không thấy đơn giá ⇒ in `—`, không phải `0`). Vắng ⇒ không ai lương giờ.
   */
  hourlyData?: ReadonlyMap<
    string,
    { totalHours: number; hoursByDay: ReadonlyMap<string, number>; income: number | null }
  >
  /** `row.id` → những ngày được đánh vắng tường minh (`member_absences`). */
  absentDaysByMember: ReadonlyMap<string, ReadonlySet<string>>
  /**
   * Thanh tuỳ chọn in (W6). Nhận qua prop thay vì để trang tự đặt cạnh tài liệu, vì luật
   * ẩn nó khi in (`.bar { display: none }`) nằm trong module CSS **của file này** — một
   * chỗ giữ toàn bộ luật in. Trang import module đó nữa là hai chỗ cùng khai một tờ giấy.
   */
  bar?: ReactNode
}) {
  const t = await getTranslations({ locale, namespace: 'orgTimesheetDoc' })
  /*
   * ⚪ Hai dấu quy ước lấy từ `csvTimesheet` thay vì khai bản thứ ba: `absentMark`
   * (vi `V` / en `A`) và `unconvertibleMark` (`?`). Bản in và CSV là **hai bản xuất của
   * cùng một bảng công** — chúng phải dùng cùng một quy ước, và `/overview` hardcode
   * `'V'`/`'?'` đã là bản thứ hai rồi.
   */
  const tCsv = await getTranslations({ locale, namespace: 'csvTimesheet' })

  const decimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 })
  const money = new Intl.NumberFormat(locale)

  const chunks = chunkMatrixDays(matrix, PRINT_CHUNK_DAYS)
  /** Kỳ nằm gọn một khối ⇒ khối đó **là** cả kỳ, nên không có "tổng phụ" nào để nói. */
  const singleChunk = chunks.length === 1

  /** Số của cả kỳ theo từng người — chỉ in ở khối cuối. */
  const periodRowById = new Map(matrix.rows.map((row) => [row.id, row.total]))

  const memberLabel = (id: string, name: string | null) =>
    id === UNKNOWN_MEMBER_ROW_ID ? tCsv('unknownMember') : (name ?? '')

  return (
    <article className={s.doc}>
      {bar === undefined ? null : <div className={s.bar}>{bar}</div>}
      {/* ── 1. Đầu phiếu — REQ-1.1 ─────────────────────────────────────────── */}
      <header className={s.head}>
        <p className={s.org}>{orgName}</p>
        <h1 className={s.title}>{t('docTitle')}</h1>
        <p className={s.meta}>
          {t('period', {
            start: formatIsoDate(span.start, locale),
            end: formatIsoDate(span.end, locale),
          })}
        </p>
        {/* Chỉ khi ĐANG lọc: tờ giấy nói về cả tổ chức là trạng thái mặc định, không
            phải một bộ lọc cần khai báo. */}
        {workplaceLabel === undefined ? null : (
          <p className={s.meta}>{t('workplace', { name: workplaceLabel })}</p>
        )}
        {/* REQ-2.1 — bản ẩn tiền phải NÓI RA. Để trống không giải thích thì người nhận
            đọc thành "tổ chức trả 0 đồng". */}
        {showMoney ? null : <p className={s.noMoney}>{t('noMoneyNotice')}</p>}
      </header>

      {/* ── 2 + 3. Ma trận theo khối, kèm tổng — REQ-1, REQ-3.1, REQ-6, REQ-7 ── */}

      {/*
        🔴 **REQ Empty — hai ca rỗng KHÁC nhau, và cả hai đều phải nói ra bằng chữ.**

        1. `chunks.length === 0` — trục **ngày** rỗng (`anchor` bịa ra một kỳ ngược đầu).
           `chunkMatrixDays` trả `[]`, nên nếu chỉ `.map()` thì ra **trang trắng**.
        2. `entryCount === 0` — kỳ **có** ngày nhưng **không ai chấm gì**. Đây là ca thật:
           bảng vẫn in ra đủ 31 cột ngày, chỉ toàn ô trắng. Không nói ra thì người đọc
           **không phân biệt được** *"không ai làm"* với *"dữ liệu bị thiếu"* — mà họ đang
           sắp ký vào tờ giấy đó.

        ⚠️ Ca 2 do smoke bắt được (2026-08-03), không phải do đọc lại code: bản đầu chỉ
        kiểm ca 1, nên `emptyPeriod` gần như là chuỗi chết.

        📌 Vẫn **giữ nguyên bảng** ở ca 2 (khác `/overview`, nơi bảng bị thay bằng một câu):
        trên giấy, cái grid đủ ngày **là** bằng chứng rằng mọi ngày đã được xét — câu chữ
        chỉ giải thích nó.
      */}
      {chunks.length === 0 || matrix.totals.entryCount === 0 ? (
        <p className={s.empty}>{t('emptyPeriod')}</p>
      ) : null}

      {chunks.length === 0
        ? null
        : chunks.map((chunk, chunkIndex) => {
            const isLast = chunkIndex === chunks.length - 1
            const chunkDayTotals = dayColumnTotals(chunk)

            return (
              <table className={s.table} key={chunk.days[0] ?? chunkIndex}>
                {/* `<thead>` lặp lại ở đầu mỗi trang khi in — luật đó ở W5
                  (`thead { display: table-header-group }`), không khai ở đây. */}
                <thead>
                  <tr>
                    <th className={s.colMember} scope="col">
                      {t('colMember')}
                    </th>
                    <th className={s.colModel} scope="col">
                      {t('colSalaryModel')}
                    </th>
                    {chunk.days.map((day) => (
                      <th key={day} scope="col">
                        {dayHeadLabel(day, span)}
                      </th>
                    ))}
                    {/* Kỳ một khối: cột "tổng phụ" trùng đúng "tổng kỳ" ⇒ in cả hai là in
                      cùng một con số hai lần, người đọc sẽ đi tìm chỗ chúng khác nhau. */}
                    {singleChunk ? null : (
                      <th className={s.colTotal} scope="col">
                        {t('rowChunkSubtotal')}
                      </th>
                    )}
                    {isLast ? (
                      <th className={s.colTotal} scope="col">
                        {t('colTotal')}
                      </th>
                    ) : null}
                    {isLast && showMoney ? (
                      <th className={s.colMoney} scope="col">
                        {t('colIncome')}
                      </th>
                    ) : null}
                  </tr>
                </thead>

                <tbody>
                  {chunk.rows.map((row) => {
                    /*
                     * 🔴 REQ-6 — nhóm lương tháng: thu nhập của họ **không đến từ bảng
                     * này** (nó là `lương cơ bản − ngày vắng`, do `monthlySalaryIncome()`
                     * sở hữu ở `/reconcile` + `/slip`). Một con số ở đây là con số **thứ
                     * hai** cho cùng một người, cùng một kỳ.
                     *
                     * Ô ngày cũng khác nghĩa: với nhóm này, thông tin của một ngày không
                     * phải *"làm bao nhiêu"* mà là *"có vắng không"* — cùng luật với
                     * `/overview` và CSV.
                     */
                    const monthly = monthlyIds.has(row.id)
                    /*
                     * O22 — nhóm lương GIỜ: ô ngày là GIỜ THÔ, tổng là "X giờ", tiền từ
                     * `hourlyIncome` (trang tính sẵn) — cùng luật với `/overview` + CSV.
                     * Đây là tờ giấy sắp ký: in công quy đổi × đơn giá loại công cho họ
                     * là in SAI TIỀN.
                     */
                    const hourlyRow = hourlyData?.get(row.id)
                    const absentDays = monthly ? absentDaysByMember.get(row.id) : undefined
                    const periodTotal = periodRowById.get(row.id)
                    const chunkHours = hourlyRow
                      ? chunk.days.reduce(
                          (sum, day) => sum + (hourlyRow.hoursByDay.get(day) ?? 0),
                          0,
                        )
                      : 0

                    return (
                      <tr key={row.id}>
                        <th className={s.rowHead} scope="row">
                          {memberLabel(row.id, row.memberName)}
                        </th>
                        <td>
                          {monthly ? (
                            <span className={s.monthly}>{tCsv('salaryModelMonthly')}</span>
                          ) : hourlyRow ? (
                            <span className={s.monthly}>{tCsv('salaryModelHourly')}</span>
                          ) : (
                            ''
                          )}
                        </td>

                        {row.cells.map((cell, index) => {
                          const day = chunk.days[index]
                          if (monthly) {
                            return (
                              <td key={day}>{absentDays?.has(day) ? tCsv('absentMark') : ''}</td>
                            )
                          }
                          if (hourlyRow) {
                            const dayHours = hourlyRow.hoursByDay.get(day)
                            return (
                              <td key={day}>
                                {cell === null
                                  ? ''
                                  : dayHours === undefined
                                    ? tCsv('unconvertibleMark')
                                    : decimal.format(dayHours)}
                              </td>
                            )
                          }
                          return (
                            <td key={day}>
                              {/* Ba trạng thái, và `0` KHÁC cả hai cái còn lại: không có
                                bản ghi ⇒ trống · có bản ghi mà không quy đổi được ⇒ `?`
                                · quy đổi được ⇒ số (kể cả `0` khi hệ số 0). */}
                              {cell === null
                                ? ''
                                : cell.workUnits === undefined
                                  ? tCsv('unconvertibleMark')
                                  : decimal.format(cell.workUnits)}
                            </td>
                          )
                        })}

                        {singleChunk ? null : (
                          <td>
                            {monthly
                              ? t('notApplicable')
                              : hourlyRow
                                ? chunkHours === 0
                                  ? ''
                                  : tCsv('hoursUnit', { n: decimal.format(chunkHours) })
                                : row.total.workUnits === undefined
                                  ? ''
                                  : decimal.format(row.total.workUnits)}
                          </td>
                        )}

                        {isLast ? (
                          <td>
                            {monthly
                              ? t('notApplicable')
                              : hourlyRow
                                ? hourlyRow.totalHours === 0
                                  ? ''
                                  : tCsv('hoursUnit', { n: decimal.format(hourlyRow.totalHours) })
                                : periodTotal?.workUnits === undefined
                                  ? ''
                                  : decimal.format(periodTotal.workUnits)}
                          </td>
                        ) : null}

                        {isLast && showMoney ? (
                          <td>
                            {monthly
                              ? t('notApplicable')
                              : hourlyRow
                                ? hourlyRow.income === null
                                  ? t('notApplicable')
                                  : money.format(Math.round(hourlyRow.income))
                                : periodTotal?.income === undefined
                                  ? // Quy đổi được công nhưng thiếu đơn giá ⇒ `?`: tổng nhỏ
                                    // hơn sự thật, và phải thấy được điều đó trên giấy.
                                    (periodTotal?.unpricedCount ?? 0) > 0
                                    ? tCsv('unconvertibleMark')
                                    : ''
                                  : money.format(Math.round(periodTotal.income))}
                          </td>
                        ) : null}
                      </tr>
                    )
                  })}
                </tbody>

                <tfoot>
                  <tr className={s.footRow}>
                    <th scope="row" colSpan={2}>
                      {t('rowDayTotal')}
                    </th>
                    {chunkDayTotals.map((total, index) => (
                      // `undefined` ≠ `0`: ngày không ai chấm ⇒ ô **trống**. `0` ở đó đọc
                      // thành "cả đội làm 0 công" thay vì "không có gì để cộng".
                      <td key={chunk.days[index]}>
                        {total === undefined ? '' : decimal.format(total)}
                      </td>
                    ))}
                    {singleChunk ? null : (
                      <td>
                        {chunk.totals.workUnits === undefined
                          ? ''
                          : decimal.format(chunk.totals.workUnits)}
                      </td>
                    )}
                    {isLast ? <td /> : null}
                    {isLast && showMoney ? <td /> : null}
                  </tr>

                  {isLast ? (
                    <tr className={s.footRow}>
                      <th scope="row" colSpan={2}>
                        {t('rowGrandTotal')}
                      </th>
                      {chunk.days.map((day) => (
                        <td key={day} />
                      ))}
                      {singleChunk ? null : <td />}
                      <td>
                        {matrix.totals.workUnits === undefined
                          ? ''
                          : decimal.format(matrix.totals.workUnits)}
                      </td>
                      {showMoney ? (
                        <td>
                          {matrix.totals.income === undefined
                            ? ''
                            : money.format(Math.round(matrix.totals.income))}
                        </td>
                      ) : null}
                    </tr>
                  ) : null}
                </tfoot>
              </table>
            )
          })}

      {/* ── 4. Chỗ ký — REQ-1.2 ────────────────────────────────────────────
          Nhãn **trung tính** (chốt OQ-3): dùng được cho cả ca phát cho thợ và ca gửi chủ
          đầu tư. Đây là chữ nằm trên chứng từ — đổi về sau nghĩa là hai tờ giấy cùng một
          tổ chức gọi hai bên bằng hai cách.

          ⚠️ Khoảng trắng để ký tay là **luật in**, thuộc W5 (`.sign`): nó cần chiều cao
          tối thiểu và `break-inside: avoid` để không rơi sang trang trắng. Ở đây chỉ có
          cấu trúc. */}
      <section className={s.sign}>
        {[t('signGiver'), t('signReceiver')].map((role) => (
          <div className={s.signBox} key={role}>
            <p className={s.signRole}>{role}</p>
            <p className={s.signDate}>{t('signDateLine')}</p>
            {/* Khoảng trắng ký tay (REQ-1.2) + đường kẻ để đặt bút. */}
            <div className={s.signSpace} />
            <div className={s.signLine} />
          </div>
        ))}
      </section>
    </article>
  )
}
