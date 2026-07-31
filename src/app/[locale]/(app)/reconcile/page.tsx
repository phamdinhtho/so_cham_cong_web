import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { PersonalScopeNotice } from '@/components/PersonalScopeNotice'
import { ReconcilePanel } from '@/components/ReconcilePanel'
import { apiFetch } from '@/lib/api'
import { requireSession } from '@/lib/require-session'
import type {
  AdvanceDeduction,
  Allowance,
  DayOff,
  Entry,
  UserSetting,
  WorkType,
  Workplace,
  WorkplaceRate,
} from '@/lib/models'
import {
  computePeriodStats,
  isWithinSpan,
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
  const t = await getTranslations({ locale, namespace: 'reconcile' })
  return { title: t('metaTitle') }
}

/**
 * **Đối soát** — gộp `/stats` + `/allowances` + `/advance-deductions` thành một
 * màn, theo yêu cầu 2026-07-30: ít màn hình, mỗi màn thể hiện đầy đủ các tính
 * năng và số liệu liên quan với nhau.
 *
 * Không có `export const dynamic = 'error'`: trang đọc cookie session.
 *
 * 7 lời gọi song song — nhiều, nhưng đây là **cái giá của việc gộp màn**, và nó
 * đúng: trước đây người dùng phải mở 3 trang (3 lượt tải, mỗi lượt cũng gọi
 * `/user-settings` + `/entries`) để ghép được cùng lượng thông tin.
 */
export default async function ReconcilePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ anchor?: string }>
}) {
  const { locale } = await params
  setRequestLocale(locale)
  const { anchor: rawAnchor } = await searchParams
  const t = await getTranslations({ locale, namespace: 'reconcile' })

  const [
    entries,
    workTypes,
    settings,
    advanceDeductions,
    allowances,
    dayOffs,
    workplaceRates,
    workplaces,
  ] = await requireSession(locale, () =>
    Promise.all([
      apiFetch<Entry[]>('/entries'),
      apiFetch<WorkType[]>('/work-types'),
      apiFetch<UserSetting[]>('/user-settings'),
      apiFetch<AdvanceDeduction[]>('/advance-deductions'),
      apiFetch<Allowance[]>('/allowances'),
      apiFetch<DayOff[]>('/day-offs'),
      apiFetch<WorkplaceRate[]>('/workplace-rates'),
      apiFetch<Workplace[]>('/workplaces'),
    ]),
  )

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

  const prev = shiftMonthSpan(span, payPeriodEndDay, -1)
  const next = shiftMonthSpan(span, payPeriodEndDay, 1)

  // Tạm ứng/khoản trừ hiển thị + sửa ngay tại đây → chỉ lấy của kỳ đang xem, để
  // danh sách khớp đúng con số ở chuỗi tiền phía trên.
  const adsInSpan = advanceDeductions
    .filter((item) => isWithinSpan(item.date, span))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))

  const today = todayLocalIso()
  const defaultDate = isWithinSpan(today, span) ? today : span.end

  return (
    <>
      <h1>{t('title')}</h1>
      <PersonalScopeNotice locale={locale} />
      <ReconcilePanel
        locale={locale}
        stats={stats}
        payPeriodEndDay={payPeriodEndDay}
        prevHref={`/reconcile?anchor=${prev.start}`}
        nextHref={`/reconcile?anchor=${next.start}`}
        allowances={[...allowances].sort((a, b) => a.sort_order - b.sort_order)}
        advanceDeductions={adsInSpan}
        workplaces={workplaces}
        defaultDate={defaultDate}
      />
    </>
  )
}
