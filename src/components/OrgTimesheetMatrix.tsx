import { getTranslations } from 'next-intl/server'
import { Link } from '@/i18n/navigation'
import { canExport, canSeeMoney, type OrgMember, type OrgRole } from '@/lib/org'
import type { OrgWorkType } from '@/lib/org-catalog'
import {
  buildTimesheetMatrix,
  dayHeadLabel,
  formatIsoDate,
  hourlyMemberHours,
  nonPieceRateMemberIds,
  UNKNOWN_MEMBER_ROW_ID,
  type OrgEntry,
} from '@/lib/org-timesheet'
import { hourlyIncome } from '@/lib/stats'
import { groupAbsencesByMember, isDeductible, type OrgAbsence } from '@/lib/org-absences'
import type { MemberDatePair } from '@/lib/org-shifts'
import { formatShiftMinutes, lateEarlyTotals } from '@/lib/org-shift'
import { snapshotDrift, type PeriodLockSnapshotRow } from '@/lib/org-period-lock'
import type { OrgWorkplaceRate } from '@/lib/org-rates'
import type { DateSpan } from '@/lib/stats'
import { dayKindLabelKey } from '@/lib/org-calendar'
import type { RateScheme } from '@/lib/org-rate-scheme'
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
  leaveDays = [],
  anchor,
  selectedWorkplace,
  lockedSnapshots,
  otThresholdHours,
  otMultiplier,
  rateScheme,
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
  /** 0.6 / REQ-4.3 — ngày nghỉ đã duyệt (đã nở ra từng ngày) để đánh dấu ô. */
  leaveDays?: MemberDatePair[]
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
  /**
   * O5b REQ-6.2 — **ảnh chụp** số liệu của kỳ, khi kỳ đã chốt sổ.
   *
   * Có nó ⇒ cột `Tổng công` / `Thu nhập` đọc từ **đây**, không phải từ số tính lại. Vắng
   * (hoặc kỳ chưa khoá) ⇒ giữ nguyên hành vi cũ.
   *
   * ══════════════════════════════════════════════════════════════════════════════
   * 🔴 Ô TỪNG NGÀY VẪN LÀ SỐ TÍNH LẠI — ảnh chụp chỉ có tổng theo người
   * ══════════════════════════════════════════════════════════════════════════════
   *
   * Đó là lựa chọn có ý thức của `design.api.md` (chụp 31 ô × N người là nhân đôi cả bảng
   * công). Hệ quả **phải nói ra**: khi có lệch, **Σ ô ngày có thể ≠ cột tổng** trên cùng
   * một bảng. Và đó chính là lý do dải cảnh báo lệch là **bắt buộc** chứ không phải trang
   * trí — không có nó thì người đối soát thấy một bảng tự mâu thuẫn mà không có lời giải.
   */
  lockedSnapshots?: PeriodLockSnapshotRow[]
  /**
   * O22 — luật làm-thêm của tổ chức, cho cột tiền của nhóm lương GIỜ. Vắng ⇒ 8 / 1.5
   * (default của migration). Truyền từ `orgOvertimeConfig(membership)` ở page.
   */
  otThresholdHours?: number
  otMultiplier?: number
  /** org_time_blocks — `by_time` ⇒ tiền giờ đọc `weighted_hours`. */
  rateScheme?: RateScheme
}) {
  const t = await getTranslations({ locale, namespace: 'org' })
  /* Chỉ dùng cho nhãn link sang bản in (O14 W7) — chuỗi đó thuộc tài liệu in, nên nó ở
     namespace `orgTimesheetDoc` chứ không nhân bản một khoá thứ hai vào `org`. */
  const tDoc = await getTranslations({ locale, namespace: 'orgTimesheetDoc' })
  /* Chuỗi khoá sổ (O5b) thuộc namespace `orgPeriodLock` — không nhân bản một khoá thứ hai
     vào `org` chỉ vì dải cảnh báo tình cờ render trong component này. */
  const tLock = await getTranslations({ locale, namespace: 'orgPeriodLock' })
  const withMoney = canSeeMoney(role)
  /*
   * O17 — hai bang tra cho hang cua nhom luong thang.
   *
   * `Set` chu khong `.find()` trong vong lap render: bang nay co the co ~50 hang x 31
   * ngay, nen mot phep tim tuyen tinh trong o se thanh O(n x m).
   */
  const monthlyIds = new Set(members.filter((m) => m.salary_model === 'MONTHLY').map((m) => m.id))
  const hourlyIds = new Set(members.filter((m) => m.salary_model === 'HOURLY').map((m) => m.id))
  // 0.6 / REQ-2 — hàng vắng bị bản ghi công thay thế không còn là "V".
  const absentDaysByMember = new Map(
    [...groupAbsencesByMember(absences)].map(([id, list]) => [
      id,
      new Set(list.filter(isDeductible).map((a) => a.date)),
    ]),
  )
  // 0.6 / REQ-4.3 — ô vừa có công vừa có đơn nghỉ đã duyệt ⇒ hiện CẢ HAI dấu.
  const leaveKeys = new Set(leaveDays.map((l) => `${l.memberId}|${l.date}`))

  /*
   * O22 — số của nhóm lương GIỜ: giờ theo ngày (ô), tổng giờ (cột công) và tiền
   * (`hourlyIncome` — MỘT hàm với `/reconcile` + `/slip`).
   *
   * `income: null` = người xem không thấy `hourly_rate` (key bị strip) hoặc chưa đặt —
   * render `—`, KHÔNG phải `0`: `hourlyIncome` với rate vắng trả `0`, và `0` ở cột
   * tiền là nói sai "người này thu nhập 0 đồng".
   */
  const hourlyData = new Map<
    string,
    { totalHours: number; hoursByDay: Map<string, number>; income: number | null }
  >()
  for (const member of members) {
    if (!hourlyIds.has(member.id)) continue
    const { totalHours, hoursByDay, weightedByDay } = hourlyMemberHours(entries, member, span)
    const income =
      withMoney && typeof member.hourly_rate === 'number'
        ? hourlyIncome({
            entries: [...hoursByDay].map(([date, hours]) => ({ date, hours, weighted_hours: weightedByDay.get(date) })),
            hourlyRate: member.hourly_rate,
            otThresholdHours: otThresholdHours ?? 8,
            otMultiplier: otMultiplier ?? 1.5,
            rateScheme,
          })
        : null
    hourlyData.set(member.id, { totalHours, hoursByDay, income })
  }

  /*
   * 🔴 Nhóm lương tháng + lương giờ KHÔNG được cộng vào dòng tổng — sửa 2026-08-03
   * (`specs/org_timesheet_export/` W1+W3), mở rộng cho O22 ngày 2026-08-04.
   *
   * Trước đó việc loại họ chỉ làm ở tầng render, **từng hàng một** (hai ô `—` phía
   * dưới), còn `<tfoot>` in thẳng `matrix.totals` — tức tổng **đã gồm** họ. Hai hệ quả
   * đều thấy được bằng mắt: **Σ các hàng ≠ dòng tổng**, và tổng thu nhập **cộng trùng**
   * với `monthlySalaryIncome()`/`hourlyIncome()` ở `/reconcile` + `/slip`, đúng cái
   * "trả lương hai lần" mà CLAUDE.md cảnh báo.
   *
   * Danh sách loại lấy từ `nonPieceRateMemberIds` — MỘT hàm cho cả màn hình, CSV và
   * bản in, để ba bề mặt không thể lệch nhau.
   */
  const matrix = buildTimesheetMatrix(entries, workTypes, members, span, {
    withMoney,
    memberRates,
    excludeFromTotalsMemberIds: nonPieceRateMemberIds(members),
  })

  const decimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 })
  const money = new Intl.NumberFormat(locale)

  /*
   * O23 REQ-4.1 — tổng phút muộn / về sớm theo người trong kỳ.
   *
   * Hai cột CHỈ render khi kỳ có ít nhất một số ≠ 0: tổ chức không đặt khung
   * giờ ca thì bảng trông y hệt trước feature (REQ-3.1) — không tha hai cột
   * trống vào một bảng vốn đã 31+ cột.
   */
  const lateEarly = lateEarlyTotals(entries)
  const showLateEarly = lateEarly.size > 0
  // Tên khác `t`/`tLock` — check-messages dò cặp biến ↔ namespace bằng regex.
  const tClock = await getTranslations({ locale, namespace: 'orgClock' })

  /*
   * ══════════════════════════════════════════════════════════════════════════════
   * O5b REQ-6.2 — kỳ đã chốt sổ ⇒ cột tổng đọc từ **ẢNH CHỤP**, không phải số tính lại
   * ══════════════════════════════════════════════════════════════════════════════
   *
   * Lý do ảnh chụp tồn tại: thu nhập **không được lưu ở đâu cả** — nó tính lại mỗi lần đọc
   * từ `work_types.unit_rate` + `workplace_rates`, và cả hai bảng đó **không có chiều thời
   * gian**. Nên sửa đơn giá sau khi chốt sẽ đổi tổng tiền của kỳ **đã chốt**, dù không bản
   * ghi công nào bị chạm. Hiện số tính lại ở đây là làm đúng cái điều đó.
   *
   * `Map` theo `member_id` — hàng của bảng công khoá theo `organization_members.id`.
   */
  const snapshotByMember = new Map(
    (lockedSnapshots ?? [])
      .filter((row) => row.member_id !== null)
      .map((row) => [row.member_id as string, row]),
  )

  /*
   * ⚠️ **`<tfoot>` VẪN dùng `matrix.totals` (số tính lại), CÓ CHỦ ĐÍCH — đừng "sửa cho
   * nhất quán" với các cột tổng ở trên.**
   *
   * Nghe có vẻ mâu thuẫn, nhưng hai con số đó **không cùng một định nghĩa**:
   *
   * - Cột tổng từng người = *"người này đã được trả bao nhiêu"* ⇒ ảnh chụp là đúng.
   * - Dòng `<tfoot>` = tổng của **nhóm khoán**, cố ý **loại nhóm lương tháng**
   *   (`excludeFromTotalsMemberIds`) để không **cộng trùng** với `monthlySalaryIncome()`
   *   ở `/reconcile` + `/slip` — đúng cái "trả lương hai lần" mà O5a đã sửa 2026-08-03.
   *
   * Ảnh chụp thì **gồm cả hai** mô hình lương (REQ-1.4). Cộng nó vào `<tfoot>` sẽ lặng lẽ
   * đổi **nghĩa** của dòng tổng giữa kỳ đã chốt và kỳ chưa chốt — hai con số cùng một nhãn,
   * hai phạm vi khác nhau, và không có gì trên màn hình nói ra điều đó.
   *
   * Chênh lệch còn lại (Σ cột ≠ dòng tổng khi có lệch) được **dải cảnh báo dưới đây** giải
   * thích. Đó là lý do dải đó bắt buộc.
   */

  /*
   * REQ-6.3 — dải cảnh báo lệch. Đặt ở **đây**, không ở `OrgPeriodLockPanel`: đây là nơi có
   * cả ảnh chụp lẫn số tính lại trong tay, và là nơi những con số bị lệch đang hiện.
   *
   * ⚠️ `snapshotDrift` so cả `null` (không coi `null` là `0`) — luật sống ở
   * `lib/org-period-lock.ts`, đừng lặp phép so ở đây.
   */
  const drift = lockedSnapshots ? snapshotDrift(lockedSnapshots, matrix) : []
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
            ════════════════════════════════════════════════════════════════════════
            O5b REQ-6.3 — DẢI CẢNH BÁO LỆCH. Bắt buộc, không phải trang trí.
            ════════════════════════════════════════════════════════════════════════

            Lệch nghĩa là có thứ gì đó **ngoài bản ghi công** đã đổi sau khi chốt sổ — gần
            như chắc chắn là **đơn giá** (`work_types.unit_rate` / `workplace_rates` đều
            không có chiều thời gian). Đó đúng là thông tin người đối soát cần biết, và giấu
            nó đi là tái tạo lại chính vấn đề mà ảnh chụp sinh ra để giải quyết.

            🔴 Vì ảnh chụp **chỉ có tổng theo người** (không có chi tiết từng ngày), khi có
            lệch thì **Σ ô ngày có thể ≠ cột tổng** ngay trên bảng này. Không có dải này thì
            người dùng thấy một bảng tự mâu thuẫn mà không có lời giải nào.

            Đặt **trước** bảng: đọc cảnh báo trước khi đọc số, không phải sau.
          */}
          {drift.length > 0 && (
            <div className={s.drift} role="status">
              <p className={s.driftTitle}>{tLock('driftWarning', { count: drift.length })}</p>
              <ul className={s.driftList}>
                {drift.map((d) => (
                  <li key={d.memberName}>
                    {tLock('driftRow', {
                      name: d.memberName,
                      /* `null` KHÔNG được format thành "0" — nó là "không tính được". */
                      snapshot:
                        d.snapshot === null
                          ? tLock('driftNotComputed')
                          : money.format(Math.round(d.snapshot)),
                      live:
                        d.live === null
                          ? tLock('driftNotComputed')
                          : money.format(Math.round(d.live)),
                    })}
                  </li>
                ))}
              </ul>
            </div>
          )}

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
                  {showLateEarly && (
                    <>
                      <th scope="col" className={s.totalHead}>
                        {tClock('totalsLate')}
                      </th>
                      <th scope="col" className={s.totalHead}>
                        {tClock('totalsEarly')}
                      </th>
                    </>
                  )}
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
                  /*
                   * O22 REQ-4.1 — hàng của nhân sự **lương giờ** hiện GIỜ, không phải
                   * công quy đổi: với họ loại công chỉ là nhãn ca, và "công quy đổi ×
                   * đơn giá loại công" không phải tiền của họ. Chip cạnh tên nói rõ
                   * đơn vị của hàng này khác các hàng khoán.
                   */
                  const hourly = hourlyIds.has(row.id)
                  const hourlyRow = hourly ? hourlyData.get(row.id) : undefined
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
                        {hourly ? (
                          <span className={s.monthlyChip}>{t('salaryModelHourly')}</span>
                        ) : null}
                      </th>
                      {row.cells.map((cell, index) => {
                        const onLeave = leaveKeys.has(`${row.id}|${matrix.days[index]}`)
                        const text = monthly
                          ? absentDays?.has(matrix.days[index])
                            ? 'V'
                            : ''
                          : hourly
                            ? cellText(hourlyRow?.hoursByDay.get(matrix.days[index]), cell !== null)
                            : cellText(cell?.workUnits, cell !== null)
                        // 0.6 / REQ-4.3 — có công TRONG ngày nghỉ đã duyệt: hai dấu, tổng không đổi.
                        const both = onLeave && cell !== null && cell.entryCount > 0
                        // org_work_calendar — ô có công ngày lễ / nghỉ tuần: tô nền + title, KHÔNG đổi số.
                        const kindKey = dayKindLabelKey(cell?.dayKind)
                        const kindClass =
                          cell?.dayKind === 'holiday'
                            ? s.cellHoliday
                            : cell?.dayKind === 'weekly_rest'
                              ? s.cellRest
                              : ''
                        const titles = [both ? t('matrixCellOnLeave') : null, kindKey ? t(kindKey) : null].filter(
                          Boolean,
                        )
                        return (
                          <td
                            key={matrix.days[index]}
                            className={kindClass ? `${s.cell} ${kindClass}` : s.cell}
                            title={titles.length ? titles.join(' · ') : undefined}
                          >
                            {text}
                            {both ? '*' : ''}
                          </td>
                        )
                      })}
                      {/*
                        O5b REQ-6.2 — kỳ đã chốt ⇒ hai cột tổng đọc từ **ảnh chụp**.

                        ⚠️ Nhóm lương tháng vẫn `—` ở cột **công** kể cả khi đã chốt: ảnh
                        chụp của họ có `total_work_units = null` (họ không có bản ghi công),
                        nên không có gì để hiện. Nhưng cột **tiền** thì họ CÓ số trong ảnh
                        chụp — đó chính là lý do ảnh chụp phải gồm cả hai mô hình lương
                        (REQ-1.4), và nó khác hành vi khi chưa chốt (`—` ở cả hai cột).
                      */}
                      <td className={s.total}>
                        {(() => {
                          const snapRow = snapshotByMember.get(row.id)
                          if (snapRow) {
                            if (snapRow.total_work_units === null) {
                              return <span className={s.unknown}>—</span>
                            }
                            /*
                             * O22 OQ-1 — `total_work_units` của ảnh chụp HOURLY là
                             * GIỜ, của khoán là công quy đổi. Hậu tố "giờ" theo
                             * `salary_model` CỦA ẢNH CHỤP (không phải mô hình hiện
                             * tại của người đó — họ có thể đã chuyển mô hình sau
                             * khi chốt).
                             */
                            return snapRow.salary_model === 'HOURLY'
                              ? t('hoursUnit', { n: decimal.format(snapRow.total_work_units) })
                              : decimal.format(snapRow.total_work_units)
                          }
                          if (monthly) return <span className={s.unknown}>—</span>
                          if (hourly) {
                            /* Không có bản ghi đã đóng nào: ô TRỐNG, không "0 giờ". */
                            if (!hourlyRow || hourlyRow.totalHours === 0) return ''
                            return t('hoursUnit', { n: decimal.format(hourlyRow.totalHours) })
                          }
                          /* Người không có bản ghi nào: ô TRỐNG, không `0`. */
                          if (row.total.workUnits === undefined) return ''
                          return decimal.format(row.total.workUnits)
                        })()}
                      </td>
                      {showLateEarly && (
                        <>
                          {/* Ô trống ≠ 0: người không muộn phút nào không phải
                              "muộn 0 phút" — cùng luật ô trống của cả bảng. */}
                          <td className={s.total}>
                            {(() => {
                              const le = lateEarly.get(row.id)
                              return le?.late ? formatShiftMinutes(le.late) : ''
                            })()}
                          </td>
                          <td className={s.total}>
                            {(() => {
                              const le = lateEarly.get(row.id)
                              return le?.early ? formatShiftMinutes(le.early) : ''
                            })()}
                          </td>
                        </>
                      )}
                      {withMoney && (
                        <td className={s.total}>
                          {(() => {
                            const snapRow = snapshotByMember.get(row.id)
                            if (snapRow) {
                              /*
                               * 🔴 BA trạng thái, ba cách hiện — đừng gộp bất kỳ hai
                               * cái nào (sửa 2026-08-09 cùng bản vá lộ tiền):
                               *
                               *   vắng key → `—`  "bạn không được xem hàng này"
                               *   `null`   → `?`  "lúc chốt không tính được"
                               *   số       → tiền
                               *
                               * ⚠️ Ca **vắng** có thật ngay cả khi `withMoney` bật:
                               * Nhân sự **ở trong** `ROLES_THAT_SEE_MONEY` nên cột tiền
                               * vẫn hiện, nhưng hàng của **người khác** nay không kèm
                               * `total_income`. Trước bản vá họ thấy tiền cả đội — đó
                               * chính là lỗ.
                               */
                              if (snapRow.total_income === undefined) {
                                return <span className={s.unknown}>—</span>
                              }
                              /* 🔴 `null` ≠ `0` — hiện `?` chứ không phải một con số. `0`
                                 ở đây sẽ là **nói sai** rằng người này thu nhập 0 đồng. */
                              return snapRow.total_income === null
                                ? '?'
                                : money.format(Math.round(snapRow.total_income))
                            }
                            if (monthly) {
                              /* Thu nhập của họ **không** đến từ bảng này — nó là
                                 `lương cơ bản − ngày vắng`, và chỗ hiện nó là
                                 `/reconcile` và phiếu công. Hiện một con số ở đây sẽ là
                                 con số thứ hai cho cùng một người, cùng một kỳ. */
                              return <span className={s.unknown}>—</span>
                            }
                            if (hourly) {
                              /*
                               * O22 — tiền của nhóm giờ ĐẾN TỪ bảng này (giờ × đơn
                               * giá), khác nhóm tháng: `hourlyIncome` là cùng hàm với
                               * `/reconcile` + `/slip` nên ba màn ra một số.
                               * `null` = không thấy đơn giá ⇒ `—`, không phải `0`.
                               */
                              const income = hourlyRow?.income ?? null
                              return income === null ? (
                                <span className={s.unknown}>—</span>
                              ) : (
                                money.format(Math.round(income))
                              )
                            }
                            if (row.total.income === undefined) {
                              return row.total.unpricedCount > 0 ? '?' : ''
                            }
                            return money.format(Math.round(row.total.income))
                          })()}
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
                  {showLateEarly && (
                    <>
                      <td className={s.total}>
                        {(() => {
                          let sum = 0
                          for (const v of lateEarly.values()) sum += v.late
                          return sum ? formatShiftMinutes(sum) : ''
                        })()}
                      </td>
                      <td className={s.total}>
                        {(() => {
                          let sum = 0
                          for (const v of lateEarly.values()) sum += v.early
                          return sum ? formatShiftMinutes(sum) : ''
                        })()}
                      </td>
                    </>
                  )}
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
