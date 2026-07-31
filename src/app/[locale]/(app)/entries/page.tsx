import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { PersonalScopeNotice } from '@/components/PersonalScopeNotice'
import { TimesheetPanel } from '@/components/TimesheetPanel'
import { apiFetch } from '@/lib/api'
import { requireSession } from '@/lib/require-session'
import type { DayOff, Entry, UserSetting, WorkType, Workplace } from '@/lib/models'
import {
  hasCustomPayPeriod,
  isWithinSpan,
  monthSpanLabelParts,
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
  const t = await getTranslations({ locale, namespace: 'timesheet' })
  return { title: t('metaTitle') }
}

/**
 * **Chấm công** — gộp `/entries` + `/day-offs` (yêu cầu 2026-07-30: ít màn hình,
 * mỗi màn thể hiện đầy đủ tính năng + số liệu liên quan).
 *
 * Route giữ nguyên `/entries` **có chủ đích**: trang chủ và `AppShell` (link
 * thương hiệu) đều trỏ tới nó. Đổi path chỉ để tên đẹp hơn sẽ tạo thêm link chết
 * cho một thứ vốn là chi tiết kỹ thuật — nhãn trên nav mới là cái người dùng thấy.
 *
 * Không có `export const dynamic = 'error'`: trang đọc cookie session.
 */
export default async function TimesheetPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ anchor?: string }>
}) {
  const { locale } = await params
  setRequestLocale(locale)
  const { anchor: rawAnchor } = await searchParams
  const t = await getTranslations({ locale, namespace: 'timesheet' })
  const tStats = await getTranslations({ locale, namespace: 'stats' })

  const [entries, workTypes, dayOffs, workplaces, settings] = await requireSession(locale, () =>
    Promise.all([
      apiFetch<Entry[]>('/entries'),
      apiFetch<WorkType[]>('/work-types'),
      apiFetch<DayOff[]>('/day-offs'),
      apiFetch<Workplace[]>('/workplaces'),
      apiFetch<UserSetting[]>('/user-settings'),
    ]),
  )

  const payPeriodEndDay = readPayPeriodEndDay(settings)
  const span = resolveMonthSpan(parseAnchor(rawAnchor), payPeriodEndDay)
  const prev = shiftMonthSpan(span, payPeriodEndDay, -1)
  const next = shiftMonthSpan(span, payPeriodEndDay, 1)

  const label = monthSpanLabelParts(span)
  const periodLabel = hasCustomPayPeriod(payPeriodEndDay)
    ? tStats('periodCustom', {
        month: label.month,
        year: label.year,
        start: label.startShort,
        end: label.endShort,
      })
    : tStats('periodDefault', { month: label.month, year: label.year })

  const entriesByDate = new Map<string, Entry[]>()
  for (const entry of entries) {
    if (!isWithinSpan(entry.date, span)) continue
    const list = entriesByDate.get(entry.date)
    if (list) list.push(entry)
    else entriesByDate.set(entry.date, [entry])
  }
  const dayOffByDate = new Map(
    dayOffs.filter((d) => isWithinSpan(d.date, span)).map((d) => [d.date, d]),
  )

  /*
   * Dựng MỌI ngày của kỳ ở server (mới nhất trước), không chỉ ngày có bản ghi —
   * đó là điểm chính khiến màn này khác bản `/entries` cũ: một ngày trống trước
   * đây là **vô hình**, không có chỗ nào bấm "chấm cho ngày này" / "đánh dấu nghỉ".
   *
   * Lặp bằng `Date` dựng theo giờ LOCAL, không `new Date(iso)` — chuỗi
   * `yyyy-MM-dd` bị parse như UTC nên lệch 1 ngày ở múi giờ VN.
   */
  const days: { date: string; entries: Entry[]; dayOff: DayOff | null }[] = []
  const [startYear, startMonth, startDay] = span.start.split('-').map(Number)
  const cursor = new Date(startYear, startMonth - 1, startDay)
  for (;;) {
    const iso = `${cursor.getFullYear()}-${`${cursor.getMonth() + 1}`.padStart(2, '0')}-${`${cursor.getDate()}`.padStart(2, '0')}`
    if (iso > span.end) break
    days.push({
      date: iso,
      entries: entriesByDate.get(iso) ?? [],
      dayOff: dayOffByDate.get(iso) ?? null,
    })
    cursor.setDate(cursor.getDate() + 1)
  }
  days.reverse()

  // `workplace` REQ-3.1 — nơi dùng gần nhất, tính trên TOÀN BỘ entry chứ không
  // chỉ kỳ đang xem: người mở kỳ tháng trước để chấm bù vẫn nên được điền sẵn nơi
  // họ đang làm, thay vì phải chọn lại.
  const lastUsedWorkplaceId =
    [...entries].reverse().find((e) => e.workplace_id != null)?.workplace_id ?? null

  return (
    <>
      <h1>{t('title')}</h1>
      <PersonalScopeNotice locale={locale} />
      <TimesheetPanel
        locale={locale}
        days={days}
        workTypes={workTypes}
        workplaces={workplaces.filter((wp) => !wp.is_archived)}
        prevHref={`/entries?anchor=${prev.start}`}
        nextHref={`/entries?anchor=${next.start}`}
        periodLabel={periodLabel}
        lastUsedWorkplaceId={lastUsedWorkplaceId}
      />
    </>
  )
}
