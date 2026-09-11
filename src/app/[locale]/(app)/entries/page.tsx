import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { Link } from '@/i18n/navigation'
import { TimesheetPanel } from '@/components/TimesheetPanel'
import { apiFetch } from '@/lib/api'
import { resolveAppMode } from '@/lib/mode-server'
import { canWriteEntries, orgPayPeriodEndDay, type OrgMember, type OrgMembership } from '@/lib/org'
import { canApproveEntries, effectiveApprovalMode } from '@/lib/org-approval'
import { OrgApprovalQueue, type ApprovalQueueItem } from './OrgApprovalQueue'
import { OrgDisputeQueue } from './OrgDisputeQueue'
import { pendingDisputes, type EntryDispute } from '@/lib/org-disputes'
import { OrgLeaveQueue } from './OrgLeaveQueue'
import { OrgLeaveForm } from './OrgLeaveForm'
import {
  approvedLeaveDays,
  pendingLeaves,
  type LeaveBalance,
  type LeaveRequest,
} from '@/lib/org-leave'
import type { OrgWorkType } from '@/lib/org-catalog'
import type { OrgAbsence } from '@/lib/org-absences'
import type { OrgEntry } from '@/lib/org-timesheet'
import { branchLabelKey } from '@/lib/org-workplaces'
import type { OrgWorkplace } from '@/lib/org-workplaces'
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
  todayLocalIso,
} from '@/lib/stats'
import type { PeriodLock } from '@/lib/org-period-lock'
import { OrgDayEntries } from './OrgDayEntries'
import { OrgClockCard } from './OrgClockCard'
import { hhmmFromIso } from '@/lib/org-shift'
import s from './OrgDayEntries.module.css'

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
  searchParams: Promise<{ anchor?: string; date?: string }>
}) {
  const { locale } = await params
  setRequestLocale(locale)
  const { anchor: rawAnchor, date: rawDate } = await searchParams

  /*
   * ── Rẽ theo chế độ TRƯỚC khi gọi API, cùng khuôn `/overview`, `/settings`, `/slip` ──
   *
   * Nhánh cá nhân dưới đây gọi **5** endpoint mà chế độ Tổ chức không dùng cái nào.
   *
   * Vì sao **cùng route** `/entries` chứ không phải `/team-attendance`: với người dùng
   * chỉ có **một** việc gọi là "chấm công", và `lib/nav.ts` đã có khoá `entries` cho
   * **mọi** chế độ. Route thứ hai sẽ buộc thêm một mục nav chỉ hiện ở một chế độ, hoặc
   * một mục nav dẫn tới trang trống.
   */
  if ((await resolveAppMode()) === 'org') {
    return <OrgDayEntriesSection locale={locale} rawDate={rawDate} />
  }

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
      {/*
        📌 `<PersonalScopeNotice />` ĐÃ RÚT khỏi route này 2026-07-31
        (`org_attendance_entry` W6).

        Dải băng *"đang xem dữ liệu cá nhân, không phải của tổ chức"* tồn tại **chỉ vì**
        `/entries` chưa có bản tổ chức. Giờ nó có (xem `OrgDayEntriesSection` cuối file)
        — nên hiện dải băng đó ở đây sẽ **nói sai**: người ở chế độ Tổ chức không bao
        giờ tới được nhánh này.

        Component vẫn còn và vẫn dùng ở `/reconcile` (đối soát chưa có bản tổ chức).
      */}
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

/**
 * Nhánh **chế độ Tổ chức** của `/entries` — **chấm công đội**
 * (`../../../../../../specs/org_attendance_entry/`).
 *
 * Là hàm riêng trong cùng file, không phải file mới: nó chỉ lấy dữ liệu rồi giao cho
 * `OrgDayEntries` render — cùng khuôn `OrgOverviewSection` ở `/overview` và
 * `OrgSlipSection` ở `/slip`.
 */
async function OrgDayEntriesSection({ locale, rawDate }: { locale: string; rawDate?: string }) {
  /*
   * `tOrg`, KHÔNG phải `t` — nhánh cá nhân phía trên đã dùng `t` cho namespace
   * `timesheet`.
   *
   * `scripts/check-messages.mjs` (kiểm tra 5) dò biến ↔ namespace bằng regex **không
   * có phạm vi**: hai lần khai `const t` với hai namespace khác nhau trong cùng một
   * file làm nó **bỏ qua trọn file**, tức mọi khoá của cả trang mất lớp kiểm tra đó.
   */
  const tOrg = await getTranslations({ locale, namespace: 'org' })

  const membership = await requireSession(locale, () =>
    apiFetch<OrgMembership | null>('/organizations/me'),
  )

  // Bật chế độ Tổ chức mà chưa thuộc tổ chức nào là trạng thái **hợp lệ**, không phải
  // lỗi — cùng khuôn `/overview`. Không tự chuyển hướng: bị đẩy sang URL khác thì người
  // dùng không hiểu chuyện gì vừa xảy ra.
  if (!membership) {
    return (
      <div className={s.empty}>
        <h1 className={s.title}>{tOrg('onboardTitle')}</h1>
        <p>{tOrg('dashboardNoOrg')}</p>
        <Link className={s.cta} href="/org">
          {tOrg('dashboardNoOrgCta')}
        </Link>
      </div>
    )
  }

  /*
   * 🔴 Kẹp ngày về **≤ hôm nay** ở server (Open Question 3, đã chốt: chặn ngày tương lai).
   *
   * `max` trên `<input type="date">` chỉ là gợi ý — gõ tay `?date=2027-01-01` vẫn vào
   * được. Nên phải kẹp ở đây, và **nói ra** bằng `futureBlocked` chứ không im lặng đổi
   * ngày: người dùng yêu cầu một ngày rồi thấy ngày khác mà không có lời giải thích sẽ
   * tưởng trang bị lỗi.
   *
   * ⚠️ `todayLocalIso()`, **không** `new Date()`: trên Vercel server chạy **UTC**, nên
   * 00:00-07:00 giờ Việt Nam sẽ trả ngày **hôm trước** — và ta sẽ chặn oan chính hôm
   * nay. Đây là lệch **đã biết** của repo, dùng lại helper thay vì phát minh cách thứ hai.
   *
   * ⚪ Bảng công là **chứng từ** hai bên ký khi tranh chấp; đánh dấu một người "có mặt"
   * ở ngày chưa xảy ra là ghi một sự việc chưa có thật. Lập kế hoạch ca là **O23**.
   * Server **không** chặn — đây là luật *toàn vẹn tài liệu*, không phải *bảo mật*.
   */
  const todayIso = todayLocalIso()
  const requested = rawDate && /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : todayIso
  const futureBlocked = requested > todayIso
  const date = futureBlocked ? todayIso : requested

  /*
   * BA lời gọi trong MỘT `Promise.all`, đúng khuôn `/overview` và `/slip`.
   *
   * 🔴 `from` = `to` = **đúng một ngày**. Màn này không cần cả tháng; tải cả tháng để
   * hiện một ngày là kéo về ~30× dữ liệu không dùng.
   *
   * ⚪ **KHÔNG** gọi `/workplace-rates?scope=org` — khác `/overview` và `/slip`. Màn này
   * nhập giờ và loại công, **không hiện tiền**, nên rủi ro lộ tiền với Quản lý bằng 0.
   * (Nếu sau này thêm "tiền xem trước" thì **phải** thêm lời gọi đó, nếu không số sẽ
   * tính bằng đơn giá **chung** → sai với tổ chức đã khai đơn giá riêng.)
   */
  /*
   * ⚠️ Tới 2026-08-03 lời gọi này nằm sau cờ `orgV2Enabled()`: backend **đang chạy** mà
   * chưa deploy A5 trả **200 OK kèm công trình CÁ NHÂN của người gọi**, không 400, không
   * 404. Cờ đã bị xoá ⇒ backend đang chạy **bắt buộc** phải có A5.
   *
   * 🔴 Ở màn này hậu quả nếu điều đó sai nặng hơn màn Thiết lập — nó không chỉ *hiện
   * sai*, nó **ghi sai**: người dùng gán một `workplace_id` thuộc về chính họ vào bản ghi
   * công của cả đội.
   */
  const [members, workTypes, entries, absences, workplaces, periodLock, recentEntries] = await requireSession(locale, () =>
    Promise.all([
      apiFetch<OrgMember[]>('/organizations/members'),
      apiFetch<OrgWorkType[]>('/work-types?scope=org'),
      apiFetch<OrgEntry[]>(`/entries?scope=org&from=${date}&to=${date}`),
      /*
       * Lời gọi **thứ tư, thêm cho O17**: ngày vắng bị trừ lương của đúng ngày này.
       *
       * Cùng `from`=`to` như `/entries` — màn này hỏi về **một ngày**.
       */
      apiFetch<OrgAbsence[]>(`/member-absences?from=${date}&to=${date}`),
      /*
       * Lời gọi **thứ năm, thêm cho O12** — W8.
       *
       * ⚠️ **KHÔNG** lọc `is_archived` ở đây. `OrgEntryRowForm` cần cả hàng đã lưu trữ
       * để giữ nguyên công trình của một bản ghi cũ đang trỏ tới nó; lọc ở đây thì
       * `<select>` tự nhảy sang mục khác và một lần Lưu bình thường sẽ **âm thầm đổi
       * công trình**. Nó tự lọc cho ô tạo-mới.
       */
      apiFetch<OrgWorkplace[]>('/workplaces?scope=org'),
      /*
       * Lời gọi **thứ sáu, thêm cho O5b** — trạng thái khoá sổ (REQ-6.1).
       *
       * 🔴 `anchor=${date}` chứ **không** phải ngày hôm nay: màn này xem **theo ngày**, và
       * mở `/entries?date=` của tháng trước là chuyện bình thường. Lấy khoá của kỳ đang
       * chạy sẽ cho ra câu trả lời cho **một kỳ khác** — nút vẫn hiện trên một ngày đã bị
       * chốt, người dùng gõ xong mới nhận `ORG_010`.
       *
       * Server tự phân giải kỳ chứa `anchor`, nên truyền `date` là đủ — web không phải
       * tính lại ranh giới kỳ ở đây.
       *
       * `.catch(() => null)` chỉ cho đường **đọc**: backend chưa deploy (404) và "kỳ này
       * chưa khoá" phải cho cùng kết quả `null`, nếu không cả trang `/entries` vỡ.
       */
      apiFetch<PeriodLock | null>(`/period-locks/current?anchor=${date}`).catch(() => null),
      /*
       * Lời gọi **thứ bảy, thêm cho O23** — ca đang mở của CHÍNH người xem.
       *
       * 🔴 Khoảng `hôm-qua → hôm-nay` chứ không dùng lại `entries` của ngày
       * đang xem, vì hai lý do độc lập: (1) người dùng có thể đang xem một
       * ngày quá khứ mà thẻ Vào/Tan ca thì luôn nói về HÔM NAY; (2) ca qua
       * đêm mở từ 22:00 hôm qua có `date` = hôm qua (REQ-1.4) — chỉ tải hôm
       * nay là thẻ tưởng không có ca mở và mời người dùng vào ca lần hai
       * (server sẽ chặn bằng ORG_012, nhưng đó là trải nghiệm tồi).
       */
      apiFetch<OrgEntry[]>(
        `/entries?scope=org&from=${new Date(Date.parse(`${todayLocalIso()}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10)}&to=${todayLocalIso()}`,
      ),
    ]),
  )

  /*
   * Lời gọi **thứ tám** — `org_entry_approval` REQ-4: mọi bản ghi `pending` của
   * **kỳ chứa ngày đang xem** (không riêng ngày — bản ghi chờ của tuần trước
   * vẫn phải hiện, nếu không nó chỉ được thấy khi ai đó mở đúng ngày đó).
   *
   * Đây là nơi DUY NHẤT dùng filter `status` của contract (app lọc client-side
   * từ danh sách kỳ đã tải — design.mobile.md). Chỉ fetch khi vai được duyệt
   * (REQ-4.2): Member/Kế toán không thấy khối này thì đừng tốn một vòng mạng.
   */
  const approvalMode = effectiveApprovalMode(membership.organization)
  const canApprove = canApproveEntries(membership.role, approvalMode)
  const [py, pm, pd] = date.split('-').map(Number)
  const periodSpan = resolveMonthSpan(new Date(py, pm - 1, pd), orgPayPeriodEndDay(membership))
  const pendingEntries = canApprove
    ? await requireSession(locale, () =>
        apiFetch<OrgEntry[]>(
          `/entries?scope=org&status=pending&from=${periodSpan.start}&to=${periodSpan.end}`,
        ),
      )
    : []

  /*
   * Lời gọi **thứ chín** — O21. Server tự siết phạm vi theo vai (Nhân sự chỉ
   * nhận của chính mình), nên **không** rẽ nhánh theo vai ở đây.
   *
   * `.catch(() => [])` như đường đọc `period-locks`: backend chưa deploy O21 trả
   * 404, và một trang `/entries` vỡ vì thiếu một khối phụ là đánh đổi sai.
   */
  const disputes = await apiFetch<EntryDispute[]>(`/entry-disputes?scope=org`).catch(() => [])

  /*
   * Lời gọi **thứ mười và mười một** — O8. Cùng lối `.catch` như trên: backend
   * chưa deploy O8 thì hai khối đơn nghỉ vắng mặt, `/entries` vẫn chạy.
   *
   * `balance` là của **chính người xem**, kể cả khi họ là Chủ — Chủ cũng có
   * phép năm, và một trang chỉ cho người khác xin nghỉ là một trang thiếu.
   */
  const [leaves, leaveBalance] = await Promise.all([
    apiFetch<LeaveRequest[]>(`/leave-requests?scope=org`).catch(() => []),
    apiFetch<LeaveBalance | null>(`/leave-requests/balance?scope=org`).catch(() => null),
  ])
  const myLeaves = leaves.filter((l) => l.member.id === membership.member_id)
  const leaveDays = approvedLeaveDays(leaves)

  const memberNameById = new Map(members.map((m) => [m.id, m.display_name]))
  const workTypeNameById = new Map(workTypes.map((w) => [w.id, w.name]))
  const approvalItems: ApprovalQueueItem[] = pendingEntries
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((entry) => ({
      id: entry.id,
      date: entry.date,
      memberName:
        (entry.member_id ? memberNameById.get(entry.member_id) : undefined) ??
        tOrg('attendanceUnknownMember'),
      workTypeName: workTypeNameById.get(entry.work_type_id) ?? tOrg('attendanceUnknownWorkType'),
      hours: entry.hours,
      pendingSource: entry.pending_source ?? null,
      statusReason: entry.status_reason ?? null,
    }))

  // O23 — ca đang mở của chính người xem (nếu có), cho thẻ Vào/Tan ca.
  const openEntry =
    recentEntries.find((e) => e.member_id === membership.member_id && e.is_open) ?? null

  return (
    <>
      {/*
        Kế toán là vai QUAN SÁT — không có nút chấm (ma trận quyền O1).

        🔴 `org_operating_mode` REQ-2 — tổ chức tắt đường TỰ CHẤM thì thẻ này
        cũng không hiện. Web chỉ có MỘT bề mặt tự chấm (khác app: bên đó còn
        nút "Chấm công hôm nay" ở footer), nên một điều kiện ở đây là đủ.
      */}
      {membership.role !== 'ACCOUNTANT' &&
      membership.organization.self_clock_enabled !== false ? (
        <OrgClockCard
          openShift={
            openEntry
              ? {
                  id: openEntry.id,
                  // O6a — chiều Tan ca cũng đòi vị trí nếu ca bật cờ.
                  requireLocation:
                    workTypes.find((w) => w.id === openEntry.work_type_id)
                      ?.require_location === true,
                  clockInHhmm: hhmmFromIso(openEntry.clock_in),
                  lateMinutes: openEntry.late_minutes ?? 0,
                  missingClockOut: openEntry.missing_clock_out ?? false,
                }
              : null
          }
          workTypes={workTypes
            .filter((w) => !w.is_archived)
            .map((w) => ({
              id: w.id,
              name: w.name,
              requireLocation: w.require_location === true,
            }))}
        />
      ) : null}
      {/* REQ-4.2 — vai không được duyệt thì KHÔNG render, không disable. */}
      {canApprove && <OrgApprovalQueue items={approvalItems} />}
      {/*
        O21 — khối báo sai nằm NGAY CẠNH khối duyệt: luật của spec là người quản
        lý chỉ nên có một chỗ để xử lý mọi việc. Ranh giới là `canWriteEntries`,
        KHÔNG `canApprove` — kết cục thật của một báo sai là sửa bản ghi.
      */}
      {canWriteEntries(membership.role) && <OrgDisputeQueue items={pendingDisputes(disputes)} />}
      {/* O8 — khối thứ ba của cùng một hàng chờ trong đầu người quản lý. */}
      {canWriteEntries(membership.role) && <OrgLeaveQueue items={pendingLeaves(leaves)} />}
      {/* Phía người XIN — mọi vai, kể cả Chủ. */}
      <OrgLeaveForm balance={leaveBalance} mine={myLeaves} />
      <OrgDayEntries
        locale={locale}
        role={membership.role}
        date={date}
        todayIso={todayIso}
        members={members}
        workTypes={workTypes}
        entries={entries}
        futureBlocked={futureBlocked}
        selfMemberId={membership.member_id}
        absences={absences}
        workplaces={workplaces}
        branchLabelKey={branchLabelKey(membership.organization.business_type)}
        // `org_operating_mode` REQ-5 — `!== false` để backend cũ (không trả
        // field) vẫn coi như đang BẬT, không âm thầm khoá ô chấm hộ.
        proxyClockOn={membership.organization.proxy_clock_enabled !== false}
        periodLock={periodLock}
        disputes={disputes}
        leaveDays={leaveDays}
      />
    </>
  )
}
