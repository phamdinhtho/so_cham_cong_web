import { getTranslations } from 'next-intl/server'
import { OrgPeriodNav } from '@/components/OrgPeriodNav'
import { canManageMoney, canSeeMoney, type OrgMember, type OrgRole } from '@/lib/org'
import type { OrgAllowance } from '@/lib/org-allowances'
import type { OrgWorkType } from '@/lib/org-catalog'
import type { OrgWorkplaceRate } from '@/lib/org-rates'
import { buildEntryRows, type OrgEntry } from '@/lib/org-timesheet'
import { allowanceDailyRate, netIncomeFrom, spanDays, type DateSpan } from '@/lib/stats'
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
  selfMemberId,
  entries,
  workTypes,
  memberRates,
  allowances,
  advances,
  defaultDate,
}: {
  locale: string
  role: OrgRole
  span: DateSpan
  /** Ngày chốt công của tổ chức (`0` = tháng dương lịch) — O13, chỉ để dựng nhãn kỳ. */
  payPeriodEndDay: number
  prevHref: string
  nextHref: string
  members: OrgMember[]
  selfMemberId: string | null
  entries: OrgEntry[]
  workTypes: OrgWorkType[]
  memberRates: OrgWorkplaceRate[]
  allowances: OrgAllowance[]
  /** Rỗng với Quản lý — trang **không gọi** endpoint đó cho họ. */
  advances: OrgAdvance[]
  defaultDate: string
}) {
  const t = await getTranslations({ locale, namespace: 'org' })

  const money = new Intl.NumberFormat(locale)
  const decimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 })

  const withMoney = canSeeMoney(role)
  const canWrite = canManageMoney(role)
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

  const { rows, totals } = buildEntryRows(entries, workTypes, span, { withMoney, memberRates })

  /*
   * Tổng **giờ** cộng tại chỗ: `TimesheetTotals` không có field đó (ma trận công hiện
   * *số công*, không hiện giờ, nên nó chưa từng cần).
   *
   * ⚪ Không vi phạm luật "không nhân bản công thức": `hours` là **cột thô** người dùng
   * nhập — phép cộng nó không có hệ số, không `standard_hours`, không đơn giá. Thứ bị
   * cấm nhân bản là `coefficient × (hours / standard_hours)`, và số đó vẫn lấy từ
   * `totals.workUnits`. Cùng cách phiếu công O19 đã làm.
   */
  const totalHours = rows.reduce((sum, r) => sum + r.hours, 0)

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
  const allowanceIncome = withMoney
    ? allowances.reduce((sum, a) => sum + allowanceDailyRate(a), 0) * spanDays(span)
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
    entriesIncome: totals.income ?? 0,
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
                {money.format(Math.round((totals.income ?? 0) + allowanceIncome))}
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
