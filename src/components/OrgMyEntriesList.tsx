import { getTranslations } from 'next-intl/server'
import { canSeeMoney, type OrgMember, type OrgRole } from '@/lib/org'
import type { OrgWorkType } from '@/lib/org-catalog'
import { hhmmFromIso } from '@/lib/org-shift'
import { buildEntryRows, formatIsoDate, type OrgEntry } from '@/lib/org-timesheet'
import type { OrgWorkplaceRate } from '@/lib/org-rates'
import { hourlyIncome, isWithinSpan, type DateSpan } from '@/lib/stats'
import s from './OrgMyEntriesList.module.css'

/**
 * **Công của tôi trong tổ chức** — danh sách theo ngày (`specs/org_entries/` REQ-10).
 *
 * ## Vì sao đây là component thứ hai, không phải `OrgTimesheetMatrix` kèm một cờ
 *
 * Ma trận cho **một** người là **một hàng** — toàn bộ trục "người" biến thành trang
 * trí, và 31 cột cho một hàng là cách khó nhất để đọc dữ liệu của chính mình. Hai
 * hình dạng dữ liệu khác nhau thì hai component; nhét vào một cái kèm `if` là cách
 * hai luồng cùng xấu.
 *
 * Đổi lại, ở đây có **đủ chỗ** nên hiện **từng bản ghi** kèm tên loại công (ma trận
 * gộp cả ngày thành một ô). Cùng dữ liệu, hai mức chi tiết — vì hai chỗ có lượng chỗ
 * trống khác nhau, không phải vì hai luật khác nhau.
 *
 * ## 🔴 Nhân sự **được** xem tiền của mình — đây KHÔNG phải ngoại lệ của REQ-9.2
 *
 * `ROLES_THAT_SEE_MONEY` ở `lib/org.ts` gồm **`MEMBER`**; `MANAGER` mới là vai **cố ý
 * không có**. Nên `canSeeMoney(role)` **tự trả `true`** cho Nhân sự — không cần điều
 * kiện riêng, không cần ngoại lệ. Ranh giới thật là *"`MANAGER` không xem tiền của
 * **người khác**"*, chứ không phải *"chỉ Chủ mới xem tiền"* (§O2: *"Nhân viên xem đầy
 * đủ: hệ số, đơn giá áp cho mình, thu nhập của mình"*).
 *
 * ⚠️ Nếu ai đó sửa file này thành `role === 'MEMBER' ? …` cho cột tiền thì đó là
 * **dấu hiệu đọc sai luật** — `canSeeMoney` đã đủ.
 *
 * ## Trạng thái duyệt hiện ra, và không lọc
 *
 * `require_approval` bật thì công Nhân sự tự chấm là `pending` (REQ-8). Hiện trạng
 * thái là **thông tin bắt buộc**: người chấm phải biết công của mình còn đang chờ,
 * nếu không họ sẽ tưởng đã được tính. Nhưng **không lọc** theo nó — bản ghi `pending`
 * vẫn cộng vào tổng của bản này, vì màn **duyệt công** là O3 Phase 2 và một bộ lọc
 * chỉ tồn tại ở web sẽ làm số của web lệch số của app.
 *
 * ⚪ **Không lọc theo người.** Backend đã lọc (REQ-2.1, REQ-10.3) — lọc lại ở web là
 * dựng tầng phân quyền thứ hai ở nơi người dùng sửa được.
 */
export async function OrgMyEntriesList({
  locale,
  role,
  span,
  entries,
  workTypes,
  memberRates,
  selfMember,
  otThresholdHours = 8,
  otMultiplier = 1.5,
  rateScheme = 'flat',
}: {
  locale: string
  /** Vai trò của **người đang xem**. Xem khối 🔴 ở trên trước khi thêm điều kiện nào. */
  role: OrgRole
  /** Kỳ đang xem = **tháng dương lịch** (không phải `pay_period_end_day` của người xem). */
  span: DateSpan
  /** `GET /entries?scope=org` — backend đã lọc còn bản ghi của chính người xem. */
  entries: OrgEntry[]
  workTypes: OrgWorkType[]
  /**
   * Đơn giá riêng theo người (`GET /workplace-rates?scope=org`) — xem
   * `BuildTimesheetOptions.memberRates`. Thiếu nó thì thu nhập tính bằng **đơn giá
   * chung**, tức sai với chính người đang có đơn giá riêng.
   */
  memberRates?: OrgWorkplaceRate[]
  /**
   * O22 REQ-5 — hàng nhân sự của **chính người xem**, để biết họ hưởng mô hình nào.
   * Người HOURLY đọc **giờ + tiền theo giờ** thay vì công quy đổi × đơn giá. Vắng ⇒
   * hành vi khoán như cũ.
   */
  selfMember?: OrgMember
  /** O22 — luật làm-thêm của tổ chức. Mặc định 8 / 1.5 (default migration). */
  otThresholdHours?: number
  otMultiplier?: number
  /** org_time_blocks — `by_time` ⇒ tiền giờ đọc `weighted_hours`. */
  rateScheme?: 'flat' | 'by_time'
}) {
  const t = await getTranslations({ locale, namespace: 'org' })
  // O23 — mốc giờ + badge đang-trong-ca. Tên khác `t`: check-messages dò biến ↔ namespace.
  const tClock = await getTranslations({ locale, namespace: 'orgClock' })
  const withMoney = canSeeMoney(role)
  const { rows, totals } = buildEntryRows(entries, workTypes, span, { withMoney, memberRates })
  // Tra ngược bản ghi gốc theo `id` để đọc field O23 — `buildEntryRows` không
  // mang chúng (nó phục vụ số công/tiền, không phục vụ mốc giờ).
  const entryById = new Map(entries.map((e) => [e.id, e]))

  /*
   * O22 REQ-5 — người xem hưởng lương GIỜ: cột công quy đổi / tiền theo dòng không áp
   * dụng (tiền tính theo NGÀY qua `hourlyIncome()` — MỘT hàm với matrix + reconcile +
   * slip). Từng dòng hiện `—`, hai ô tổng hiện tổng giờ + tổng tiền theo giờ.
   *
   * Không dùng `hourlyMemberHours` (lọc theo `member_id`): backend đã lọc entries còn
   * của chính người xem, và `membership.member_id` có thể `null` với tài khoản cũ.
   */
  const viewerHourly = selfMember?.salary_model === 'HOURLY'
  let hourlyTotalHours = 0
  const hourlyHoursByDay = new Map<string, number>()
  const hourlyWeightedByDay = new Map<string, number>()
  if (viewerHourly) {
    for (const e of entries) {
      if (!isWithinSpan(e.date, span)) continue
      if (e.is_open) continue
      hourlyHoursByDay.set(e.date, (hourlyHoursByDay.get(e.date) ?? 0) + e.hours)
      hourlyWeightedByDay.set(e.date, (hourlyWeightedByDay.get(e.date) ?? 0) + Number(e.weighted_hours ?? e.hours))
      hourlyTotalHours += e.hours
    }
  }
  const hourlyTotalIncome =
    viewerHourly && withMoney && typeof selfMember?.hourly_rate === 'number'
      ? hourlyIncome({
          entries: [...hourlyHoursByDay].map(([date, dayHours]) => ({
            date,
            hours: dayHours,
            weighted_hours: hourlyWeightedByDay.get(date),
          })),
          hourlyRate: selfMember.hourly_rate,
          otThresholdHours,
          otMultiplier,
          rateScheme,
        })
      : null

  const decimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 })
  const money = new Intl.NumberFormat(locale)
  const period = t('timesheetPeriod', {
    from: formatIsoDate(span.start, locale),
    to: formatIsoDate(span.end, locale),
  })

  return (
    <section className={s.wrap}>
      <header className={s.head}>
        <h2>{t('myEntriesTitle')}</h2>
        <p className={s.period}>{period}</p>
      </header>

      {rows.length === 0 ? (
        <p className={s.empty}>{t('myEntriesEmpty')}</p>
      ) : (
        <>
          {/* Cuộn ngang TRONG khối của nó — 6 cột vẫn rộng hơn màn hình điện thoại. */}
          <div className={s.tableWrap}>
            <table className={s.table}>
              <thead>
                <tr>
                  <th scope="col">{t('myEntriesColDate')}</th>
                  <th scope="col">{t('myEntriesColWorkType')}</th>
                  <th scope="col" className={s.numHead}>
                    {t('myEntriesColHours')}
                  </th>
                  <th scope="col" className={s.numHead}>
                    {t('myEntriesColUnits')}
                  </th>
                  {withMoney && (
                    <th scope="col" className={s.numHead}>
                      {t('myEntriesColIncome')}
                    </th>
                  )}
                  <th scope="col">{t('myEntriesColStatus')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <th scope="row" className={s.dateCell}>
                      {formatIsoDate(row.date, locale)}
                    </th>
                    <td data-label={t('myEntriesColWorkType')}>
                      {/* Loại công đã bị xoá mềm: `GET /work-types?scope=org` không
                          trả nó nữa, nhưng bản ghi công cũ vẫn trỏ tới. Ô trống ở đây
                          đọc ra thành "không có loại công", mà sự thật là "không tra
                          được tên". */}
                      {row.workTypeName ?? (
                        <span className={s.gone}>{t('myEntriesUnknownWorkType')}</span>
                      )}
                    </td>
                    <td className={s.num} data-label={t('myEntriesColHours')}>
                      {decimal.format(row.hours)}
                      {/* O23 — mốc vào–ra + muộn/sớm ngay dưới số giờ: đây là
                          nơi người chấm đối chiếu "giờ này ở đâu ra". Bản ghi
                          kiểu tick không có gì thêm (REQ-3.1). */}
                      {(() => {
                        const e = entryById.get(row.id)
                        if (!e?.clock_in) return null
                        const range = e.is_open
                          ? tClock(e.missing_clock_out ? 'missingOut' : 'openBadge')
                          : `${hhmmFromIso(e.clock_in)}–${hhmmFromIso(e.clock_out)}`
                        const late = e.late_minutes
                          ? ` · ${tClock('lateBadge', { n: e.late_minutes })}`
                          : ''
                        const early = e.early_leave_minutes
                          ? ` · ${tClock('earlyBadge', { n: e.early_leave_minutes })}`
                          : ''
                        return <small className={s.clockNote}>{`${range}${late}${early}`}</small>
                      })()}
                    </td>
                    <td className={s.num} data-label={t('myEntriesColUnits')}>
                      {/* `?` = có bản ghi nhưng không quy đổi được — không phải `0`.
                          Người lương giờ: `—` — công quy đổi không áp dụng cho họ. */}
                      {viewerHourly
                        ? '—'
                        : row.workUnits === undefined
                          ? '?'
                          : decimal.format(row.workUnits)}
                    </td>
                    {withMoney && (
                      <td className={s.num} data-label={t('myEntriesColIncome')}>
                        {/* Người lương giờ: tiền tính theo NGÀY (làm-thêm gộp cả
                            ngày), không chia ngược về từng dòng — xem ô tổng. */}
                        {viewerHourly
                          ? '—'
                          : row.income === undefined
                            ? '?'
                            : money.format(Math.round(row.income))}
                      </td>
                    )}
                    <td data-label={t('myEntriesColStatus')}>
                      <span className={row.status === 'approved' ? s.statusOk : s.statusWarn}>
                        {row.status === 'pending'
                          ? t('myEntriesStatusPending')
                          : row.status === 'rejected'
                            ? /* REQ-5 — nhân sự đọc được VÌ SAO ngay tại dòng bị loại,
                                 không phải đi đào nhật ký. */
                              `${t('myEntriesStatusRejected')}${row.statusReason ? ` — ${row.statusReason}` : ''}`
                            : t('myEntriesStatusApproved')}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row" colSpan={2}>
                    {t('myEntriesTotal')}
                  </th>
                  {/* Tổng số giờ không hiện: nó không phải con số người ta đối soát
                      (công quy đổi và tiền mới là), và một cột tổng thừa làm hai cột
                      tổng thật khó thấy hơn. */}
                  <td />
                  <td className={s.num} data-label={t('myEntriesColUnits')}>
                    {/* Người lương giờ: tổng GIỜ đã đóng — đơn vị khác cột công. */}
                    {viewerHourly
                      ? hourlyTotalHours === 0
                        ? ''
                        : t('hoursUnit', { n: decimal.format(hourlyTotalHours) })
                      : totals.workUnits === undefined
                        ? ''
                        : decimal.format(totals.workUnits)}
                  </td>
                  {withMoney && (
                    <td className={s.num} data-label={t('myEntriesColIncome')}>
                      {/* `null` = chưa có đơn giá để tính — `—`, không phải `0`. */}
                      {viewerHourly
                        ? hourlyTotalIncome === null
                          ? '—'
                          : money.format(Math.round(hourlyTotalIncome))
                        : totals.income === undefined
                          ? totals.unpricedCount > 0
                            ? '?'
                            : ''
                          : money.format(Math.round(totals.income))}
                    </td>
                  )}
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>

          {totals.unconvertibleCount + totals.unpricedCount > 0 && (
            <p className={s.note}>{t('timesheetIncomplete')}</p>
          )}
        </>
      )}
    </section>
  )
}
