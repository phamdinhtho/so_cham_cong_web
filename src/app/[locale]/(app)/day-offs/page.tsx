import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { DayOffManager } from '@/components/DayOffManager'
import { apiFetch } from '@/lib/api'
import type { DayOff, UserSetting } from '@/lib/models'
import {
  hasCustomPayPeriod,
  isWithinSpan,
  monthSpanLabelParts,
  parseAnchor,
  readPayPeriodEndDay,
  resolveMonthSpan,
  shiftMonthSpan,
  todayLocalIso,
} from '@/lib/stats'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'dayOffs' })
  return { title: t('metaTitle') }
}

/**
 * Ngày nghỉ (P7) — "không đi làm", tách hẳn khỏi trục loại công.
 *
 * Không có `export const dynamic = 'error'`: trang đọc cookie session.
 *
 * Dùng lại **đúng** `resolveMonthSpan` + `readPayPeriodEndDay` của `/stats` để
 * "số ngày nghỉ trong kỳ" ở 2 trang không ra 2 con số khác nhau.
 */
export default async function DayOffsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ anchor?: string }>
}) {
  const { locale } = await params
  setRequestLocale(locale)
  const { anchor: rawAnchor } = await searchParams
  const t = await getTranslations({ locale, namespace: 'dayOffs' })

  const [items, settings] = await Promise.all([
    apiFetch<DayOff[]>('/day-offs'),
    apiFetch<UserSetting[]>('/user-settings'),
  ])

  const payPeriodEndDay = readPayPeriodEndDay(settings)
  const span = resolveMonthSpan(parseAnchor(rawAnchor), payPeriodEndDay)
  const prev = shiftMonthSpan(span, payPeriodEndDay, -1)
  const next = shiftMonthSpan(span, payPeriodEndDay, 1)

  const inSpan = items
    .filter((item) => isWithinSpan(item.date, span))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))

  const label = monthSpanLabelParts(span)
  const periodLabel = hasCustomPayPeriod(payPeriodEndDay)
    ? t('periodCustom', {
        month: label.month,
        year: label.year,
        start: label.startShort,
        end: label.endShort,
      })
    : t('periodDefault', { month: label.month, year: label.year })

  const today = todayLocalIso()
  const defaultDate = isWithinSpan(today, span) ? today : span.end

  return (
    <>
      <h1>{t('title')}</h1>
      <DayOffManager
        items={inSpan}
        prevHref={`/day-offs?anchor=${prev.start}`}
        nextHref={`/day-offs?anchor=${next.start}`}
        defaultDate={defaultDate}
        periodLabel={periodLabel}
      />
    </>
  )
}
