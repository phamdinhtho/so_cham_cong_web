import { getTranslations } from 'next-intl/server'
import { NextResponse, type NextRequest } from 'next/server'
import { ADVANCE_DEDUCTIONS_PATH, apiFetch } from '@/lib/api'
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
  advanceDeductionOverlapsSpan,
  computePeriodStats,
  deductionRuleLabel,
  isWithinSpan,
  parseAnchor,
  readPayPeriodEndDay,
  resolveMonthSpan,
  resolveUnitRate,
  buildRateLookup,
} from '@/lib/stats'

/**
 * Xuất CSV bảng công của một kỳ (P4).
 *
 * **Là Route Handler, không phải Server Action**: đây là một lượt **tải file** —
 * browser điều hướng tới URL và nhận `Content-Disposition: attachment`. Server
 * Action không trả được file cho browser tải trực tiếp.
 *
 * Đặt dưới `/bff/*` để nằm ngoài locale routing (giống `bff/contact`,
 * `bff/newsletter`); `locale` truyền qua query param vì chuỗi tiêu đề cột cần
 * song ngữ.
 *
 * 🔴 **Số trong CSV phải khớp Đối soát.** Vì vậy file này gọi **đúng**
 * `computePeriodStats` với đủ 7 tham số thay vì tự cộng lại — tự tính là cách
 * chắc chắn nhất để CSV và màn hình ra 2 con số khác nhau, và người dùng phát
 * hiện ra đúng lúc họ mang file đi đối soát với chủ.
 *
 * Định dạng cột giữ **khớp bản app** (`export_service.dart#exportMonthCsv`) để
 * cùng một tài khoản xuất từ 2 nơi ra file đọc được như nhau.
 */
export async function GET(req: NextRequest): Promise<NextResponse> {
  const locale = req.nextUrl.searchParams.get('locale') === 'en' ? 'en' : 'vi'
  const rawAnchor = req.nextUrl.searchParams.get('anchor') ?? undefined

  const t = await getTranslations({ locale, namespace: 'csv' })
  // Nhãn quy tắc khoản trừ dùng CHUNG chuỗi với màn hình (namespace advanceDeductions).
  const tAd = await getTranslations({ locale, namespace: 'advanceDeductions' })

  let entries: Entry[]
  let workTypes: WorkType[]
  let settings: UserSetting[]
  let advanceDeductions: AdvanceDeduction[]
  let allowances: Allowance[]
  let dayOffs: DayOff[]
  let workplaceRates: WorkplaceRate[]
  let workplaces: Workplace[]
  try {
    ;[entries, workTypes, settings, advanceDeductions, allowances, dayOffs, workplaceRates, workplaces] =
      await Promise.all([
        apiFetch<Entry[]>('/entries'),
        apiFetch<WorkType[]>('/work-types'),
        apiFetch<UserSetting[]>('/user-settings'),
        apiFetch<AdvanceDeduction[]>(ADVANCE_DEDUCTIONS_PATH),
        apiFetch<Allowance[]>('/allowances'),
        apiFetch<DayOff[]>('/day-offs'),
        apiFetch<WorkplaceRate[]>('/workplace-rates'),
        apiFetch<Workplace[]>('/workplaces'),
      ])
  } catch {
    // Hết session / backend lỗi → 401 chứ không trả file rỗng: một file CSV
    // trắng tải về thành công là tệ hơn một lỗi rõ ràng.
    return NextResponse.json({ success: false, error: { code: 'WEB_UNAUTHORIZED' } }, { status: 401 })
  }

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

  const workTypeById = new Map(workTypes.map((w) => [w.id, w]))
  const workplaceById = new Map(workplaces.map((w) => [w.id, w]))
  const ratesByPair = buildRateLookup(workplaceRates)
  // Cột "Nơi làm việc" chỉ xuất hiện khi thật sự có nơi — file của người chỉ làm
  // một chỗ không nên mọc thêm một cột rỗng. Khớp `showWorkplace` bên app.
  const showWorkplace = workplaces.length > 0

  const inSpan = entries
    .filter((e) => isWithinSpan(e.date, span))
    .sort((a, b) => a.date.localeCompare(b.date))
  const adsInSpan = advanceDeductions
    // Overlap chứ không isWithinSpan(date): khoản trừ theo ngày bắt đầu kỳ trước vẫn thuộc kỳ này.
    .filter((a) => advanceDeductionOverlapsSpan(a, span))
    .sort((a, b) => a.date.localeCompare(b.date))

  const num = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 })
  const money = (value: number) => new Intl.NumberFormat(locale).format(Math.round(value))
  const ddMMyyyy = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`
  const pct = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 })
  const ruleLabel = (item: AdvanceDeduction) =>
    deductionRuleLabel(item, {
      percent: (value) => tAd('rulePercent', { value }),
      dailyPercent: (value) => tAd('ruleDailyPercent', { value }),
      dailyAmount: (value) => tAd('ruleDailyAmount', { value }),
      rangeFromTo: (from, to) => tAd('rangeFromTo', { from, to }),
      rangeFrom: (from) => tAd('rangeFrom', { from }),
      percentText: (value) => pct.format(value),
      moneyText: (value) => money(value),
      date: ddMMyyyy,
    })

  const rows: string[][] = [
    [
      t('date'),
      t('workType'),
      t('coefficient'),
      t('hours'),
      t('rate'),
      t('note'),
      ...(showWorkplace ? [t('workplace')] : []),
    ],
    ...inSpan.map((entry) => {
      const workType = workTypeById.get(entry.work_type_id)
      return [
        ddMMyyyy(entry.date),
        workType?.name ?? t('unknownWorkType'),
        num.format(workType?.coefficient ?? 0),
        num.format(entry.hours),
        // Đơn giá THỰC ÁP DỤNG cho buổi này (có thể là đơn giá riêng của cặp
        // nơi/loại công) — không phải `work_types.unit_rate`. Đây là cột app
        // không có; thêm vào vì đối soát với chủ thì đơn giá là thứ hay bị hỏi
        // nhất, mà nó có thể khác nhau giữa các dòng.
        workType ? money(resolveUnitRate(workType, entry.workplace_id, ratesByPair)) : '',
        entry.note ?? '',
        ...(showWorkplace
          ? [entry.workplace_id ? (workplaceById.get(entry.workplace_id)?.name ?? '') : '']
          : []),
      ]
    }),
    [],
    [t('totalWorkUnits'), num.format(stats.totalWorkUnits)],
  ]

  if (stats.dayOffCount > 0) {
    rows.push([], [t('dayOffs'), String(stats.dayOffCount)])
  }

  if (adsInSpan.length > 0) {
    rows.push([], [t('advanceDeductionHeader')])
    for (const item of adsInSpan) {
      rows.push([
        ddMMyyyy(item.date),
        item.type === 'advance' ? t('typeAdvance') : t('typeDeduction'),
        // Số đã QUY ĐỔI — mục % có amount = 0, không được in thẳng.
        money(stats.deductionById[item.id] ?? Number(item.amount)),
        [ruleLabel(item), item.note].filter(Boolean).join(' · '),
      ])
    }
  }

  // Bóc tách thu nhập, cùng thứ tự với "chuỗi tiền" ở Đối soát — người đọc file
  // và người xem màn hình thấy cùng một mạch tính.
  rows.push(
    [],
    [t('entriesIncome'), money(stats.entriesIncome)],
    [t('allowanceIncome'), money(stats.allowanceIncome)],
    [t('totalIncome'), money(stats.totalIncome)],
    [t('totalAdvances'), money(stats.totalAdvances)],
    [t('totalDeductions'), money(stats.totalDeductions)],
    [t('netIncome'), money(stats.netIncome)],
  )

  const csv = rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n')

  // 🔴 UTF-8 BOM là BẮT BUỘC, không phải tuỳ chọn: thiếu nó thì Excel trên
  // Windows đọc file như ANSI và mọi dấu tiếng Việt hiện thành ký tự rác. Bản app
  // cũng ghi BOM vì đúng lý do này (`export_service.dart`).
  const body = new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode(csv)])
  const fileName = `bao-cao-${span.start}-den-${span.end}.csv`

  return new NextResponse(body, {
    status: 200,
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="${fileName}"`,
      // Dữ liệu gắn với từng user → không được cache ở bất kỳ tầng nào.
      'cache-control': 'no-store',
    },
  })
}

/**
 * Escape một ô CSV theo RFC 4180.
 *
 * Bắt buộc vì ghi chú của người dùng có thể chứa dấu phẩy, dấu ngoặc kép hoặc
 * xuống dòng — không escape thì một ghi chú *"làm 2 ca, có nghỉ trưa"* sẽ tự tách
 * thành 2 cột và **đẩy lệch toàn bộ các cột sau nó** trên chính dòng đó.
 */
function escapeCsvCell(value: string): string {
  if (!/[",\r\n]/.test(value)) return value
  return `"${value.replace(/"/g, '""')}"`
}
