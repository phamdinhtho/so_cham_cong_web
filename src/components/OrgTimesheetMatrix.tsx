import { getTranslations } from 'next-intl/server'
import { Link } from '@/i18n/navigation'
import { canExport, canSeeMoney, type OrgMember, type OrgRole } from '@/lib/org'
import type { OrgWorkType } from '@/lib/org-catalog'
import {
  buildTimesheetMatrix,
  dayHeadLabel,
  formatIsoDate,
  UNKNOWN_MEMBER_ROW_ID,
  type OrgEntry,
} from '@/lib/org-timesheet'
import { groupAbsencesByMember, type OrgAbsence } from '@/lib/org-absences'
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
  absences = [],
  anchor,
  selectedWorkplace,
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
  /**
   * Ngày vắng bị trừ lương của kỳ — O17. Mặc định rỗng để mọi chỗ gọi cũ vẫn chạy.
   */
  absences?: OrgAbsence[]
  /**
   * Neo kỳ (`span.start`) — **chỉ** dùng để dựng link xuất CSV.
   *
   * Không suy lại từ `span` ở đây: `/overview` đã có sẵn `anchorForLinks` và mọi link
   * phát ra từ màn đó đều mang cùng một giá trị. Tính lại là mở đường cho hai link cạnh
   * nhau trỏ về hai kỳ khác nhau.
   */
  anchor?: string
  /**
   * Bộ lọc công trình đang áp — `undefined` = tất cả · `null` = chưa gán · id = công
   * trình đó. Chỉ dùng để dựng link xuất CSV, bảng đã nhận `entries` **đã lọc**.
   */
  selectedWorkplace?: string | null
}) {
  const t = await getTranslations({ locale, namespace: 'org' })
  /* Chỉ dùng cho nhãn link sang bản in (O14 W7) — chuỗi đó thuộc tài liệu in, nên nó ở
     namespace `orgTimesheetDoc` chứ không nhân bản một khoá thứ hai vào `org`. */
  const tDoc = await getTranslations({ locale, namespace: 'orgTimesheetDoc' })
  const withMoney = canSeeMoney(role)
  /*
   * O17 — hai bang tra cho hang cua nhom luong thang.
   *
   * `Set` chu khong `.find()` trong vong lap render: bang nay co the co ~50 hang x 31
   * ngay, nen mot phep tim tuyen tinh trong o se thanh O(n x m).
   */
  const monthlyIds = new Set(members.filter((m) => m.salary_model === 'MONTHLY').map((m) => m.id))
  const absentDaysByMember = new Map(
    [...groupAbsencesByMember(absences)].map(([id, list]) => [
      id,
      new Set(list.map((a) => a.date)),
    ]),
  )

  /*
   * 🔴 Nhóm lương tháng KHÔNG được cộng vào dòng tổng — sửa 2026-08-03
   * (`specs/org_timesheet_export/` W1+W3).
   *
   * Trước đó việc loại họ chỉ làm ở tầng render, **từng hàng một** (hai ô `—` phía
   * dưới), còn `<tfoot>` in thẳng `matrix.totals` — tức tổng **đã gồm** họ. Hai hệ quả
   * đều thấy được bằng mắt: **Σ các hàng ≠ dòng tổng**, và tổng thu nhập **cộng trùng**
   * với `monthlySalaryIncome()` ở `/reconcile` + `/slip`, đúng cái "trả lương hai lần"
   * mà CLAUDE.md cảnh báo.
   *
   * ⚠️ Đây là thay đổi **giá trị hiển thị**, không phải dọn code: tổ chức có nhân sự
   * lương tháng đang có bản ghi công sẽ thấy dòng tổng nhỏ đi. Đó là số đúng.
   */
  const matrix = buildTimesheetMatrix(entries, workTypes, members, span, {
    withMoney,
    memberRates,
    excludeFromTotalsMemberIds: [...monthlyIds],
  })

  const decimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 })
  const money = new Intl.NumberFormat(locale)
  const period = t('timesheetPeriod', {
    from: formatIsoDate(span.start, locale),
    to: formatIsoDate(span.end, locale),
  })

  /*
   * Link xuất CSV — mang theo ĐÚNG kỳ và bộ lọc đang xem, để file tải về và bảng trên
   * màn hình không mô tả hai tập dữ liệu khác nhau (REQ-4, REQ-5).
   *
   * `locale` đi qua query param chứ không qua path: đích nằm dưới `/bff/*`, **ngoài**
   * locale routing của next-intl.
   */
  const exportParams = new URLSearchParams({ locale })
  if (anchor) exportParams.set('anchor', anchor)
  // `undefined` = không lọc ⇒ không gửi tham số. `null` = "chưa gán công trình", một
  // lựa chọn THẬT của người dùng ⇒ phải gửi `none`, không được bỏ qua.
  if (selectedWorkplace !== undefined) {
    exportParams.set('workplace', selectedWorkplace ?? 'none')
  }
  const exportHref = `/bff/export/timesheet-csv?${exportParams.toString()}`

  /*
   * Lối vào **bản in** (O14 W7). Mang theo `anchor` + `workplace` đang áp — REQ-4/REQ-5:
   * bản in phải nói về **đúng kỳ và đúng bộ lọc** người dùng đang xem. Rơi một trong hai
   * là họ đang xem tháng 7, bấm In, rồi nhận tờ giấy của tháng 8 mà không có gì báo.
   *
   * ⚠️ Không có `locale` trong query (khác `exportHref`): đích là **route có locale**, và
   * `Link` của `@/i18n/navigation` tự giữ prefix.
   */
  const printParams = new URLSearchParams()
  if (anchor) printParams.set('anchor', anchor)
  if (selectedWorkplace !== undefined) {
    printParams.set('workplace', selectedWorkplace ?? 'none')
  }
  const printQuery = printParams.toString()
  const printHref = printQuery ? `/overview/print?${printQuery}` : '/overview/print'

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
        {/*
          🔴 Vai không được xuất thì **không render** nút, không phải render rồi làm mờ:
          nút mờ nói *"bạn bị cấm"*, không có nút nói *"việc này không thuộc vai của
          bạn"*. Cùng cách `OrgReconcile` xử lý cột tiền.

          ⚪ Đây chỉ là **bố cục**. Việc chặn thật nằm ở chính route
          (`bff/export/timesheet-csv` tự kiểm `canExport` và trả 403) — vì không có
          endpoint backend nào enforce hộ, khác `activity-csv`.

          Đặt ở `<header>` nên nút **sống sót qua nhánh kỳ rỗng** phía dưới (REQ-1.2):
          một kỳ không ai làm vẫn là sự thật cần xuất được.

          Thẻ `<a>` thường, **không** `Link` của `@/i18n/navigation`: đích ở `/bff/*`,
          nằm ngoài locale routing — thêm prefix locale vào là 404.
        */}
        {canExport(role) && (
          <a className={s.exportBtn} href={exportHref} download>
            {t('timesheetExport')}
          </a>
        )}
        {/*
          🔴 Điều kiện là **`role !== 'MEMBER'`**, KHÔNG phải `canExport(role)` như nút
          xuất CSV bên trên (chốt OQ-2 của O14): Quản lý **in được**, chỉ là bản luôn ẩn
          cột tiền. Chép điều kiện của nút CSV sang đây là ẩn oan bản in khỏi đúng người
          đứng ở công trường đối soát ngày công với thợ.

          `Link` của `@/i18n/navigation` (khác `<a>` của nút CSV): đích là route **có
          locale**, không phải `/bff/*`.
        */}
        {role !== 'MEMBER' && (
          <Link className={s.exportBtn} href={printHref}>
            {tDoc('entryLink')}
          </Link>
        )}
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
                {matrix.rows.map((row) => {
                  /*
                   * 🔴 O17 REQ-4.1 — hàng của nhân sự **lương tháng** đọc khác hẳn.
                   *
                   * Cột "Tổng công" của họ là **`—`**, không phải `0`. Đây không phải
                   * chuyện thẩm mỹ: `0` ở ô đó **gợi ý người này không làm gì**, trong
                   * khi họ hưởng **đủ lương**. Dấu gạch nói *"số này không áp dụng"* —
                   * cùng nguyên tắc bảng này đã dùng cho bản ghi không quy đổi được.
                   *
                   * Ô ngày: hiện dấu vắng thay vì số công. Với nhóm này, thông tin của
                   * một ngày không phải *"làm bao nhiêu"* mà là *"có vắng không"*.
                   */
                  const monthly = monthlyIds.has(row.id)
                  const absentDays = monthly ? absentDaysByMember.get(row.id) : undefined
                  return (
                    <tr key={row.id}>
                      <th scope="row" className={s.rowHead}>
                        {row.id === UNKNOWN_MEMBER_ROW_ID ? (
                          <span className={s.unknown}>{t('timesheetUnknownMember')}</span>
                        ) : (
                          row.memberName
                        )}
                        {/* Không nói ra thì một hàng toàn dấu gạch trông như hàng hỏng. */}
                        {monthly ? (
                          <span className={s.monthlyChip}>{t('salaryModelMonthly')}</span>
                        ) : null}
                      </th>
                      {row.cells.map((cell, index) => (
                        <td key={matrix.days[index]} className={s.cell}>
                          {monthly
                            ? absentDays?.has(matrix.days[index])
                              ? 'V'
                              : ''
                            : cellText(cell?.workUnits, cell !== null)}
                        </td>
                      ))}
                      <td className={s.total}>
                        {monthly ? (
                          <span className={s.unknown}>—</span>
                        ) : row.total.workUnits === undefined ? (
                          /* Người không có bản ghi nào: ô TRỐNG, không `0`. */
                          ''
                        ) : (
                          decimal.format(row.total.workUnits)
                        )}
                      </td>
                      {withMoney && (
                        <td className={s.total}>
                          {monthly ? (
                            /* Thu nhập của họ **không** đến từ bảng này — nó là
                               `lương cơ bản − ngày vắng`, và chỗ hiện nó là
                               `/reconcile` và phiếu công. Hiện một con số ở đây sẽ là
                               con số thứ hai cho cùng một người, cùng một kỳ. */
                            <span className={s.unknown}>—</span>
                          ) : row.total.income === undefined ? (
                            row.total.unpricedCount > 0 ? (
                              '?'
                            ) : (
                              ''
                            )
                          ) : (
                            money.format(Math.round(row.total.income))
                          )}
                        </td>
                      )}
                    </tr>
                  )
                })}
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
