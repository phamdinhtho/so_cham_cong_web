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
  // Server Component → `getTranslations`, KHÔNG `useTranslations` (hook đồng bộ,
  // lỗi ngay lúc build trong component async — xem adr/003).
  const tDayOffs = await getTranslations({ locale, namespace: 'dayOffs' })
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
  const hasSettlement = stats.totalAdvances > 0 || stats.totalDeductions > 0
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

      {/*
        Trước 2026-07-30 điều kiện chỉ là `entryCount === 0`. Đã nới thêm phần
        tạm ứng/khoản trừ: người ứng tiền trong một kỳ mà chưa chấm công buổi nào
        vẫn phải thấy số của mình, chứ không phải một dòng "chưa có dữ liệu".
      */}
      {stats.entryCount === 0 && !hasSettlement ? (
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
            {/*
              Số ngày nghỉ (P7 REQ-4) — chỉ hiện khi có, vì phần lớn kỳ sẽ là 0 và
              một tile luôn bằng 0 chỉ làm loãng 4 tile còn lại.
              Tách theo lý do đặt ở dòng dưới tile, không nhồi vào giá trị.
            */}
            {stats.dayOffCount > 0 ? (
              <div className={s.tile}>
                <span className={s.tileLabel}>{t('dayOffCount')}</span>
                <span className={s.tileValue}>{stats.dayOffCount}</span>
                <span className={s.tileHint}>
                  {Object.entries(stats.dayOffByReason)
                    .map(([reason, count]) => `${tDayOffs(`reason.${reason}`)}: ${count}`)
                    .join(' · ')}
                </span>
              </div>
            ) : null}
            <div className={s.tile}>
              <span className={s.tileLabel}>{t('totalIncome')}</span>
              <span className={s.tileValue}>{money.format(Math.round(stats.totalIncome))}</span>
            </div>
          </div>

          {/*
            Đối soát lương (REQ-3): Tạm ứng → Khoản trừ → Thực nhận.
            LUÔN hiện cả 3 dòng, kể cả khi bằng 0 — ẩn đi thì người dùng không
            biết tính năng tồn tại, mà đây đúng là con số họ cần ("chủ còn nợ
            tôi bao nhiêu").
          */}
          <div className={s.settlement}>
            {/*
              Bóc tách thu nhập gộp: nếu chỉ hiện một con số tổng thì phần phụ cấp
              (month ÷ 30, hour × 8 — những phép đổi người dùng không đoán được)
              trở thành "tiền từ đâu ra". Chỉ hiện khi có phụ cấp, để tài khoản
              không dùng phụ cấp không phải đọc 2 dòng luôn bằng nhau.
            */}
            {stats.allowanceIncome > 0 ? (
              <>
                <div className={s.settleRow}>
                  <span className={s.settleLabel}>{t('entriesIncome')}</span>
                  <span className={s.settleValue}>
                    {money.format(Math.round(stats.entriesIncome))}
                  </span>
                </div>
                <div className={s.settleRow}>
                  <span className={s.settleLabel}>{t('allowanceIncome')}</span>
                  <span className={s.settleValue}>
                    {money.format(Math.round(stats.allowanceIncome))}
                  </span>
                </div>
              </>
            ) : null}
            <div className={s.settleRow}>
              <span className={s.settleLabel}>{t('totalAdvances')}</span>
              <span className={s.settleValue}>
                {money.format(Math.round(stats.totalAdvances))}
              </span>
            </div>
            <div className={s.settleRow}>
              <span className={s.settleLabel}>{t('totalDeductions')}</span>
              <span className={s.settleValue}>
                {money.format(Math.round(stats.totalDeductions))}
              </span>
            </div>
            <div className={s.settleRowNet}>
              <span className={s.settleLabel}>{t('netIncome')}</span>
              {/*
                REQ-3.1: Thực nhận âm (ứng quá tay) VẪN hiện số âm, tô cảnh báo,
                không kẹp về 0 và không chặn gì. Đây là tình huống thật.
              */}
              <span className={stats.netIncome < 0 ? s.settleValueNegative : s.settleValueNet}>
                {money.format(Math.round(stats.netIncome))}
              </span>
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
