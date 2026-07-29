import { getTranslations } from 'next-intl/server'
import { Link } from '@/i18n/navigation'
import { cssColor } from '@/lib/entity-colors'
import { hasCustomPayPeriod, monthSpanLabelParts, type PeriodStats } from '@/lib/stats'
import { WorkTypeBadge } from './WorkTypeBadge'
import s from './StatsSummary.module.css'

/**
 * Số liệu 1 kỳ + bóc tách theo loại công, kèm nút chuyển kỳ trước/sau.
 *
 * Server Component: mọi con số đã tính xong ở server (`src/lib/stats.ts`),
 * không đẩy logic kỳ lương ra client.
 */
export async function StatsSummary({
  locale,
  stats,
  payPeriodEndDay,
  prevHref,
  nextHref,
}: {
  locale: string
  stats: PeriodStats
  payPeriodEndDay: number
  prevHref: string
  nextHref: string
}) {
  const t = await getTranslations({ locale, namespace: 'stats' })
  const label = monthSpanLabelParts(stats.span)

  // Kỳ khác mặc định thì LUÔN ghi rõ khoảng ngày (REQ-2 của `pay_period`) —
  // không để người dùng phải đoán "Tháng 7" là từ ngày nào tới ngày nào.
  const periodLabel = hasCustomPayPeriod(payPeriodEndDay)
    ? t('periodCustom', {
        month: label.month,
        year: label.year,
        start: label.startShort,
        end: label.endShort,
      })
    : t('periodDefault', { month: label.month, year: label.year })

  const money = new Intl.NumberFormat(locale)
  // Số công là số thập phân (1.875 công) — cắt còn 2 chữ số cho dễ đọc, nhưng
  // KHÔNG làm tròn khi tính (xem stats.ts), chỉ khi hiển thị.
  const decimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 })

  return (
    <div className={s.wrap}>
      <div className={s.periodBar}>
        <Link className="pillbtn" href={prevHref} aria-label={t('prevPeriod')}>
          ‹
        </Link>
        <span className={s.periodLabel}>{periodLabel}</span>
        <Link className="pillbtn" href={nextHref} aria-label={t('nextPeriod')}>
          ›
        </Link>
      </div>

      {stats.entryCount === 0 ? (
        <p className={s.empty}>{t('empty')}</p>
      ) : (
        <>
          <div className={s.tiles}>
            <div className={s.tile}>
              <span className={s.tileLabel}>{t('totalWorkUnits')}</span>
              <span className={s.tileValue}>{decimal.format(stats.totalWorkUnits)}</span>
            </div>
            <div className={s.tile}>
              <span className={s.tileLabel}>{t('totalHours')}</span>
              <span className={s.tileValue}>{decimal.format(stats.totalHours)}</span>
            </div>
            <div className={s.tile}>
              <span className={s.tileLabel}>{t('dayCount')}</span>
              <span className={s.tileValue}>{stats.dayCount}</span>
            </div>
            <div className={s.tile}>
              <span className={s.tileLabel}>{t('totalIncome')}</span>
              <span className={s.tileValue}>{money.format(Math.round(stats.totalIncome))}</span>
            </div>
          </div>

          <section className={s.breakdown}>
            <h2 className={s.breakdownTitle}>{t('breakdownTitle')}</h2>
            <ul className={s.breakdownList}>
              {stats.breakdown.map((row) => (
                <li key={row.workType.id} className={s.breakdownRow}>
                  <WorkTypeBadge
                    colorValue={row.workType.color_value}
                    iconCodePoint={row.workType.icon_code_point}
                    size={32}
                  />
                  <div className={s.breakdownBody}>
                    <span
                      className={s.breakdownName}
                      style={{ color: cssColor(row.workType.color_value) }}
                    >
                      {row.workType.name}
                    </span>
                    <span className={s.breakdownMeta}>
                      {t('breakdownEntries', { count: row.entryCount })}
                    </span>
                  </div>
                  <div className={s.breakdownNumbers}>
                    <span className={s.breakdownUnits}>{decimal.format(row.workUnits)}</span>
                    <span className={s.breakdownMeta}>{money.format(Math.round(row.income))}</span>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  )
}
