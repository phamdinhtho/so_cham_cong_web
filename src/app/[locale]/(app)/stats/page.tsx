import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { StatsSummary } from '@/components/StatsSummary'
import { apiFetch } from '@/lib/api'
import type {
  AdvanceDeduction,
  Allowance,
  DayOff,
  Entry,
  UserSetting,
  WorkType,
  WorkplaceRate,
} from '@/lib/models'
import {
  computePeriodStats,
  parseAnchor,
  readPayPeriodEndDay,
  resolveMonthSpan,
  shiftMonthSpan,
} from '@/lib/stats'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'stats' })
  return { title: t('metaTitle') }
}

export default async function StatsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ anchor?: string }>
}) {
  const { locale } = await params
  setRequestLocale(locale)
  const { anchor: rawAnchor } = await searchParams
  const t = await getTranslations({ locale, namespace: 'stats' })

  const [entries, workTypes, settings, advanceDeductions, allowances, dayOffs, workplaceRates] = await Promise.all([
    apiFetch<Entry[]>('/entries'),
    apiFetch<WorkType[]>('/work-types'),
    apiFetch<UserSetting[]>('/user-settings'),
    apiFetch<AdvanceDeduction[]>('/advance-deductions'),
    // BẮT BUỘC, không phải tuỳ chọn: thiếu phụ cấp thì thu nhập ở trang này
    // THẤP HƠN app cho cùng một tài khoản — app tính
    // `entriesIncome + allowancesDailyRate × span.days`. Đây là lỗi lệch số đã
    // tồn tại từ khi có `/stats`, sửa 2026-07-30.
    apiFetch<Allowance[]>('/allowances'),
    apiFetch<DayOff[]>('/day-offs'),
    // BAT BUOC: don gia rieng cua cap (noi lam viec, loai cong) DE LEN
    // work_types.unit_rate (P9 REQ-5). Bo qua la tinh sai tien cho moi buoi co
    // gan noi lam viec.
    apiFetch<WorkplaceRate[]>('/workplace-rates'),
  ])

  const payPeriodEndDay = readPayPeriodEndDay(settings)
  const span = resolveMonthSpan(parseAnchor(rawAnchor), payPeriodEndDay)
  const stats = computePeriodStats(
    entries,
    workTypes,
    span,
    advanceDeductions,
    allowances,
    dayOffs,
    workplaceRates,
  )

  // Chuyển kỳ bằng URL search param (không state phía client): back/forward của
  // browser hoạt động đúng, và link chia sẻ được — xem `docs/state.md` bước 2
  // của decision tree.
  const prev = shiftMonthSpan(span, payPeriodEndDay, -1)
  const next = shiftMonthSpan(span, payPeriodEndDay, 1)

  return (
    <>
      <h1>{t('title')}</h1>
      <StatsSummary
        locale={locale}
        stats={stats}
        payPeriodEndDay={payPeriodEndDay}
        prevHref={`/stats?anchor=${prev.start}`}
        nextHref={`/stats?anchor=${next.start}`}
      />
    </>
  )
}
