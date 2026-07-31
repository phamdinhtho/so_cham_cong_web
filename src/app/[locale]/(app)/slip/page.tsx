import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { WorkSlip } from '@/components/WorkSlip'
import { apiFetch } from '@/lib/api'
import { requireSession } from '@/lib/require-session'
import type {
  AdvanceDeduction,
  Allowance,
  AuthUser,
  DayOff,
  Entry,
  UserSetting,
  WorkType,
  Workplace,
  WorkplaceRate,
} from '@/lib/models'
import {
  buildRateLookup,
  computePeriodStats,
  hasCustomPayPeriod,
  isWithinSpan,
  monthSpanLabelParts,
  parseAnchor,
  readPayPeriodEndDay,
  resolveMonthSpan,
  resolveUnitRate,
} from '@/lib/stats'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'slip' })
  return { title: t('metaTitle') }
}

/**
 * **Phiếu công** (P11) — bảng công của kỳ, tối ưu để **in / lưu PDF** rồi gửi cho
 * chủ qua Zalo/Messenger.
 *
 * ## Vì sao là `@media print`, không phải sinh PDF
 *
 * Bản app dựng phiếu bằng cách **capture widget Flutter thành PNG rồi nhúng vào
 * PDF** — và đánh đổi đã ghi rõ trong spec: **chữ trong PDF không chọn/copy
 * được**, cộng bẫy font tiếng Việt của thư viện `pdf`.
 *
 * Web có sẵn HTML + CSS, nên chỉ cần một stylesheet in:
 *   - **Chữ chọn/copy được** trong PDF → tốt hơn bản app, không phải bằng.
 *   - **Không thêm dependency nào** (không `puppeteer`, không canvas, không pdf lib).
 *   - Không có bẫy font: font đã là font của trang.
 *
 * Đánh đổi thành thật: người dùng phải đi qua hộp thoại In của browser thay vì
 * một chạm "chia sẻ", và lề/khổ giấy do browser quyết. Với ca dùng thật (gửi bảng
 * công cho chủ) thì đó là đổi rẻ.
 *
 * `?hideMoney=1` — P11 nói rõ: nhiều người chỉ muốn gửi để đối chiếu **số ngày**,
 * không muốn lộ đơn giá/thu nhập.
 *
 * Không có `export const dynamic = 'error'`: trang đọc cookie session.
 */
export default async function SlipPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ anchor?: string; hideMoney?: string }>
}) {
  const { locale } = await params
  setRequestLocale(locale)
  const { anchor: rawAnchor, hideMoney } = await searchParams
  const t = await getTranslations({ locale, namespace: 'slip' })

  const [
    entries,
    workTypes,
    settings,
    advanceDeductions,
    allowances,
    dayOffs,
    workplaceRates,
    workplaces,
    user,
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
      apiFetch<AuthUser>('/auth/me'),
    ]),
  )

  const payPeriodEndDay = readPayPeriodEndDay(settings)
  const span = resolveMonthSpan(parseAnchor(rawAnchor), payPeriodEndDay)

  // 🔴 Cùng `computePeriodStats`, đủ 7 tham số — phiếu công là thứ người dùng mang
  // đi đối soát với chủ, nên nó tuyệt đối không được lệch với Đối soát.
  const stats = computePeriodStats(
    entries,
    workTypes,
    span,
    advanceDeductions,
    allowances,
    dayOffs,
    workplaceRates,
  )

  const workTypeById = new Map(workTypes.map((w) => [w.id, w]))
  const workplaceById = new Map(workplaces.map((w) => [w.id, w]))
  const ratesByPair = buildRateLookup(workplaceRates)

  const rows = entries
    .filter((e) => isWithinSpan(e.date, span))
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((entry) => {
      const workType = workTypeById.get(entry.work_type_id)
      return {
        id: entry.id,
        date: entry.date,
        workTypeName: workType?.name ?? t('unknownWorkType'),
        hours: entry.hours,
        // Số công của TỪNG dòng, cùng công thức `computePeriodStats` dùng —
        // `coefficient × (hours / standard_hours)`. `standard_hours <= 0` thì bỏ
        // qua thay vì chia cho 0 (khớp cách `computePeriodStats` xử lý).
        workUnits:
          workType && workType.standard_hours > 0
            ? workType.coefficient * (entry.hours / workType.standard_hours)
            : 0,
        income:
          workType && workType.standard_hours > 0
            ? workType.coefficient *
              (entry.hours / workType.standard_hours) *
              resolveUnitRate(workType, entry.workplace_id, ratesByPair)
            : 0,
        workplaceName: entry.workplace_id
          ? (workplaceById.get(entry.workplace_id)?.name ?? null)
          : null,
        note: entry.note,
      }
    })

  const label = monthSpanLabelParts(span)
  const periodLabel = hasCustomPayPeriod(payPeriodEndDay)
    ? t('periodCustom', {
        month: label.month,
        year: label.year,
        start: label.startShort,
        end: label.endShort,
      })
    : t('periodDefault', { month: label.month, year: label.year })

  return (
    <WorkSlip
      locale={locale}
      personName={user.full_name ?? user.user_name}
      periodLabel={periodLabel}
      spanStart={span.start}
      rows={rows}
      stats={stats}
      hideMoney={hideMoney === '1'}
      showWorkplaceColumn={workplaces.length > 0}
    />
  )
}
