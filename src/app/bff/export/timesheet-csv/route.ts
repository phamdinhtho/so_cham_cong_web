import { getTranslations } from 'next-intl/server'
import { NextResponse, type NextRequest } from 'next/server'
import { apiFetch } from '@/lib/api'
import { ApiError } from '@/lib/api-types'
import {
  canExport,
  canSeeMoney,
  orgOvertimeConfig,
  orgPayPeriodEndDay,
  type OrgMember,
  type OrgMembership,
} from '@/lib/org'
import { groupAbsencesByMember, type OrgAbsence } from '@/lib/org-absences'
import type { OrgWorkType } from '@/lib/org-catalog'
import { canReadOrgRates, type OrgWorkplaceRate } from '@/lib/org-rates'
import {
  UNKNOWN_MEMBER_ROW_ID,
  buildTimesheetMatrix,
  dayColumnTotals,
  dayHeadLabel,
  formatIsoDate,
  hourlyMemberHours,
  nonPieceRateMemberIds,
  type OrgEntry,
} from '@/lib/org-timesheet'
import type { OrgWorkplace } from '@/lib/org-workplaces'
import { hourlyIncome, parseAnchor, resolveMonthSpan } from '@/lib/stats'

/**
 * Xuất CSV **bảng công ma trận** của tổ chức — người × ngày (O5 US-5.3,
 * `specs/org_timesheet_export/` W5+W6).
 *
 * **Là Route Handler, không phải Server Action**: đây là một lượt **tải file** — browser
 * điều hướng tới URL và nhận `Content-Disposition: attachment`. Server Action trả dữ
 * liệu về cho React, không trả được tệp tải xuống.
 *
 * Đặt dưới `/bff/*` để nằm ngoài locale routing (giống `entries-csv`, `activity-csv`);
 * `locale` đi qua query param vì tiêu đề cột cần song ngữ.
 *
 * ## 🔴 Route này TỰ KIỂM QUYỀN — khác `activity-csv`, đừng chép ghi chú của nó
 *
 * `activity-csv` mở đầu bằng *"**không** kiểm quyền ở đây, `GET /entry-audit-logs/export`
 * đã enforce `ROLES_THAT_CAN_EXPORT`"*. Lập luận đó **không áp dụng được ở đây**:
 *
 * | | `activity-csv` | file này |
 * |---|---|---|
 * | Nguồn | **một** endpoint xuất chuyên dụng | **ghép** từ 6 endpoint đọc thường |
 * | Backend enforce `canExport`? | ✅ | ❌ **không có endpoint nào để enforce** |
 *
 * Quản lý **đọc được** `/entries?scope=org` và `/work-types?scope=org` một cách hoàn
 * toàn hợp lệ. Nên nếu không tự chặn, một Quản lý gõ thẳng URL này sẽ **tải được bảng
 * công** — đúng thứ `ROLES_THAT_CAN_EXPORT` tồn tại để cấm (*"xuất file là mang dữ liệu
 * ra ngoài — chặt hơn xem trên màn hình"*).
 *
 * Không hiện nút là **bố cục**; `403` ở đây là **bảo mật**. Cần cả hai.
 *
 * ⚪ Đây **không** phải "tầng quyền thứ hai có thể lệch với chỗ thật" — ở đây không có
 * chỗ thật nào khác. Khi backend có endpoint xuất bảng công riêng, chuyển việc chặn về
 * đó và xoá đoạn này.
 */
export async function GET(req: NextRequest): Promise<NextResponse> {
  const locale = req.nextUrl.searchParams.get('locale') === 'en' ? 'en' : 'vi'
  const rawAnchor = req.nextUrl.searchParams.get('anchor') ?? undefined
  const rawWorkplace = req.nextUrl.searchParams.get('workplace') ?? undefined

  const t = await getTranslations({ locale, namespace: 'csvTimesheet' })

  try {
    const membership = await apiFetch<OrgMembership | null>('/organizations/me')
    if (!membership || !canExport(membership.role)) {
      return NextResponse.json(
        { success: false, error: { code: 'WEB_FORBIDDEN' } },
        { status: 403 },
      )
    }

    /*
     * Kỳ = kỳ lương **của tổ chức**, không phải `pay_period_end_day` của người đang
     * xem (đó là cài đặt P10 của từng cá nhân — hai Kế toán cùng tổ chức sẽ tải về hai
     * file khác nhau cho cùng một kỳ).
     *
     * 🔴 `parseAnchor(rawAnchor)`, **không** `parseAnchor(undefined)`: khoá cứng vào kỳ
     * đang chạy nghĩa là sang ngày đầu kỳ mới thì không xuất được bảng công của kỳ vừa
     * đóng — đúng lúc cần nhất, vì đối soát luôn diễn ra **sau** khi kỳ đã đóng. Lỗi này
     * đã xảy ra thật một lần ở O19 (`/slip`), sửa 2026-08-01.
     */
    const payPeriodEndDay = orgPayPeriodEndDay(membership)
    const span = resolveMonthSpan(parseAnchor(rawAnchor), payPeriodEndDay)

    const [members, entries, orgWorkTypes, memberRates, absences, workplaces] = await Promise.all([
      apiFetch<OrgMember[]>('/organizations/members'),
      apiFetch<OrgEntry[]>(
        // org_branches REQ-8 — lọc TẠI MÁY CHỦ. Được ở đây vì cả file chỉ nói về MỘT chi
        // nhánh; khác /overview, nơi bảng đối chiếu ca cần danh sách đầy đủ.
        `/entries?scope=org&from=${span.start}&to=${span.end}${
          rawWorkplace === undefined ? '' : `&workplace=${encodeURIComponent(rawWorkplace)}`
        }`,
      ),
      apiFetch<OrgWorkType[]>('/work-types?scope=org'),
      /*
       * 🔴 Đơn giá riêng theo người — tầng 3 của `resolve_rate`. Thiếu nó thì cột thu
       * nhập tính bằng đơn giá **chung**, tức **file sai số tiền** với tổ chức đã khai
       * đơn giá riêng. Giữ `canReadOrgRates` dù cả hai vai xuất được đều đọc được: khi
       * danh sách vai đổi, chỗ này không được thành 403 làm vỡ cả file.
       */
      canReadOrgRates(membership.role)
        ? apiFetch<OrgWorkplaceRate[]>('/workplace-rates?scope=org')
        : Promise.resolve([] as OrgWorkplaceRate[]),
      apiFetch<OrgAbsence[]>(`/member-absences?from=${span.start}&to=${span.end}`),
      // Chỉ để đặt TÊN công trình lên tiêu đề file; việc lọc không cần danh sách này.
      apiFetch<OrgWorkplace[]>('/workplaces?scope=org'),
    ])

    // Ba trạng thái, giữ nguyên ngữ nghĩa của `/overview`: `undefined` = tất cả ·
    // `null` = chưa gán · id = công trình đó.
    const selectedWorkplace =
      rawWorkplace === undefined ? undefined : rawWorkplace === 'none' ? null : rawWorkplace
    /*
     * 🔴 KHÔNG lọc lại ở đây — máy chủ đã lọc (REQ-8). Giữ `filterEntriesByWorkplace`
     * thêm một lượt là lọc hai lần: vô hại hôm nay, nhưng nó nói sai rằng bộ lọc nằm ở
     * client, và người sửa sau sẽ đi tìm lý do.
     *
     * `selectedWorkplace` vẫn cần cho **tiêu đề** của file CSV bên dưới.
     */
    const visibleEntries = entries

    const withMoney = canSeeMoney(membership.role)
    const monthlyIds = new Set(
      members.filter((m) => m.salary_model === 'MONTHLY').map((m) => m.id),
    )
    const absentDaysByMember = new Map(
      [...groupAbsencesByMember(absences)].map(([id, list]) => [
        id,
        new Set(list.map((a) => a.date)),
      ]),
    )

    /*
     * O22 — nhóm lương GIỜ: giờ theo ngày + tổng giờ + tiền (`hourlyIncome`, cùng hàm
     * với màn hình và `/reconcile`/`/slip`). Cùng cấu trúc với `OrgTimesheetMatrix`.
     */
    const ot = orgOvertimeConfig(membership)
    const hourlyData = new Map<
      string,
      { totalHours: number; hoursByDay: Map<string, number>; income: number | null }
    >()
    for (const member of members) {
      if (member.salary_model !== 'HOURLY') continue
      const { totalHours, hoursByDay, weightedByDay } = hourlyMemberHours(visibleEntries, member, span)
      const income =
        withMoney && typeof member.hourly_rate === 'number'
          ? hourlyIncome({
              entries: [...hoursByDay].map(([date, hours]) => ({ date, hours, weighted_hours: weightedByDay.get(date) })),
              hourlyRate: member.hourly_rate,
              otThresholdHours: ot.thresholdHours,
              otMultiplier: ot.multiplier,
              rateScheme: ot.rateScheme,
            })
          : null
      hourlyData.set(member.id, { totalHours, hoursByDay, income })
    }

    /*
     * 🔴 `buildTimesheetMatrix` là NGUỒN DUY NHẤT của mọi con số trong file này — không
     * cộng lại một bản thứ hai ở đây. Tự tính là cách chắc chắn nhất để CSV và màn hình
     * ra hai con số khác nhau, và người dùng phát hiện đúng lúc mang file đi đối soát.
     * Cùng bài học đã ghi ở `entries-csv`. Danh sách loại khỏi tổng dùng
     * `nonPieceRateMemberIds` — cùng hàm với màn hình.
     */
    const matrix = buildTimesheetMatrix(visibleEntries, orgWorkTypes, members, span, {
      withMoney,
      memberRates,
      excludeFromTotalsMemberIds: nonPieceRateMemberIds(members),
    })
    const columnTotals = dayColumnTotals(matrix)

    const decimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 })
    const money = new Intl.NumberFormat(locale)
    const NA = t('notApplicable')

    const workplaceTitle =
      selectedWorkplace === undefined
        ? t('workplaceAll')
        : selectedWorkplace === null
          ? t('workplaceNone')
          : (workplaces.find((w) => w.id === selectedWorkplace)?.name ?? selectedWorkplace)

    const rows: string[][] = [
      [t('titleOrg'), membership.organization.name],
      [t('titlePeriod'), `${formatIsoDate(span.start, locale)} – ${formatIsoDate(span.end, locale)}`],
      [t('titleWorkplace'), workplaceTitle],
      [],
      [
        t('colMember'),
        t('colSalaryModel'),
        ...matrix.days.map((day) => dayHeadLabel(day, span)),
        t('colTotalWorkUnits'),
        // Cột tiền chỉ tồn tại khi người xem được thấy tiền. **Không** render rồi để
        // trống — một cột "Thu nhập" toàn ô rỗng đọc thành "chưa ai có thu nhập".
        ...(withMoney ? [t('colIncome')] : []),
      ],
    ]

    for (const row of matrix.rows) {
      const monthly = monthlyIds.has(row.id)
      const hourlyRow = hourlyData.get(row.id)
      const absentDays = monthly ? absentDaysByMember.get(row.id) : undefined

      rows.push([
        row.id === UNKNOWN_MEMBER_ROW_ID ? t('unknownMember') : (row.memberName ?? ''),
        monthly ? t('salaryModelMonthly') : hourlyRow ? t('salaryModelHourly') : '',
        ...row.cells.map((cell, index) => {
          /*
           * Với nhóm lương tháng, thông tin của một ngày không phải *"làm bao nhiêu"* mà
           * là *"có vắng không"* — cùng luật với ô trên màn hình.
           */
          if (monthly) return absentDays?.has(matrix.days[index]) ? t('absentMark') : ''
          if (cell === null) return '' // không có bản ghi ⇒ TRỐNG, không `0` (REQ-3.1)
          if (hourlyRow) {
            /* O22 — ô của nhóm giờ là GIỜ THÔ, không phải công quy đổi. */
            const dayHours = hourlyRow.hoursByDay.get(matrix.days[index])
            return dayHours === undefined ? t('unconvertibleMark') : decimal.format(dayHours)
          }
          return cell.workUnits === undefined
            ? t('unconvertibleMark') // có bản ghi nhưng không quy đổi được (REQ-3.2)
            : decimal.format(cell.workUnits)
        }),
        /*
         * 🔴 Nhóm lương tháng ⇒ `—`, không phải `0`: thu nhập của họ **không đến từ bảng
         * này** (nó là `lương cơ bản − ngày vắng`, do `monthlySalaryIncome()` sở hữu).
         * Một con số ở đây là con số **thứ hai** cho cùng một người, cùng một kỳ.
         *
         * Nhóm lương giờ ⇒ "X giờ" — đơn vị KHÁC cột công quy đổi (OQ-1 của O22), nói
         * ra ngay trong ô để người mở file không cộng giờ với công.
         */
        monthly
          ? NA
          : hourlyRow
            ? hourlyRow.totalHours === 0
              ? ''
              : t('hoursUnit', { n: decimal.format(hourlyRow.totalHours) })
            : row.total.workUnits === undefined
              ? ''
              : decimal.format(row.total.workUnits),
        ...(withMoney
          ? [
              monthly
                ? NA
                : hourlyRow
                  ? hourlyRow.income === null
                    ? NA
                    : money.format(Math.round(hourlyRow.income))
                  : row.total.income === undefined
                    ? row.total.unpricedCount > 0
                      ? t('unconvertibleMark')
                      : ''
                    : money.format(Math.round(row.total.income)),
            ]
          : []),
      ])
    }

    // Tổng theo từng ngày — thứ bảng trên màn hình cố ý để dành cho O5 (REQ-8).
    rows.push([
      t('rowDayTotal'),
      '',
      ...columnTotals.map((total) => (total === undefined ? '' : decimal.format(total))),
      '',
      ...(withMoney ? [''] : []),
    ])

    rows.push([
      t('rowGrandTotal'),
      '',
      ...matrix.days.map(() => ''),
      matrix.totals.workUnits === undefined ? '' : decimal.format(matrix.totals.workUnits),
      ...(withMoney
        ? [matrix.totals.income === undefined ? '' : money.format(Math.round(matrix.totals.income))]
        : []),
    ])

    const csv = rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n')

    // 🔴 UTF-8 BOM là BẮT BUỘC, không phải tuỳ chọn: thiếu nó thì Excel trên Windows đọc
    // file như ANSI và mọi dấu tiếng Việt hiện thành ký tự rác — tức file vô dụng với
    // đúng người dùng nó. Cùng lý do `entries-csv`, `activity-csv` và bản app đều ghi BOM.
    const body = new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode(csv)])
    // Tên file **không dấu** (chốt OQ2): tên có dấu đi qua `Content-Disposition` cần mã
    // hoá RFC 5987 và trình duyệt/OS xử lý không đồng đều.
    const fileName = `bang-cong-${span.start}-den-${span.end}.csv`

    return new NextResponse(body, {
      status: 200,
      headers: {
        'content-type': 'text/csv; charset=utf-8',
        'content-disposition': `attachment; filename="${fileName}"`,
        // Dữ liệu gắn với từng tổ chức **và** từng vai → không cache ở bất kỳ tầng nào.
        'cache-control': 'no-store',
      },
    })
  } catch (error) {
    /*
     * 🔴 **Không dùng `requireSession`** ở đây: nó `redirect()` sang `/login`, đúng cho
     * một page nhưng sai cho một lượt tải file — browser sẽ lưu **trang HTML đăng nhập**
     * mang đuôi `.csv`. Một file rỗng/rác tải về "thành công" tệ hơn một lỗi rõ ràng.
     */
    if (error instanceof ApiError && error.status === 401) {
      return NextResponse.json({ success: false, error: { code: 'WEB_UNAUTHORIZED' } }, { status: 401 })
    }
    throw error
  }
}

/**
 * Escape một ô CSV theo RFC 4180.
 *
 * Bắt buộc cho **mọi** ô: tên nhân sự và tên công trình là **chữ người dùng tự nhập**,
 * nên dấu phẩy là chuyện sớm muộn. Một ô không escape làm **lệch toàn bộ các cột phía
 * sau** trên chính dòng đó — và với bảng 31 cột ngày thì không ai nhìn ra ngay.
 */
function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`
  return value
}
