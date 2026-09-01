import { getTranslations } from 'next-intl/server'
import s from './PayrollSlipsDoc.module.css'

/**
 * **Cái lên giấy** — mỗi nhân sự một trang phiếu A4 dọc (khuôn phiếu một
 * người của `/slip`, KHÔNG phải ma trận in ngang của `/overview/print`).
 * Toàn bộ luật in nằm ở `PayrollSlipsDoc.module.css` — một chỗ, một nguồn.
 */

export interface TeamSlips {
  period_start: string
  period_end: string
  organization_name: string
  slips: {
    member_id: string
    display_name: string
    salary_model: string
    days: { date: string; work_label: string | null; hours: number; amount: number | null }[]
    gross: number | null
    allowance: number
    advance: number
    deduction: number
    net: number | null
    settlement: null | { paid_at: string; net_amount: number }
  }[]
}

const fmtDate = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/')

export async function PayrollSlipsDoc({ locale, data }: { locale: string; data: TeamSlips }) {
  const t = await getTranslations({ locale, namespace: 'payrollDoc' })
  const num = new Intl.NumberFormat(locale)
  const money = (v: number | null) => (v === null ? '—' : num.format(v))
  const period = `${fmtDate(data.period_start)} – ${fmtDate(data.period_end)}`

  if (data.slips.length === 0) {
    return <p className={s.noAccess}>{t('empty')}</p>
  }

  return (
    <div className={s.doc}>
      {data.slips.map((slip) => (
        <section key={slip.member_id} className={s.slipPage}>
          <header className={s.head}>
            <div>
              <strong>{data.organization_name}</strong>
              <div>{slip.display_name}</div>
            </div>
            <div className={s.headRight}>
              <strong>{t('docTitle')}</strong>
              <div>
                {t('period')}: {period}
              </div>
            </div>
          </header>

          {slip.days.length > 0 && (
            <table className={s.days}>
              <thead>
                <tr>
                  <th>{t('colDate')}</th>
                  <th>{t('colWork')}</th>
                  <th className={s.num}>{t('colHours')}</th>
                  <th className={s.num}>{t('colAmount')}</th>
                </tr>
              </thead>
              <tbody>
                {slip.days.map((d, i) => (
                  <tr key={`${d.date}-${i}`}>
                    <td>{fmtDate(d.date)}</td>
                    <td>{d.work_label ?? '—'}</td>
                    <td className={s.num}>{num.format(d.hours)}</td>
                    <td className={s.num}>{money(d.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          <table className={s.totals}>
            <tbody>
              <tr>
                <td>{t('gross')}</td>
                <td className={s.num}>{money(slip.gross)}</td>
              </tr>
              {slip.allowance !== 0 && (
                <tr>
                  <td>{t('allowance')}</td>
                  <td className={s.num}>{num.format(slip.allowance)}</td>
                </tr>
              )}
              {slip.advance !== 0 && (
                <tr>
                  <td>{t('advance')}</td>
                  <td className={s.num}>−{num.format(slip.advance)}</td>
                </tr>
              )}
              {slip.deduction !== 0 && (
                <tr>
                  <td>{t('deduction')}</td>
                  <td className={s.num}>−{num.format(slip.deduction)}</td>
                </tr>
              )}
              <tr className={s.netRow}>
                <td>{t('net')}</td>
                <td className={s.num}>{money(slip.net)}</td>
              </tr>
            </tbody>
          </table>

          {slip.settlement && (
            <p className={s.paidLine}>
              ✓ {t('paidOn')} {fmtDate(slip.settlement.paid_at)}
            </p>
          )}
        </section>
      ))}
    </div>
  )
}
