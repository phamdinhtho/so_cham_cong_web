import { getTranslations } from 'next-intl/server'
import { Link } from '@/i18n/navigation'
import { canSeeMoney, type OrgMember, type OrgRole } from '@/lib/org'
import type { OrgWorkType } from '@/lib/org-catalog'
import {
  buildTimesheetMatrix,
  dayHeadLabel,
  formatIsoDate,
  UNKNOWN_MEMBER_ROW_ID,
  type OrgEntry,
} from '@/lib/org-timesheet'
import type { OrgWorkplaceRate } from '@/lib/org-rates'
import type { DateSpan } from '@/lib/stats'
import s from './OrgTimesheetMatrix.module.css'

/**
 * **Bảng công tổ chức** — ma trận người × ngày (`specs/org_entries/` REQ-9).
 *
 * Là **Server Component** (không `'use client'`): bảng này **chỉ đọc và hiện**,
 * không có tương tác nào. Là Client Component thì phải đẩy toàn bộ bản ghi công qua
 * ranh giới serialize mà không được gì. Chấm công / sửa ô / duyệt công đều **không**
 * thuộc spec này.
 *
 * ## Ba trạng thái rỗng, và vì sao chúng khác nhau (REQ-9.1)
 *
 * | Tình huống | Hiện gì |
 * |---|---|
 * | Chưa khai loại công cấp tổ chức | nói rõ **phải tạo loại công trước** + link `/settings` |
 * | Có loại công nhưng chưa bản ghi nào | *"chưa có bản ghi công nào trong kỳ này"* |
 * | Có nhân sự nhưng người đó không chấm | hàng vẫn hiện, ô **trống** |
 *
 * 🔴 **Không bao giờ hiện `0` cho "chưa có dữ liệu"** — nguyên tắc `OrgOverview` đã
 * dựng: *"một ô 'Công tháng này: 0' trông như một sự thật đã đo được, và Chủ sẽ
 * tưởng nhân viên không chấm công."* Ô trống nói *"không có dữ liệu"*; `0` nói *"đã
 * đo và bằng không"*.
 *
 * Trạng thái thứ nhất đứng **trước** trạng thái thứ hai vì nó là trạng thái **thật
 * lúc ship**: tổ chức chưa khai loại công thì **không thể** có bản ghi công nào, và
 * nói *"chưa có bản ghi"* trong trường hợp đó là đúng nhưng **vô ích** — người dùng
 * không biết phải làm gì.
 *
 * ## Cột tiền — REQ-9.2
 *
 * `canSeeMoney(role)` từ `lib/org.ts`, **không** viết điều kiện vai trò mới ở đây.
 * Với `MANAGER` thì **cả cột không được render** — không phải render `0`: `unit_rate`
 * bị `strip_money` **xoá hẳn key**, và `0` là đơn giá **hợp lệ** (làm không lương),
 * nên `?? 0` là **nói sai số** rồi đem con số sai đó đi cộng.
 *
 * ⚪ Web **không** dựng tầng phân quyền thứ hai: ai thấy bản ghi của ai do backend
 * quyết (REQ-2 → REQ-2.3). Ở đây chỉ là **bố cục**.
 */
export async function OrgTimesheetMatrix({
  locale,
  role,
  span,
  entries,
  workTypes,
  members,
  memberRates,
}: {
  locale: string
  /** Vai trò của **người đang xem** — chỉ dùng để quyết định có cột tiền hay không. */
  role: OrgRole
  /** Kỳ đang xem = **tháng dương lịch** (không phải `pay_period_end_day` của người xem). */
  span: DateSpan
  entries: OrgEntry[]
  workTypes: OrgWorkType[]
  members: OrgMember[]
  /**
   * Đơn giá riêng theo người (`GET /workplace-rates?scope=org`) — xem
   * `BuildTimesheetOptions.memberRates`. Thiếu nó thì cột thu nhập tính bằng **đơn
   * giá chung**, tức sai với tổ chức đã khai đơn giá riêng.
   */
  memberRates?: OrgWorkplaceRate[]
}) {
  const t = await getTranslations({ locale, namespace: 'org' })
  const withMoney = canSeeMoney(role)
  const matrix = buildTimesheetMatrix(entries, workTypes, members, span, {
    withMoney,
    memberRates,
  })

  const decimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 })
  const money = new Intl.NumberFormat(locale)
  const period = t('timesheetPeriod', {
    from: formatIsoDate(span.start, locale),
    to: formatIsoDate(span.end, locale),
  })

  /**
   * Ô công: 3 kết quả khác nhau, 3 cách hiện khác nhau.
   *
   * - không có bản ghi → **rỗng** (không `0`, xem REQ-9.1)
   * - có bản ghi nhưng không quy đổi được → `?`, giải thích ở `timesheetIncomplete`
   * - quy đổi được → số công
   */
  const cellText = (workUnits: number | undefined, hasEntry: boolean) => {
    if (!hasEntry) return ''
    return workUnits === undefined ? '?' : decimal.format(workUnits)
  }

  return (
    <section className={s.wrap}>
      <header className={s.head}>
        <h2>{t('timesheetTitle')}</h2>
        <p className={s.period}>{period}</p>
      </header>

      {workTypes.length === 0 ? (
        <p className={s.empty}>
          {t.rich('timesheetNoWorkTypes', {
            link: (chunks) => (
              // `Link` của `@/i18n/navigation`, KHÔNG `next/link` — bản `next/*`
              // không giữ prefix locale, nên người đang xem `/en/...` sẽ bị đá về vi.
              <Link className={s.link} href="/settings">
                {chunks}
              </Link>
            ),
          })}
        </p>
      ) : matrix.totals.entryCount === 0 ? (
        <p className={s.empty}>{t('timesheetEmpty')}</p>
      ) : (
        <>
          {/*
            Cuộn ngang TRONG khối của nó: 31 cột ngày không được đẩy cả trang trượt
            ngang. Cùng cách làm với `.tableWrap` của `OrgBulkImport.module.css` —
            tái dùng CÁCH LÀM, không tái dùng class (component khác).
          */}
          <div className={s.tableWrap}>
            <table className={s.table}>
              <thead>
                <tr>
                  <th scope="col" className={s.cornerHead}>
                    {t('timesheetColMember')}
                  </th>
                  {matrix.days.map((day) => (
                    // `title` = ngày đầy đủ. Vẫn giữ dù đầu cột đã có `dd/MM` khi kỳ
                    // vắt hai tháng (O13 REQ-3.2): tooltip là chỗ duy nhất có NĂM.
                    <th
                      scope="col"
                      key={day}
                      className={s.dayHead}
                      title={formatIsoDate(day, locale)}
                    >
                      {dayHeadLabel(day, span)}
                    </th>
                  ))}
                  <th scope="col" className={s.totalHead}>
                    {t('timesheetColTotal')}
                  </th>
                  {withMoney && (
                    <th scope="col" className={s.totalHead}>
                      {t('timesheetColIncome')}
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {matrix.rows.map((row) => (
                  <tr key={row.id}>
                    <th scope="row" className={s.rowHead}>
                      {row.id === UNKNOWN_MEMBER_ROW_ID ? (
                        <span className={s.unknown}>{t('timesheetUnknownMember')}</span>
                      ) : (
                        row.memberName
                      )}
                    </th>
                    {row.cells.map((cell, index) => (
                      <td key={matrix.days[index]} className={s.cell}>
                        {cellText(cell?.workUnits, cell !== null)}
                      </td>
                    ))}
                    <td className={s.total}>
                      {/* Người không có bản ghi nào: ô TRỐNG, không `0`. */}
                      {row.total.workUnits === undefined ? '' : decimal.format(row.total.workUnits)}
                    </td>
                    {withMoney && (
                      <td className={s.total}>
                        {row.total.income === undefined
                          ? row.total.unpricedCount > 0
                            ? '?'
                            : ''
                          : money.format(Math.round(row.total.income))}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row" className={s.rowHead}>
                    {t('timesheetColTotal')}
                  </th>
                  {/* Tổng theo từng ngày là của O5 — bảng này trả lời "ai bao nhiêu". */}
                  <td className={s.cell} colSpan={matrix.days.length} />
                  <td className={s.total}>
                    {matrix.totals.workUnits === undefined
                      ? ''
                      : decimal.format(matrix.totals.workUnits)}
                  </td>
                  {withMoney && (
                    <td className={s.total}>
                      {matrix.totals.income === undefined
                        ? matrix.totals.unpricedCount > 0
                          ? '?'
                          : ''
                        : money.format(Math.round(matrix.totals.income))}
                    </td>
                  )}
                </tr>
              </tfoot>
            </table>
          </div>

          {/*
            Nói ra chỗ KHÔNG cộng được, thay vì âm thầm cho ra một tổng nhỏ hơn sự
            thật. Bản ghi trỏ tới loại công đã bị xoá là chuyện có thật: `GET
            /work-types?scope=org` trả hàng đã **lưu trữ** nhưng không trả hàng đã
            **xoá mềm**, còn bản ghi công cũ thì vẫn trỏ tới chúng.
          */}
          {matrix.totals.unconvertibleCount + matrix.totals.unpricedCount > 0 && (
            <p className={s.note}>{t('timesheetIncomplete')}</p>
          )}
        </>
      )}

      {/*
        Manager cố ý KHÔNG thấy tiền ở bất kỳ đâu (O2/O11 REQ-8). Nói ra để họ không
        đi tìm một cột không tồn tại — im lặng ở đây đọc ra thành "web bị lỗi".
      */}
      {!withMoney && <p className={s.note}>{t('timesheetManagerNoMoney')}</p>}
    </section>
  )
}
