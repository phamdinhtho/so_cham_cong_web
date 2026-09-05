import { getTranslations } from 'next-intl/server'
import { canSeeMoney, isMonthlySalary, type OrgMember, type OrgRole } from '@/lib/org'
import type { OrgAbsence } from '@/lib/org-absences'
import type { OrgAllowance } from '@/lib/org-allowances'
import type { OrgWorkType } from '@/lib/org-catalog'
import type { OrgWorkplaceRate } from '@/lib/org-rates'
import { buildEntryRows, type OrgEntry, memberPremiumHours } from '@/lib/org-timesheet'
import {
  allowanceDailyRate,
  allowancesForMember,
  membershipWindow,
  monthlySalaryIncome,
  netIncomeFrom,
  spanDays,
  type DateSpan,
  monthlyPremium,
} from '@/lib/stats'
import type { OrgAdvance } from '../../reconcile/org-advance-types'
import s from './profile.module.css'

/**
 * **Khối tiền trong kỳ** của hồ sơ nhân sự — REQ-4, REQ-4.1, REQ-4.2.
 *
 * ══════════════════════════════════════════════════════════════════════════════
 * 🔴 BỐN LUẬT, MỖI LUẬT LÀ MỘT LỖI TIỀN ĐÃ XẢY RA THẬT TRONG REPO NÀY
 * ══════════════════════════════════════════════════════════════════════════════
 *
 * 1. **Thực nhận đi qua `netIncomeFrom()`** — nguồn duy nhất, dùng chung với
 *    `/reconcile` và `/slip`. Tự cộng lại ở đây là làm **ba** màn ra ba con số cho cùng
 *    một người, cùng một kỳ.
 * 2. **Lương tháng đi qua `monthlySalaryIncome()`**, và bản ghi công của họ **bị loại**
 *    khỏi phép tính tiền. Cộng cả hai là **trả lương hai lần**, và không có gì kêu vì cả
 *    hai con số đều đúng theo công thức của nó.
 * 3. **Phụ cấp KHÔNG cộng thẳng `amount`** — công thức là
 *    `Σ allowanceDailyRate(a) × số ngày của kỳ`; `allowanceDailyRate` quy đổi theo
 *    `frequency`, nên cộng thẳng làm một phụ cấp theo GIỜ chỉ còn 1/8 giá trị thật.
 * 4. ⛔ **Không `?? 0`** ở bất kỳ trường tiền nào — với Quản lý key **biến mất khỏi
 *    object**, và `0` là một mức tiền hợp lệ. Gate bằng `canSeeMoney(role)`.
 */
export async function MemberPeriodMoney({
  locale,
  role,
  span,
  member,
  entries,
  workTypes,
  memberRates,
  advances,
  allowances,
  absences,
  standardWorkDays,
  rateScheme = 'flat',
}: {
  locale: string
  /** Vai của **người đang xem**, không phải của `member`. */
  role: OrgRole
  span: DateSpan
  member: OrgMember
  /** Bản ghi công của `member` trong kỳ — đã lọc ở page. */
  entries: OrgEntry[]
  workTypes: OrgWorkType[]
  memberRates: OrgWorkplaceRate[]
  /** Tạm ứng & khoản trừ của `member` trong kỳ. Rỗng với Quản lý (page **không gọi**). */
  advances: OrgAdvance[]
  /**
   * Phụ cấp cấp tổ chức. Rỗng với Quản lý.
   *
   * ⚠️ Cùng tập phụ cấp mà `/slip` đưa vào `netIncomeFrom()` cho một người — bỏ nó ở đây
   * là hồ sơ và tờ phiếu công ra hai số "thực nhận" khác nhau.
   */
  allowances: OrgAllowance[]
  /** Ngày vắng bị trừ lương **của `member`** trong kỳ — đầu vào của lương tháng. */
  absences: OrgAbsence[]
  /** Mẫu số của `lương ngày` — `organizations.standard_work_days`, mặc định 26. */
  standardWorkDays: number
  /** org_time_blocks — `by_time` ⇒ lương tháng cộng phụ trội từ `premium_hours`. */
  rateScheme?: 'flat' | 'by_time'
}) {
  const t = await getTranslations({ locale, namespace: 'orgMemberProfile' })
  const tOrg = await getTranslations({ locale, namespace: 'org' })

  /*
   * ══════════════════════════════════════════════════════════════════════════════
   * 🔴 REQ-4.1 — Quản lý: KHÔNG khối tiền nào, và **một câu** nói vì sao
   * ══════════════════════════════════════════════════════════════════════════════
   *
   * Trả về **trước** mọi phép tính: không có số nào được tính, nên không có số nào lọt
   * ra được. Không phải ẩn bằng CSS, không phải `0`.
   *
   * ⚠️ Câu giải thích là **bắt buộc ở đây**, khác khối tạm ứng của `/reconcile` (nơi im
   * lặng là đúng vì nói ra sẽ tiết lộ *"ở đây có tiền"*). Khác biệt: hồ sơ nhân sự là một
   * trang có **tiêu đề khối** nhìn thấy được, nên một khoảng trống không giải thích đọc
   * thành *"web bị lỗi"*. Cùng lý do `timesheetManagerNoMoney` tồn tại.
   */
  if (!canSeeMoney(role)) {
    return (
      <section className={s.section}>
        <h2 className={s.sectionTitle}>{t('moneyTitle')}</h2>
        <p className={s.empty}>{t('moneyHidden')}</p>
      </section>
    )
  }

  const money = new Intl.NumberFormat(locale)
  const isMonthly = isMonthlySalary(member)

  /*
   * Luật 2 — bản ghi công của nhóm lương tháng **bị loại** khỏi phép tính tiền.
   *
   * Nghe như phòng xa, nhưng đây là tình huống **chắc chắn xảy ra**: một người hưởng
   * khoán được chuyển sang lương tháng vẫn giữ nguyên bản ghi công cũ trong kỳ đó.
   */
  const { totals } = buildEntryRows(isMonthly ? [] : entries, workTypes, span, {
    withMoney: true,
    memberRates,
  })

  /*
   * ⚠️ `base_salary` **vắng key** khi người xem không được thấy — nhưng nhánh này chỉ
   * chạy khi `canSeeMoney`, nên vắng ở đây nghĩa là backend đang chạy **chưa deploy O17**.
   * Dùng `?? 0` sẽ hiện "lương cơ bản 0 đ" cho một người đang hưởng lương tháng thật;
   * để `undefined` thì khối rơi vào nhánh "chưa có số nào" bên dưới, tức nói đúng.
   */
  const hasBaseSalary = typeof member.base_salary === 'number'
  /*
   * 🔴 F-004 — số ngày vắng phải đếm trong **cửa sổ thuộc tổ chức**, không phải
   * cả kỳ. Chỗ này trước dùng thẳng `absences.length` — đường đếm thứ ba, bỏ qua
   * cả `deductedDayCount`. Hàng vắng còn sót ngoài cửa sổ (mốc `joined_at` sửa
   * sau khi đã đánh dấu) vừa không được lương, vừa vẫn bị trừ: **cùng một ngày
   * tính tiền hai lần**.
   */
  const window = membershipWindow(span.start, span.end, member.joined_at, member.left_at)
  const deductedInWindow = absences.filter((a) => {
    const d = a.date.slice(0, 10)
    if (member.joined_at && d < member.joined_at.slice(0, 10)) return false
    if (member.left_at && d > member.left_at.slice(0, 10)) return false
    return true
  }).length
  const monthlyIncome =
    isMonthly && hasBaseSalary
      ? monthlySalaryIncome({
          baseSalary: member.base_salary,
          deductedDays: deductedInWindow,
          standardWorkDays,
          ...window,
        }) +
        // org_time_blocks REQ-9 — phụ trội (làm thêm / đêm / lễ) chỉ ở `by_time`.
        (rateScheme === 'by_time'
          ? monthlyPremium({
              baseSalary: member.base_salary,
              standardWorkDays,
              premiumHours: memberPremiumHours(entries, member, span),
            })
          : 0)
      : 0

  /*
   * Luật 3 — quy đổi theo `frequency` rồi × số ngày của kỳ, không cộng thẳng `amount`.
   *
   * 🔴 Luật 4 (thêm 2026-08-09, sửa lỗi sai số tiền) — **lọc theo người trước khi
   * cộng**. Thiếu bước này, phụ cấp gắn `member_id` của một nhân sự khác vẫn vào
   * thu nhập của người đang xem, và trang này ghi *"Thu nhập gộp"* cao hơn phiếu
   * công của cùng người trong cùng kỳ.
   */
  const allowanceIncome =
    allowancesForMember(allowances, member.id).reduce(
      (sum, a) => sum + allowanceDailyRate(a),
      0,
    ) * spanDays(span)

  let totalAdvances = 0
  let totalDeductions = 0
  for (const a of advances) {
    const amount = Number(a.amount)
    if (!Number.isFinite(amount)) continue
    if (a.type === 'advance') totalAdvances += amount
    else totalDeductions += amount
  }

  /*
   * 🔴 Luật 2 (REQ-4.2) — **nguồn** của `entriesIncome` rẽ theo mô hình lương, nhưng cả
   * hai nhóm đi qua **cùng** `netIncomeFrom()`. Nhờ vậy tạm ứng và khoản trừ áp giống hệt
   * nhau cho cả hai; viết một phép trừ riêng cho nhóm lương tháng là tạo ra hai cách áp
   * tạm ứng, và chỉ một trong hai được ai đó nhớ cập nhật lần sau.
   */
  const entriesIncome = isMonthly ? monthlyIncome : (totals.income ?? 0)
  const grossIncome = entriesIncome + allowanceIncome
  const netIncome = netIncomeFrom({
    entriesIncome,
    allowanceIncome,
    totalAdvances,
    totalDeductions,
  })

  /*
   * *"Chưa có số tiền nào trong kỳ"* — ⛔ **không** hiện `0 đ`.
   *
   * `0 đ` nghĩa là *"đã tính và ra không"* (làm không lương, hoặc đã trả hết); ở đây sự
   * thật là *"không có gì để tính"*. Với nhóm lương tháng, thiếu `base_salary` cũng vào
   * nhánh này — hiện `0` cho một người đang hưởng lương tháng là con số **sai**.
   */
  const nothingToShow =
    (isMonthly ? !hasBaseSalary : entries.length === 0) &&
    advances.length === 0 &&
    allowanceIncome === 0

  return (
    <section className={s.section}>
      <h2 className={s.sectionTitle}>{t('moneyTitle')}</h2>

      {nothingToShow ? (
        <p className={s.empty}>{t('moneyEmpty')}</p>
      ) : (
        <>
          {/*
            🔴 REQ-4.2 — nói ra rằng con số này KHÔNG cộng từ bản ghi công.
            Không có câu này, một người đọc thấy bảng công 22 ngày ở khối trên và một con
            số tiền ở khối dưới sẽ tự nối hai thứ đó lại — rồi kết luận là hệ thống tính
            sai, vì nhân ra không khớp.
          */}
          {isMonthly ? <p className={s.note}>{t('moneyMonthlyNote')}</p> : null}

          <div className={s.tiles}>
            <div className={s.tile}>
              <span className={s.tileLabel}>{tOrg('advanceGrossIncome')}</span>
              <span className={s.tileValue}>{money.format(Math.round(grossIncome))}</span>
            </div>
            <div className={s.tile}>
              <span className={s.tileLabel}>{tOrg('advanceTotalAdvances')}</span>
              <span className={s.tileValue}>− {money.format(Math.round(totalAdvances))}</span>
            </div>
            <div className={s.tile}>
              <span className={s.tileLabel}>{tOrg('advanceTotalDeductions')}</span>
              <span className={s.tileValue}>− {money.format(Math.round(totalDeductions))}</span>
            </div>
            {/*
              **Thực nhận** — con số người ta mở hồ sơ để xem.

              ⚠️ Âm là **hợp lệ**: ứng nhiều hơn công đã làm nghĩa là *"thợ đang nợ lại
              chủ"*. Hiện rõ dấu `−` nhưng **không** tô như lỗi — đó là một trạng thái
              bình thường của quan hệ công việc.
            */}
            <div className={`${s.tile} ${s.tileNet}`}>
              <span className={s.tileLabel}>{tOrg('advanceNetIncome')}</span>
              <span className={s.tileValue}>{money.format(Math.round(netIncome))}</span>
            </div>
          </div>

          {/* Ngày vắng bị trừ: với nhóm lương tháng, đây là **thứ duy nhất** giải thích
              vì sao thực nhận thấp hơn lương cơ bản. */}
          {isMonthly && absences.length > 0 ? (
            <p className={s.note}>{tOrg('absenceCount', { count: absences.length })}</p>
          ) : null}
        </>
      )}
    </section>
  )
}
