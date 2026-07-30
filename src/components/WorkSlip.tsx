'use client'

import { useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'
import type { PeriodStats } from '@/lib/stats'
import s from './WorkSlip.module.css'

export interface WorkSlipRow {
  id: string
  date: string
  workTypeName: string
  hours: number
  workUnits: number
  income: number
  workplaceName: string | null
  note: string | null
}

/**
 * Phiếu công in được (P11).
 *
 * Client Component **chỉ** vì cần `window.print()` — mọi con số đã tính xong ở
 * server. Không có state nào ngoài việc bấm In.
 *
 * Bố cục theo đúng P11: đầu phiếu (tên người, kỳ + khoảng ngày) → bảng theo ngày →
 * dòng tổng → **chỗ ký của hai bên**. Chỗ ký là thứ khiến nó khác CSV: phiếu này
 * để **in ra giấy cho hai bên ký**, đó là chứng từ khi tranh chấp công.
 */
export function WorkSlip({
  locale,
  personName,
  periodLabel,
  spanStart,
  rows,
  stats,
  hideMoney,
  showWorkplaceColumn,
}: {
  locale: string
  personName: string
  periodLabel: string
  spanStart: string
  rows: WorkSlipRow[]
  stats: PeriodStats
  hideMoney: boolean
  showWorkplaceColumn: boolean
}) {
  const t = useTranslations('slip')

  const money = new Intl.NumberFormat(locale)
  const decimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 })
  const ddMM = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`

  return (
    <div className={s.page}>
      {/* Thanh công cụ — `noPrint` nên không xuất hiện trong PDF. */}
      <div className={s.toolbar}>
        <button className={s.printBtn} type="button" onClick={() => window.print()}>
          {t('print')}
        </button>
        {/*
          Bật/tắt ẩn tiền bằng URL chứ không state: người dùng in ra 2 bản (một bản
          có tiền để giữ, một bản không có tiền để gửi) thì link chia sẻ được và
          back/forward hoạt động đúng.
        */}
        <Link
          className={s.toggleLink}
          href={`/slip?anchor=${spanStart}${hideMoney ? '' : '&hideMoney=1'}`}
        >
          {hideMoney ? t('showMoney') : t('hideMoney')}
        </Link>
        <Link className={s.toggleLink} href="/reconcile">
          {t('backToReconcile')}
        </Link>
      </div>

      <article className={s.sheet}>
        <header className={s.header}>
          <h1 className={s.title}>{t('title')}</h1>
          <dl className={s.meta}>
            <dt>{t('person')}</dt>
            <dd>{personName}</dd>
            <dt>{t('period')}</dt>
            <dd>{periodLabel}</dd>
          </dl>
        </header>

        {rows.length === 0 ? (
          <p className={s.empty}>{t('empty')}</p>
        ) : (
          <table className={s.table}>
            <thead>
              <tr>
                <th scope="col">{t('colDate')}</th>
                <th scope="col">{t('colWorkType')}</th>
                {showWorkplaceColumn ? <th scope="col">{t('colWorkplace')}</th> : null}
                <th scope="col" className={s.numCol}>
                  {t('colHours')}
                </th>
                <th scope="col" className={s.numCol}>
                  {t('colWorkUnits')}
                </th>
                {/* Cột tiền biến mất hoàn toàn khi ẩn — KHÔNG phải để trống. Một cột
                    rỗng vẫn tiết lộ "ở đây có tiền", và làm bảng in ra lệch. */}
                {hideMoney ? null : (
                  <th scope="col" className={s.numCol}>
                    {t('colIncome')}
                  </th>
                )}
                <th scope="col">{t('colNote')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>{ddMM(row.date)}</td>
                  <td>{row.workTypeName}</td>
                  {showWorkplaceColumn ? <td>{row.workplaceName ?? ''}</td> : null}
                  <td className={s.numCol}>{decimal.format(row.hours)}</td>
                  <td className={s.numCol}>{decimal.format(row.workUnits)}</td>
                  {hideMoney ? null : (
                    <td className={s.numCol}>{money.format(Math.round(row.income))}</td>
                  )}
                  <td className={s.noteCol}>{row.note ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <section className={s.totals}>
          <div className={s.totalRow}>
            <span>{t('totalWorkUnits')}</span>
            <strong>{decimal.format(stats.totalWorkUnits)}</strong>
          </div>
          <div className={s.totalRow}>
            <span>{t('totalHours')}</span>
            <strong>{decimal.format(stats.totalHours)}</strong>
          </div>
          {stats.dayOffCount > 0 ? (
            <div className={s.totalRow}>
              <span>{t('dayOffCount')}</span>
              <strong>{stats.dayOffCount}</strong>
            </div>
          ) : null}

          {hideMoney ? null : (
            <>
              <div className={s.totalRow}>
                <span>{t('totalIncome')}</span>
                <strong>{money.format(Math.round(stats.totalIncome))}</strong>
              </div>
              {stats.totalAdvances > 0 ? (
                <div className={s.totalRow}>
                  <span>{t('totalAdvances')}</span>
                  <strong>− {money.format(Math.round(stats.totalAdvances))}</strong>
                </div>
              ) : null}
              {stats.totalDeductions > 0 ? (
                <div className={s.totalRow}>
                  <span>{t('totalDeductions')}</span>
                  <strong>− {money.format(Math.round(stats.totalDeductions))}</strong>
                </div>
              ) : null}
              <div className={s.netRow}>
                <span>{t('netIncome')}</span>
                <strong>{money.format(Math.round(stats.netIncome))}</strong>
              </div>
            </>
          )}
        </section>

        {/*
          Chỗ ký hai bên — thứ khiến phiếu này khác CSV. Phiếu để IN RA GIẤY cho hai
          bên ký, và đó là chứng từ khi tranh chấp công.
        */}
        <section className={s.signatures}>
          <div className={s.signBox}>
            <span className={s.signLabel}>{t('signWorker')}</span>
            <span className={s.signLine} />
          </div>
          <div className={s.signBox}>
            <span className={s.signLabel}>{t('signEmployer')}</span>
            <span className={s.signLine} />
          </div>
        </section>
      </article>
    </div>
  )
}
