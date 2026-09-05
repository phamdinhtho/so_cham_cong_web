import { getTranslations } from 'next-intl/server'
import { OrgPeriodNav } from '@/components/OrgPeriodNav'
import {
  deductedDayCount,
  groupAbsencesByMember,
  type OrgAbsence,
} from '@/lib/org-absences'
import { canManageMoney, canSeeMoney, type OrgMember, type OrgRole } from '@/lib/org'
import { isPeriodLocked, type PeriodLock } from '@/lib/org-period-lock'
import type { OrgAllowance } from '@/lib/org-allowances'
import type { OrgWorkType } from '@/lib/org-catalog'
import type { OrgWorkplaceRate } from '@/lib/org-rates'
import { buildEntryRows, hourlyMemberHours, nonPieceRateMemberIds, type OrgEntry, memberPremiumHours } from '@/lib/org-timesheet'
import {
  allowanceDailyRate,
  allowancesForMember,
  hourlyIncome,
  membershipWindow,
  monthlySalaryIncome,
  netIncomeFrom,
  spanDays,
  type DateSpan,
  monthlyPremium,
} from '@/lib/stats'
import { OrgAdvanceForm } from './OrgAdvanceForm'
import type { OrgAdvance } from './org-advance-types'
import s from './OrgReconcile.module.css'

/**
 * **Đối soát cấp tổ chức** — O9 REQ-4, REQ-6.
 *
 * Trả lời câu mà chế độ Tổ chức **chưa từng trả lời được**: *"chủ còn nợ tôi bao
 * nhiêu"*. Chế độ Cá nhân có đủ từ P8; chế độ Tổ chức thì trước hôm nay không có gì.
 *
 * ## Sổ tạm ứng nằm **trong** màn này, không phải route riêng
 *
 * Đường cá nhân đã làm đúng vậy (`AdvanceDeductionManager` nằm trong `ReconcilePanel`).
 * Người ta ghi một khoản ứng **vì** đang nhìn con số "còn phải trả" — tách hai màn thì
 * mỗi lần ghi xong phải quay lại màn kia, và trong lúc đó không ai chắc số đã cập nhật.
 *
 * ## Quản lý
 *
 * Khối tạm ứng **không được render**, và cũng **không** hiện câu *"bạn không có quyền"*
 * — nói ra là tiết lộ *"ở đây có tiền"*. Cùng lý do cột tiền của phiếu công **biến mất
 * hoàn toàn** thay vì để trống.
 */
export async function OrgReconcile({
  locale,
  role,
  span,
  payPeriodEndDay,
  prevHref,
  nextHref,
  members,
  absences,
  standardWorkDays,
  selfMemberId,
  entries,
  workTypes,
  memberRates,
  allowances,
  advances,
  defaultDate,
  periodLock = null,
  otThresholdHours = 8,
  otMultiplier = 1.5,
  rateScheme = 'flat',
}: {
  locale: string
  role: OrgRole
  span: DateSpan
  /** Ngày chốt công của tổ chức (`0` = tháng dương lịch) — O13, chỉ để dựng nhãn kỳ. */
  payPeriodEndDay: number
  prevHref: string
  nextHref: string
  members: OrgMember[]
  /** Ngày vắng bị trừ lương của kỳ — O17. Có với **mọi vai**, kể cả Quản lý. */
  absences: OrgAbsence[]
  /** Mẫu số của `lương ngày` — `organizations.standard_work_days`, mặc định 26. */
  standardWorkDays: number
  selfMemberId: string | null
  entries: OrgEntry[]
  workTypes: OrgWorkType[]
  memberRates: OrgWorkplaceRate[]
  allowances: OrgAllowance[]
  /** Rỗng với Quản lý — trang **không gọi** endpoint đó cho họ. */
  advances: OrgAdvance[]
  defaultDate: string
  /**
   * O5b — khoá sổ của kỳ đang xem (REQ-6.1).
   *
   * 🔴 Dùng `isPeriodLocked`, **khác `/entries`** dùng `isDateLocked`: màn này đối soát
   * **cả kỳ**, không theo từng ngày.
   */
  periodLock?: PeriodLock | null
  /**
   * O22 — luật làm-thêm của tổ chức, cho tiền của nhóm lương GIỜ. Mặc định 8 / 1.5
   * (default của migration) để chỗ gọi cũ vẫn chạy; page truyền từ
   * `orgOvertimeConfig(membership)`.
   */
  otThresholdHours?: number
  otMultiplier?: number
  /** org_time_blocks — `by_time` ⇒ tiền giờ đọc `weighted_hours`, lương tháng cộng phụ trội. */
  rateScheme?: 'flat' | 'by_time'
}) {
  const t = await getTranslations({ locale, namespace: 'org' })
  /* Chuỗi khoá sổ ở namespace riêng — xem `OrgPeriodLockPanel`. */
  const tLock = await getTranslations({ locale, namespace: 'orgPeriodLock' })

  const money = new Intl.NumberFormat(locale)
  const decimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 })

  const withMoney = canSeeMoney(role)
  /*
   * O5b REQ-6.1 — kỳ đã chốt sổ ⇒ **không render** nút ghi tạm ứng/khoản trừ.
   *
   * ⚪ Bố cục; chặn thật ở backend (`assert_period_not_locked` trong `advance_deduction`).
   * Nhưng để nút sống rồi trả `ORG_010` là bắt người dùng gõ xong mới biết công toi.
   */
  const periodLocked = isPeriodLocked(periodLock)
  const canWrite = canManageMoney(role) && !periodLocked
  const isMember = role === 'MEMBER'

  /*
   * Nhân sự chỉ thấy của mình. Backend đã lọc (`list_org`), nên đây là **bố cục** — ta
   * thôi vẽ những hàng mà dữ liệu của chúng chắc chắn không về.
   *
   * 🔴 Cùng lỗi đã sửa ở `OrgDayEntries`: render mọi nhân sự cho một Nhân sự sẽ hiện
   * "chưa ứng đồng nào" cho đồng nghiệp — một khẳng định **SAI**, vì sự thật là *"bạn
   * không được xem"*.
   */
  const visible = isMember
    ? members.filter((m) => m.id === selfMemberId)
    : members.filter((m) => m.status === 'ACTIVE')

  /*
   * ══════════════════════════════════════════════════════════════════════════════
   * 🔴 O17 — HAI NHÓM, HAI CÔNG THỨC, MỘT TỔNG (REQ-2.4)
   * ══════════════════════════════════════════════════════════════════════════════
   *
   * ⚠️ **Loại bản ghi công của nhóm lương tháng ra khỏi phép tính tiền.**
   *
   * Nghe như phòng xa, nhưng đây là tình huống **chắc chắn xảy ra**: một người hưởng
   * khoán được chuyển sang lương tháng vẫn giữ nguyên bản ghi công cũ trong kỳ đó. Cộng
   * cả hai là **trả lương hai lần cho cùng một khoảng thời gian** — và không có gì kêu,
   * vì cả hai con số đều "đúng" theo công thức của nó.
   *
   * Bản ghi công của họ **không biến mất**: nó vẫn ở `/entries` và trong bảng công của
   * `/overview`. Chỉ màn **tiền** này thôi đếm nó, vì với họ tiền không đến từ đó.
   */
  const nonPieceIds = new Set(nonPieceRateMemberIds(members))
  const pieceEntries = entries.filter((e) => !e.member_id || !nonPieceIds.has(e.member_id))

  const { rows, totals } = buildEntryRows(pieceEntries, workTypes, span, {
    withMoney,
    memberRates,
  })

  /*
   * O22 — nhóm lương GIỜ: giờ + tiền qua `hourlyIncome()` (MỘT hàm với matrix +
   * `/slip`). Cùng lý do loại họ khỏi `pieceEntries` như nhóm lương tháng: tiền của
   * họ là `giờ × đơn giá giờ`, cộng thêm `công quy đổi × đơn giá loại công` từ chính
   * những bản ghi đó là trả lương hai lần.
   *
   * ⚠️ `hourly_rate` **vắng key** khi không được xem (từng hàng) — chỉ cộng khi thật
   * sự có số, không `?? 0`.
   */
  let hourlyHoursTotal = 0
  let hourlyIncomeTotal = 0
  for (const member of members) {
    if (member.salary_model !== 'HOURLY') continue
    const { totalHours: memberHours, hoursByDay, weightedByDay } = hourlyMemberHours(entries, member, span)
    hourlyHoursTotal += memberHours
    if (withMoney && typeof member.hourly_rate === 'number') {
      hourlyIncomeTotal += hourlyIncome({
        entries: [...hoursByDay].map(([date, dayHours]) => ({
          date,
          hours: dayHours,
          weighted_hours: weightedByDay.get(date),
        })),
        hourlyRate: member.hourly_rate,
        otThresholdHours,
        otMultiplier,
        rateScheme,
      })
    }
  }

  /*
   * Thu nhập của nhóm lương tháng — qua **`monthlySalaryIncome()`**, hàm duy nhất có
   * công thức này (điều kiện của Gate 1 Q3).
   *
   * ⚠️ `base_salary` **vắng key** với Quản lý, nên nhánh này chỉ chạy khi `withMoney`.
   * Không dùng `?? 0` để "cho chắc": `0` là một mức lương hợp lệ, và cộng `0` vào tổng
   * của Quản lý sẽ cho ra một con số **thiếu** trông như một con số đủ.
   */
  const absencesByMember = groupAbsencesByMember(absences)
  const monthlyIncome = withMoney
    ? members
        .filter((m) => m.salary_model === 'MONTHLY')
        .reduce(
          (sum, m) =>
            sum +
            monthlySalaryIncome({
              baseSalary: m.base_salary,
              // F-004 — vắng ngoài khoảng thuộc tổ chức thì không trừ (tránh tính hai lần).
              deductedDays: deductedDayCount(absencesByMember, m.id, m),
              standardWorkDays,
              // F-004 — vào làm / nghỉ việc giữa kỳ thì lương chia theo tỷ lệ.
              ...membershipWindow(span.start, span.end, m.joined_at, m.left_at),
            }) +
            // org_time_blocks REQ-9 — phụ trội (làm thêm / đêm / lễ) chỉ ở `by_time`.
            (rateScheme === 'by_time'
              ? monthlyPremium({
                  baseSalary: m.base_salary,
                  standardWorkDays,
                  premiumHours: memberPremiumHours(entries, m, span),
                })
              : 0),
          0,
        )
    : 0

  /*
   * Tổng **giờ** cộng tại chỗ: `TimesheetTotals` không có field đó (ma trận công hiện
   * *số công*, không hiện giờ, nên nó chưa từng cần).
   *
   * ⚪ Không vi phạm luật "không nhân bản công thức": `hours` là **cột thô** người dùng
   * nhập — phép cộng nó không có hệ số, không `standard_hours`, không đơn giá. Thứ bị
   * cấm nhân bản là `coefficient × (hours / standard_hours)`, và số đó vẫn lấy từ
   * `totals.workUnits`. Cùng cách phiếu công O19 đã làm.
   */
  // Giờ của nhóm lương giờ VẪN vào ô "tổng giờ": đó là số lượng, không phải tiền —
  // chỉ phép tiền khoán mới loại họ.
  const totalHours = rows.reduce((sum, r) => sum + r.hours, 0) + hourlyHoursTotal

  /*
   * 🔴 Phụ cấp **KHÔNG cộng thẳng** — công thức thật là
   * `Σ allowanceDailyRate(a) × số ngày của kỳ`, và `allowanceDailyRate` quy đổi theo
   * `frequency` (giờ → × 8, ngày → nguyên, tháng → chia ra…).
   *
   * Bản nháp đầu của file này cộng thẳng `a.amount` — **sai số tiền**, và sai âm thầm:
   * một phụ cấp theo GIỜ sẽ bị tính bằng 1/8 giá trị thật. Bắt được khi đối chiếu với
   * `PeriodStats.allowanceIncome`, nơi ghi rõ *"= Σ allowanceDailyRate × số ngày"*.
   *
   * ⚪ Dùng lại đúng hàm của đường cá nhân — `OrgAllowance` có đủ `amount` +
   * `frequency` nên khớp `Pick<Allowance, …>` mà không cần ép kiểu.
   *
   * ⚠️ Với Quản lý thì `amount` đã bị `strip_money` xoá; nhưng nhánh này không chạy
   * cho họ (`withMoney` sai), nên không có chuyện cộng nhầm `undefined`.
   */
  /*
   * ══════════════════════════════════════════════════════════════════════════════
   * 🔴 CỘNG THEO TỪNG NGƯỜI, không cộng thẳng danh sách phụ cấp (sửa 2026-08-09)
   * ══════════════════════════════════════════════════════════════════════════════
   *
   * Đây là con số **cấp đội** (nó đi vào `netIncomeFrom` cùng
   * `totals.income + monthlyIncome + hourlyIncomeTotal`). Bản trước cộng **mỗi hàng phụ
   * cấp đúng một lần**, và điều đó sai theo **hai chiều cùng lúc**:
   *
   * | Loại phụ cấp | Bản trước | Đúng phải là |
   * |---|---|---|
   * | `member_id = null` (áp cho mọi người) | đếm **1 lần** | đếm **N lần** (mỗi nhân sự một lần) |
   * | `member_id` = một người | đếm 1 lần — nhưng **cộng cho cả đội** dù chỉ một người được hưởng | đếm 1 lần, và **chỉ** của người đó |
   *
   * Chiều thứ hai là chiều nguy hiểm hơn ở màn **từng người** (`/slip`, hồ sơ): phụ cấp
   * riêng của một người xuất hiện trên phiếu công của mọi người. Chiều thứ nhất thì làm
   * tổng quỹ phụ cấp của đội **thiếu** — trông y như một con số đủ.
   *
   * 📌 `visible` chứ không phải `members`: với vai **Nhân sự** nó đã bị siết còn chính
   * họ (dòng ~127), nên cùng một công thức cho ra "của tôi" thay vì "của đội" — không
   * cần nhánh riêng.
   */
  const allowanceIncome = withMoney
    ? visible.reduce(
        (sum, m) =>
          sum +
          allowancesForMember(allowances, m.id).reduce((s, a) => s + allowanceDailyRate(a), 0) *
            spanDays(span),
        0,
      )
    : 0

  let totalAdvances = 0
  let totalDeductions = 0
  for (const a of advances) {
    const amount = Number(a.amount)
    if (!Number.isFinite(amount)) continue
    if (a.type === 'advance') totalAdvances += amount
    else totalDeductions += amount
  }

  /*
   * 🔴 Gọi `netIncomeFrom` — **nguồn duy nhất** của phép tính này (W1). Cộng lại ở đây
   * là nhân bản công thức tiền, và dự án đã có 3 lỗi lệch số thật vì đúng việc đó.
   *
   * ⚠️ Truyền `entriesIncome` **rời** với `allowanceIncome`: hàm tự cộng. Đó là cách
   * `netIncomeFrom` được thiết kế để chỗ nhầm "quên phụ cấp" không tồn tại.
   */
  const netIncome = netIncomeFrom({
    /*
     * 🔴 REQ-2.4 — **một** con số gồm cả hai nhóm.
     *
     * Hai nguồn khác nhau (`Σ công × đơn giá` và `lương − ngày vắng`) nhưng đi vào
     * **cùng** `netIncomeFrom`, nên tạm ứng và khoản trừ áp giống hệt nhau cho cả hai
     * nhóm (REQ-2.5). Viết một phép trừ riêng cho nhóm lương tháng là tạo ra hai cách
     * áp tạm ứng — và chỉ một trong hai được ai đó nhớ cập nhật lần sau.
     */
    entriesIncome: (totals.income ?? 0) + monthlyIncome + hourlyIncomeTotal,
    allowanceIncome,
    totalAdvances,
    totalDeductions,
  })

  const byMember = new Map<string, OrgAdvance[]>()
  for (const a of advances) {
    if (!a.member_id) continue
    const list = byMember.get(a.member_id) ?? []
    list.push(a)
    byMember.set(a.member_id, list)
  }

  const memberOptions = visible.map((m) => ({ id: m.id, display_name: m.display_name }))

  return (
    <section className={s.wrap}>
      {/*
        🔴 Tiêu đề trang là **"Đối soát"**, KHÔNG phải "Tạm ứng & khoản trừ".
        (Sửa 2026-07-31, bắt được bằng `smoke:org-pages`.)

        Bản đầu dùng `advanceTitle` cho cả `<h1>` của trang lẫn `<h2>` của mục — nên
        toàn bộ `/reconcile` mang tên "Tạm ứng & khoản trừ". Sai với mọi vai (tạm ứng
        chỉ là **một mục** của màn đối soát), và sai nặng nhất với **Quản lý**: họ không
        thấy mục đó, nhưng tiêu đề vẫn nói trang này là về nó.
      */}
      <header className={s.header}>
        <h1 className={s.title}>{t('reconcileOrgTitle')}</h1>
        <p className={s.lead}>{t('reconcileOrgLead')}</p>
      </header>

      {/*
        🔴 Trước O13, màn này **không hiện kỳ đang xem ở bất cứ đâu** — mọi con số bên
        dưới đều thuộc một kỳ mà người đọc phải tự đoán. Với một màn đối soát tiền thì
        đó là thiếu sót nghiêm trọng: hai bên ngồi cãi nhau về "tháng này" mà không ai
        nói tháng này là từ ngày nào.
      */}
      <OrgPeriodNav
        locale={locale}
        span={span}
        payPeriodEndDay={payPeriodEndDay}
        prevHref={prevHref}
        nextHref={nextHref}
      />

      <section className={s.tiles}>
        <div className={s.tile}>
          <span className={s.tileLabel}>{t('attendanceHours')}</span>
          <span className={s.tileValue}>{decimal.format(totalHours)}</span>
        </div>
        <div className={s.tile}>
          <span className={s.tileLabel}>{t('advanceWorkUnits')}</span>
          <span className={s.tileValue}>{decimal.format(totals.workUnits ?? 0)}</span>
        </div>

        {/*
          🔴 Bốn ô tiền **biến mất hoàn toàn** với Quản lý — không để trống, không hiện
          `0`. Một ô rỗng vẫn tiết lộ *"ở đây có tiền"*, và `0` thì nói dối.
        */}
        {withMoney ? (
          <>
            <div className={s.tile}>
              <span className={s.tileLabel}>{t('advanceGrossIncome')}</span>
              <span className={s.tileValue}>
                {/*
                  🔴 Phải cộng `monthlyIncome` **ở đây nữa**, không chỉ ở `netIncomeFrom`.
                  Thiếu nó thì "Thu nhập gộp" nhỏ hơn "Thực nhận" ở một tổ chức có nhân sự
                  lương tháng — hai ô cạnh nhau nói hai điều mâu thuẫn, và người đọc sẽ
                  tin ô nào tuỳ lúc.
                */}
                {money.format(
                  Math.round(
                    (totals.income ?? 0) + monthlyIncome + hourlyIncomeTotal + allowanceIncome,
                  ),
                )}
              </span>
            </div>
            <div className={s.tile}>
              <span className={s.tileLabel}>{t('advanceTotalAdvances')}</span>
              <span className={s.tileValue}>− {money.format(Math.round(totalAdvances))}</span>
            </div>
            <div className={s.tile}>
              <span className={s.tileLabel}>{t('advanceTotalDeductions')}</span>
              <span className={s.tileValue}>− {money.format(Math.round(totalDeductions))}</span>
            </div>
            {/*
              **Thực nhận** — con số cả epic tồn tại vì nó.

              ⚠️ Âm là **hợp lệ**: ứng nhiều hơn công đã làm nghĩa là *"thợ đang nợ lại
              chủ"*. Hiện rõ dấu `−`, nhưng **không** tô như lỗi — đó là một trạng thái
              bình thường của quan hệ công việc, không phải sự cố.
            */}
            <div className={`${s.tile} ${s.tileNet}`}>
              <span className={s.tileLabel}>{t('advanceNetIncome')}</span>
              <span className={s.tileValue}>{money.format(Math.round(netIncome))}</span>
            </div>
          </>
        ) : null}
      </section>

      {/*
        🔴 Quản lý: khối này **không tồn tại** trên DOM. Không phải ẩn bằng CSS, không
        phải một câu "bạn không có quyền".
      */}
      {withMoney ? (
        <section className={s.ledger}>
          <h2 className={s.sectionTitle}>{t('advanceTitle')}</h2>

          {/*
            O5b REQ-6.1 — **nói ra lý do** ô nhập biến mất.

            Phân biệt hai nguyên nhân là quan trọng: Quản lý không thấy cả khối `withMoney`
            này (vai trò), còn Chủ/Kế toán thấy khối nhưng **không có ô nhập** khi kỳ đã
            chốt. Không giải thích thì cùng một màn hình mang hai nghĩa khác nhau.
          */}
          {periodLocked ? <p className={s.empty}>{tLock('lockedNoWrite')}</p> : null}

          {canWrite ? <OrgAdvanceForm members={memberOptions} defaultDate={defaultDate} /> : null}

          {visible.length === 0 || advances.length === 0 ? (
            /*
              ⚠️ *"chưa ghi khoản nào"* — ⛔ **không** hiện `0 đ`. `0` nghĩa là *"đã ứng
              và trả hết"*, khác hẳn *"chưa theo dõi"*. Đây đúng là bẫy `0`-vs-không-có
              mà cả dự án này đang tránh.
            */
            <p className={s.empty}>{t('advanceEmpty')}</p>
          ) : (
            <ul className={s.memberList}>
              {visible.map((member) => {
                const mine = byMember.get(member.id) ?? []
                if (mine.length === 0) return null
                return (
                  <li className={s.memberRow} key={member.id}>
                    <span className={s.memberName}>{member.display_name}</span>
                    {mine.map((a) =>
                      canWrite ? (
                        <OrgAdvanceForm
                          key={a.id}
                          members={[]}
                          memberId={member.id}
                          defaultDate={defaultDate}
                          row={{
                            id: a.id,
                            date: a.date,
                            amount: Number(a.amount),
                            type: a.type,
                            note: a.note ?? null,
                          }}
                        />
                      ) : (
                        // Nhân sự: chỉ đọc. Không ô nhập nào để họ tưởng sửa được.
                        <p className={s.readOnlyRow} key={a.id}>
                          {a.date} ·{' '}
                          {a.type === 'advance'
                            ? t('advanceTypeAdvance')
                            : t('advanceTypeDeduction')}{' '}
                          · {money.format(Math.round(Number(a.amount)))}
                          {a.note ? ` · ${a.note}` : ''}
                        </p>
                      ),
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      ) : null}
    </section>
  )
}
