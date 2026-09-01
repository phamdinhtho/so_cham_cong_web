import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { Link } from '@/i18n/navigation'
import { apiFetch } from '@/lib/api'
import { requireSession } from '@/lib/require-session'
import { canManageMoney, type OrgMembership } from '@/lib/org'
import { PayrollSlipsDoc, type TeamSlips } from './PayrollSlipsDoc'
import { PrintBar } from './PrintBar'
import s from './PayrollSlipsDoc.module.css'

/**
 * **In phiếu cả đội** — REQ-3 (`design.web.md`). MỘT lời gọi
 * `/payroll-settlements/slips`, mỗi nhân sự một trang A4 dọc, in → PDF bằng
 * trình duyệt (REQ-3.2). Không có công tắc ẩn tiền: phiếu lương thì tiền là
 * mục đích — vai không được xem đã bị 403 trước khi có HTML.
 */

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'payrollDoc' })
  return { title: t('docTitle') }
}

export default async function PayrollPrintPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ date?: string }>
}) {
  const { locale } = await params
  const { date } = await searchParams
  setRequestLocale(locale)
  const t = await getTranslations({ locale, namespace: 'payrollDoc' })
  const tPayroll = await getTranslations({ locale, namespace: 'payroll' })

  const membership = await requireSession(locale, () =>
    apiFetch<OrgMembership | null>('/organizations/me'),
  )
  if (!membership || !canManageMoney(membership.role)) {
    return (
      <div className={s.noAccess}>
        <p>{tPayroll('noAccessBody')}</p>
        <Link href="/payroll">{t('backLabel')}</Link>
      </div>
    )
  }

  const data = await requireSession(locale, () =>
    apiFetch<TeamSlips>(`/payroll-settlements/slips${date ? `?date=${date}` : ''}`),
  )

  return (
    <>
      <PrintBar
        printLabel={t('printButton')}
        backLabel={t('backLabel')}
        backHref={`/payroll?date=${data.period_start}`}
        count={data.slips.length}
        countLabel={t('pageCount')}
      />
      <PayrollSlipsDoc locale={locale} data={data} />
    </>
  )
}
