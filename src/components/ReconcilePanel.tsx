import { getTranslations } from 'next-intl/server'
import { LinkPendingSwap } from '@/components/LinkPending'
import { Link } from '@/i18n/navigation'
import { AdvanceDeductionManager } from '@/components/AdvanceDeductionManager'
import { AllowanceManager } from '@/components/AllowanceManager'
import { WorkTypeBadge } from '@/components/WorkTypeBadge'
import { cssColor } from '@/lib/entity-colors'
import type { AdvanceDeduction, Allowance, Workplace } from '@/lib/models'
import { hasCustomPayPeriod, monthSpanLabelParts, type PeriodStats } from '@/lib/stats'
import s from './ReconcilePanel.module.css'

/**
 * Màn **Đối soát** — một chỗ trả lời trọn câu hỏi *"kỳ này tôi được nhận bao
 * nhiêu, và vì sao là con số đó"*.
 *
 * Gộp từ 3 trang cũ (`/stats`, `/allowances`, `/advance-deductions`) theo yêu cầu
 * của chủ dự án 2026-07-30: *"ít màn hình nhưng mỗi màn hình phải thể hiện tổng
 * quát đầy đủ các tính năng liên quan và số liệu liên quan với nhau, giảm bớt ẩn
 * tính năng bên trong các màn hình khác."*
 *
 * Nguyên tắc bố cục ở đây:
 * 1. **Chuỗi tiền liền mạch, không rời rạc**: Tiền công → Phụ cấp → Gộp → Tạm ứng
 *    → Khoản trừ → Thực nhận. Mỗi dòng là một mắt của phép tính, đọc từ trên
 *    xuống là ra được con số cuối — thay vì 3 trang mà người dùng phải tự trừ.
 * 2. **Sửa ngay cạnh con số**: phụ cấp và tạm ứng/khoản trừ quản lý *tại đây*,
 *    dưới đúng dòng mà chúng ảnh hưởng. Trước đó chúng nằm ở 2 trang khác — số
 *    hiện một chỗ, sửa một chỗ khác.
 * 3. **Hai trục bóc tách cạnh nhau**: theo loại công (*"việc gì chiếm bao nhiêu"*)
 *    và theo nơi làm việc (*"chủ nào trả bao nhiêu"*). Hai câu hỏi khác nhau, và
 *    chủ thầu cần cả hai lúc đối soát.
 *
 * Server Component: mọi con số tính xong ở server (`src/lib/stats.ts`).
 */
export async function ReconcilePanel({
  locale,
  stats,
  payPeriodEndDay,
  prevHref,
  nextHref,
  allowances,
  advanceDeductions,
  workplaces,
  defaultDate,
}: {
  locale: string
  stats: PeriodStats
  payPeriodEndDay: number
  prevHref: string
  nextHref: string
  allowances: Allowance[]
  advanceDeductions: AdvanceDeduction[]
  workplaces: Workplace[]
  defaultDate: string
}) {
  const t = await getTranslations({ locale, namespace: 'reconcile' })
  const tStats = await getTranslations({ locale, namespace: 'stats' })
  const tDayOffs = await getTranslations({ locale, namespace: 'dayOffs' })

  const label = monthSpanLabelParts(stats.span)
  const periodLabel = hasCustomPayPeriod(payPeriodEndDay)
    ? tStats('periodCustom', {
        month: label.month,
        year: label.year,
        start: label.startShort,
        end: label.endShort,
      })
    : tStats('periodDefault', { month: label.month, year: label.year })

  const money = new Intl.NumberFormat(locale)
  const decimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 })
  const workplaceById = new Map(workplaces.map((w) => [w.id, w]))

  const hasNothing =
    stats.entryCount === 0 &&
    stats.dayOffCount === 0 &&
    stats.allowanceIncome === 0 &&
    stats.totalAdvances === 0 &&
    stats.totalDeductions === 0

  return (
    <div className={s.wrap}>
      <header className={s.periodBar}>
        <Link className="pillbtn" href={prevHref} aria-label={tStats('prevPeriod')}>
          <LinkPendingSwap>‹</LinkPendingSwap>
        </Link>
        <span className={s.periodLabel}>{periodLabel}</span>
        <Link className="pillbtn" href={nextHref} aria-label={tStats('nextPeriod')}>
          <LinkPendingSwap>›</LinkPendingSwap>
        </Link>
        {/*
          `<a>` thô, KHÔNG `Link` của next-intl: đây là một lượt TẢI FILE tới route
          handler ngoài locale routing (`/bff/*`). `Link` sẽ cố điều hướng client-side
          và thêm tiền tố locale — cả hai đều sai cho một endpoint trả `attachment`.
          `download` để browser tải thẳng thay vì mở tab.
        */}
        <a
          className={s.exportLink}
          href={`/bff/export/entries-csv?locale=${locale}&anchor=${stats.span.start}`}
          download
        >
          {t('exportCsv')}
        </a>
        {/* Phiếu công (P11) — bản IN ĐƯỢC, có chỗ ký hai bên. Khác CSV: CSV để mở
            bằng Excel, phiếu công để in ra giấy cho hai bên ký. */}
        <Link className={s.exportLink} href={`/slip?anchor=${stats.span.start}`}>
          {t('workSlip')}
        </Link>
      </header>

      {/* Số công/giờ/ngày — bối cảnh cho phần tiền bên dưới, không phải mục đích chính. */}
      <section className={s.tiles}>
        <div className={s.tile}>
          <span className={s.tileLabel}>{tStats('totalWorkUnits')}</span>
          <span className={s.tileValue}>{decimal.format(stats.totalWorkUnits)}</span>
        </div>
        <div className={s.tile}>
          <span className={s.tileLabel}>{tStats('totalHours')}</span>
          <span className={s.tileValue}>{decimal.format(stats.totalHours)}</span>
        </div>
        <div className={s.tile}>
          <span className={s.tileLabel}>{tStats('dayCount')}</span>
          <span className={s.tileValue}>{stats.dayCount}</span>
        </div>
        <div className={s.tile}>
          <span className={s.tileLabel}>{tStats('dayOffCount')}</span>
          <span className={s.tileValue}>{stats.dayOffCount}</span>
          {stats.dayOffCount > 0 ? (
            <span className={s.tileHint}>
              {Object.entries(stats.dayOffByReason)
                .map(([reason, count]) => `${tDayOffs(`reason.${reason}`)}: ${count}`)
                .join(' · ')}
            </span>
          ) : null}
        </div>
      </section>

      {/*
        Chuỗi tiền — trái tim của màn này. Mỗi dòng là một mắt của phép tính, và
        LUÔN hiện đủ (kể cả bằng 0): ẩn dòng bằng 0 làm người dùng không biết con
        số cuối được tạo ra thế nào, mà đó chính là điều họ tới đây để hiểu.
      */}
      <section className={s.ledger} aria-label={t('ledgerTitle')}>
        <h2 className={s.sectionTitle}>{t('ledgerTitle')}</h2>

        <div className={s.row}>
          <span className={s.rowLabel}>{tStats('entriesIncome')}</span>
          <span className={s.rowValue}>{money.format(Math.round(stats.entriesIncome))}</span>
        </div>
        <div className={s.row}>
          <span className={s.rowLabel}>{tStats('allowanceIncome')}</span>
          <span className={s.rowValue}>+ {money.format(Math.round(stats.allowanceIncome))}</span>
        </div>
        <div className={s.rowSubtotal}>
          <span className={s.rowLabel}>{tStats('totalIncome')}</span>
          <span className={s.rowValueStrong}>{money.format(Math.round(stats.totalIncome))}</span>
        </div>
        <div className={s.row}>
          <span className={s.rowLabel}>{tStats('totalAdvances')}</span>
          <span className={s.rowValue}>− {money.format(Math.round(stats.totalAdvances))}</span>
        </div>
        <div className={s.row}>
          <span className={s.rowLabel}>{tStats('totalDeductions')}</span>
          <span className={s.rowValue}>− {money.format(Math.round(stats.totalDeductions))}</span>
        </div>
        <div className={s.rowTotal}>
          <span className={s.rowLabelTotal}>{tStats('netIncome')}</span>
          {/* Thực nhận âm (ứng quá tay) vẫn hiện đúng số âm — không kẹp về 0. */}
          <span className={stats.netIncome < 0 ? s.rowValueNegative : s.rowValueTotal}>
            {money.format(Math.round(stats.netIncome))}
          </span>
        </div>
      </section>

      {hasNothing ? <p className={s.empty}>{t('empty')}</p> : null}

      {/* Hai trục bóc tách CẠNH NHAU — hai câu hỏi khác nhau, cần cùng lúc. */}
      <div className={s.breakdowns}>
        <section className={s.card}>
          <h2 className={s.sectionTitle}>{tStats('breakdownTitle')}</h2>
          {stats.breakdown.length === 0 ? (
            <p className={s.cardEmpty}>{t('noBreakdown')}</p>
          ) : (
            <ul className={s.bdList}>
              {stats.breakdown.map((row) => (
                <li key={row.workType.id} className={s.bdRow}>
                  <WorkTypeBadge
                    colorValue={row.workType.color_value}
                    iconCodePoint={row.workType.icon_code_point}
                    size={28}
                  />
                  <span
                    className={s.bdName}
                    style={{ color: cssColor(row.workType.color_value) }}
                  >
                    {row.workType.name}
                  </span>
                  <span className={s.bdUnits}>{decimal.format(row.workUnits)}</span>
                  <span className={s.bdMoney}>{money.format(Math.round(row.income))}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={s.card}>
          <h2 className={s.sectionTitle}>{t('byWorkplaceTitle')}</h2>
          {stats.workplaceBreakdown.length === 0 ? (
            <p className={s.cardEmpty}>{t('noWorkplaces')}</p>
          ) : (
            <ul className={s.bdList}>
              {stats.workplaceBreakdown.map((row) => {
                const wp = row.workplaceId ? workplaceById.get(row.workplaceId) : undefined
                return (
                  <li key={row.workplaceId ?? '__none__'} className={s.bdRow}>
                    <span
                      className={s.bdDot}
                      style={{ background: wp ? cssColor(wp.color_value) : 'transparent' }}
                    />
                    <span className={s.bdName}>{wp ? wp.name : t('unassigned')}</span>
                    <span className={s.bdUnits}>{decimal.format(row.workUnits)}</span>
                    <span className={s.bdMoney}>{money.format(Math.round(row.income))}</span>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      </div>

      {/*
        Sửa NGAY CẠNH con số nó ảnh hưởng. Trước 2026-07-30 hai khối này là 2 trang
        riêng — số hiện ở /stats, sửa ở /allowances và /advance-deductions, người
        dùng phải nhớ con số rồi đi sang trang khác.
      */}
      <section className={s.card}>
        <h2 className={s.sectionTitle}>{t('allowancesTitle')}</h2>
        <p className={s.cardLead}>{t('allowancesHint')}</p>
        <AllowanceManager locale={locale} items={allowances} />
      </section>

      <section className={s.card}>
        <h2 className={s.sectionTitle}>{t('advancesTitle')}</h2>
        <p className={s.cardLead}>{t('advancesHint')}</p>
        <AdvanceDeductionManager
          locale={locale}
          items={advanceDeductions}
          amounts={stats.deductionById}
          totalAdvance={stats.totalAdvances}
          totalDeduction={stats.totalDeductions}
          prevHref={prevHref}
          nextHref={nextHref}
          defaultDate={defaultDate}
          periodLabel={periodLabel}
        />
      </section>
    </div>
  )
}
