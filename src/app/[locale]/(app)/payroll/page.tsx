import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { LinkPendingSwap } from '@/components/LinkPending'
import { Link } from '@/i18n/navigation'
import { apiFetch } from '@/lib/api'
import { requireSession } from '@/lib/require-session'
import { canManageMoney, type OrgMembership } from '@/lib/org'
import { PayrollTable, type PayrollRow } from './PayrollTable'
import s from './payroll.module.css'

/**
 * **Trả lương** — tổng quan quỹ lương kỳ + đánh dấu "đã trả" (O9 phần sau,
 * `../../../../../../specs/org_payroll_settlement/design.web.md`).
 *
 * Server Component đọc qua `apiFetch` thẳng (không BFF); ghi qua Server
 * Action (`actions.ts`). Chỉ Chủ + Kế toán — server là nguồn sự thật (403),
 * khối chặn ở đây chỉ là bản phản chiếu có copy tử tế.
 */

interface PayrollSummary {
  period_start: string
  period_end: string
  is_locked: boolean
  total_net: number
  total_paid: number
  total_unpaid: number
  rows: PayrollRow[]
}

/** `yyyy-MM-dd` ± n ngày — Date.UTC để không lệch múi giờ trên Vercel. */
function shiftIsoDay(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

/** `dd/MM/yyyy` cố định mọi ngôn ngữ (luật P5). */
const fmtDate = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/')

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'payroll' })
  return { title: t('metaTitle') }
}

export default async function PayrollPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ date?: string }>
}) {
  const { locale } = await params
  const { date } = await searchParams
  setRequestLocale(locale)
  const t = await getTranslations({ locale, namespace: 'payroll' })
  const num = new Intl.NumberFormat(locale)

  const membership = await requireSession(locale, () =>
    apiFetch<OrgMembership | null>('/organizations/me'),
  )

  if (!membership) {
    return (
      <div className={s.block}>
        <h1>{t('title')}</h1>
        <p>{t('noOrg')}</p>
        <Link className={s.cta} href="/org">
          {t('noOrgCta')}
        </Link>
      </div>
    )
  }

  /*
   * Ẩn nội dung với vai không thấy tiền — nhưng đây chỉ là phản chiếu:
   * `assert_can_manage_money` ở server mới là thứ chặn thật (Quản lý gọi
   * thẳng API vẫn 403). Không gọi summary cho vai này — đỡ một lời gọi
   * chắc chắn 403.
   */
  if (!canManageMoney(membership.role)) {
    return (
      <div className={s.block}>
        <h1>{t('title')}</h1>
        <p>{t('noAccessBody')}</p>
      </div>
    )
  }

  const summary = await requireSession(locale, () =>
    apiFetch<PayrollSummary>(`/payroll-settlements/summary${date ? `?date=${date}` : ''}`),
  )

  const prevHref = `/payroll?date=${shiftIsoDay(summary.period_start, -1)}`
  const nextHref = `/payroll?date=${shiftIsoDay(summary.period_end, 1)}`
  const anchor = summary.period_start
  const periodLabel = `${fmtDate(summary.period_start)} – ${fmtDate(summary.period_end)}`

  return (
    <div className={s.page}>
      <header className={s.header}>
        <h1>{t('title')}</h1>
        <nav className={s.periodNav} aria-label={t('periodLabel')}>
          <Link href={prevHref} aria-label={t('prevPeriod')}>
            <LinkPendingSwap>‹</LinkPendingSwap>
          </Link>
          <span>{periodLabel}</span>
          <Link href={nextHref} aria-label={t('nextPeriod')}>
            <LinkPendingSwap>›</LinkPendingSwap>
          </Link>
        </nav>
        <Link className={s.printLink} href={`/payroll/print?date=${anchor}`}>
          {t('printAll')}
        </Link>
      </header>

      {!summary.is_locked && <p className={s.banner}>{t('unlockedBanner')}</p>}

      <div className={s.tiles}>
        <div className={s.tile}>
          <span>{t('totalNet')}</span>
          <strong>{num.format(summary.total_net)}</strong>
        </div>
        <div className={s.tile}>
          <span>{t('totalPaid')}</span>
          <strong>{num.format(summary.total_paid)}</strong>
        </div>
        <div className={s.tile}>
          <span>{t('totalUnpaid')}</span>
          <strong>{num.format(summary.total_unpaid)}</strong>
        </div>
      </div>

      {summary.rows.length === 0 ? (
        /* K6 — màn trống phải nói việc tiếp theo, không để bảng trống. */
        <div className={s.block}>
          <p>{t('empty')}</p>
          <Link className={s.cta} href="/overview">
            {t('emptyCta')}
          </Link>
        </div>
      ) : (
        <PayrollTable
          locale={locale}
          anchor={anchor}
          rows={summary.rows}
          strings={{
            colMember: t('colMember'),
            colNet: t('colNet'),
            colStatus: t('colStatus'),
            statusPaid: t('statusPaid'),
            statusUnpaid: t('statusUnpaid'),
            paidByPrefix: t('paidByPrefix'),
            mismatchBadge: t('mismatchBadge'),
            mismatchPaid: t('mismatchPaid'),
            mismatchCurrent: t('mismatchCurrent'),
            uncomputable: t('uncomputable'),
            markButton: t('markButton'),
            unmarkButton: t('unmarkButton'),
            unmarkConfirm: t('unmarkConfirm'),
            bulkButton: t('bulkButton'),
            bulkTitle: t('bulkTitle'),
            bulkTotal: t('bulkTotal'),
            /*
             * 🔴 Truyền `{count}` làm CHÍNH GIÁ TRỊ, không bỏ trống.
             *
             * Chuỗi này có placeholder `{count}` nhưng số thật chỉ biết được ở
             * client (`zeroCount` trong `PayrollTable`), nên nó được truyền
             * xuống dạng **khuôn** rồi client tự `.replace('{count}', …)`.
             * Gọi `t('bulkSkippedZero')` trần thì next-intl ném
             * `FORMATTING_ERROR` ngay lúc render — và đây là kiểu lỗi
             * `npm run build` + `check:messages` ĐỀU KHÔNG BẮT: khoá có đủ ở
             * cả vi/en, chỉ thiếu tham số ở chỗ gọi.
             *
             * Cùng khuôn với `t('newsletter.sent', { email: '{email}' })` ở
             * `[locale]/page.tsx` — đó là tiền lệ của cách này trong repo.
             */
            bulkSkippedZero: t('bulkSkippedZero', { count: '{count}' }),
            bulkSkippedNegative: t('bulkSkippedNegative', { count: '{count}' }),
            bulkConfirm: t('bulkConfirm'),
            bulkCancel: t('bulkCancel'),
            errUnknown: t('errUnknown'),
            errAlreadyPaid: t('errAlreadyPaid'),
            errUncomputable: t('errUncomputable'),
          }}
        />
      )}
    </div>
  )
}
