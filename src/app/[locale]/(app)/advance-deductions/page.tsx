import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { AdvanceDeductionManager } from '@/components/AdvanceDeductionManager'
import { apiFetch } from '@/lib/api'
import type { AdvanceDeduction, UserSetting } from '@/lib/models'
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
  const t = await getTranslations({ locale, namespace: 'advanceDeductions' })
  return { title: t('metaTitle') }
}

/**
 * Quản lý tạm ứng / khoản trừ của một kỳ (REQ-1, REQ-2, REQ-7).
 *
 * Không có `export const dynamic = 'error'` — trang đọc cookie session để gọi
 * backend, giống `/entries`, `/stats`, `/work-types`. Thêm vào sẽ làm build fail.
 *
 * Kỳ đi qua URL `?anchor=` chứ không phải state client: back/forward của browser
 * hoạt động đúng và link chia sẻ được (`docs/state.md` bước 2 của decision tree).
 * Dùng lại **đúng** `resolveMonthSpan` + `readPayPeriodEndDay` của `/stats` —
 * hai trang phải chia kỳ giống hệt, nếu không tổng tạm ứng của cùng một "kỳ
 * tháng 7" sẽ ra 2 con số khác nhau.
 */
export default async function AdvanceDeductionsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ anchor?: string }>
}) {
  const { locale } = await params
  setRequestLocale(locale)
  const { anchor: rawAnchor } = await searchParams
  const t = await getTranslations({ locale, namespace: 'advanceDeductions' })

  const [items, settings] = await Promise.all([
    apiFetch<AdvanceDeduction[]>('/advance-deductions'),
    apiFetch<UserSetting[]>('/user-settings'),
  ])

  const payPeriodEndDay = readPayPeriodEndDay(settings)
  const span = resolveMonthSpan(parseAnchor(rawAnchor), payPeriodEndDay)
  const prev = shiftMonthSpan(span, payPeriodEndDay, -1)
  const next = shiftMonthSpan(span, payPeriodEndDay, 1)

  // Lọc + sắp ở server: danh sách backend trả đã `date DESC, created_at DESC`,
  // nhưng vẫn sắp lại để không phụ thuộc ngầm vào thứ tự của endpoint (REQ-1 nói
  // rõ "theo ngày giảm dần" — đó là yêu cầu của trang, không phải của API).
  const inSpan = items
    .filter((item) => isWithinSpan(item.date, span))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))

  // Chuỗi kỳ resolve TẠI SERVER rồi truyền xuống — cùng cách `StatsSummary` làm,
  // và cùng lý do: không nhồi namespace này vào `clientMessages` của layout (nó
  // sẽ vào payload của MỌI trang).
  const label = monthSpanLabelParts(span)
  const periodLabel = hasCustomPayPeriod(payPeriodEndDay)
    ? t('periodCustom', {
        month: label.month,
        year: label.year,
        start: label.startShort,
        end: label.endShort,
      })
    : t('periodDefault', { month: label.month, year: label.year })

  // Ngày mặc định của form thêm mới: hôm nay nếu hôm nay thuộc kỳ đang xem, còn
  // không thì ngày cuối kỳ. Tránh việc xem kỳ tháng trước rồi thêm khoản mới lại
  // rơi vào tháng này — người dùng sẽ không thấy nó trong danh sách vừa thêm.
  const today = todayLocalIso()
  const defaultDate = isWithinSpan(today, span) ? today : span.end

  return (
    <>
      <h1>{t('title')}</h1>
      <AdvanceDeductionManager
        locale={locale}
        items={inSpan}
        prevHref={`/advance-deductions?anchor=${prev.start}`}
        nextHref={`/advance-deductions?anchor=${next.start}`}
        defaultDate={defaultDate}
        periodLabel={periodLabel}
      />
    </>
  )
}
