import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { StatsSummary } from '@/components/StatsSummary'
import { apiFetch } from '@/lib/api'
import type { Entry, UserSetting, WorkType } from '@/lib/models'
import { computePeriodStats, resolveMonthSpan, shiftMonthSpan } from '@/lib/stats'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'stats' })
  return { title: t('metaTitle') }
}

/** Key trong `/user-settings` do app di động ghi (feature `pay_period`). */
const PAY_PERIOD_SETTING_KEY = 'pay_period_end_day'

function readPayPeriodEndDay(settings: UserSetting[]): number {
  const row = settings.find((s) => s.key === PAY_PERIOD_SETTING_KEY)
  const parsed = Number.parseInt(row?.value ?? '', 10)
  // Không set / không parse được → 0 = tháng dương lịch (mặc định, giữ đúng
  // hành vi app khi người dùng chưa bật kỳ tuỳ chỉnh).
  return Number.isNaN(parsed) ? 0 : parsed
}

/** `yyyy-MM-dd` (local) — dùng cho query `?anchor=`. */
function todayLocalIso(): string {
  const now = new Date()
  return `${now.getFullYear()}-${`${now.getMonth() + 1}`.padStart(2, '0')}-${`${now.getDate()}`.padStart(2, '0')}`
}

function parseAnchor(raw: string | undefined): Date {
  if (raw && /^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const [year, month, day] = raw.split('-').map(Number)
    const date = new Date(year, month - 1, day)
    if (!Number.isNaN(date.getTime())) return date
  }
  const [year, month, day] = todayLocalIso().split('-').map(Number)
  return new Date(year, month - 1, day)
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

  const [entries, workTypes, settings] = await Promise.all([
    apiFetch<Entry[]>('/entries'),
    apiFetch<WorkType[]>('/work-types'),
    apiFetch<UserSetting[]>('/user-settings'),
  ])

  const payPeriodEndDay = readPayPeriodEndDay(settings)
  const span = resolveMonthSpan(parseAnchor(rawAnchor), payPeriodEndDay)
  const stats = computePeriodStats(entries, workTypes, span)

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
