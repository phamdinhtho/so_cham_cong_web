import { getTranslations } from 'next-intl/server'
import { Link } from '@/i18n/navigation'
import type { OrgMember, OrgRole } from '@/lib/org'
import { canWriteEntries } from '@/lib/org'
import type { OrgWorkType } from '@/lib/org-catalog'
import type { OrgEntry } from '@/lib/org-timesheet'
import { dayKindLabelKey } from '@/lib/org-calendar'
import { blockSummary, hasBreakdown } from '@/lib/org-rate-scheme'
import type { OrgWorkplace } from '@/lib/org-workplaces'
import { isDateLocked, type PeriodLock } from '@/lib/org-period-lock'
import { OrgEntryHistory } from './OrgEntryHistory'
import type { OrgAbsence } from '@/lib/org-absences'
import { OrgAbsenceRow } from './OrgAbsenceRow'
import { OrgEntryRowForm } from './OrgEntryRowForm'
import { hhmmFromIso } from '@/lib/org-shift'
import { disputeForDay, type EntryDispute } from '@/lib/org-disputes'
import { leaveOnDay, type LeaveType } from '@/lib/org-leave'
import { OrgDisputeButton } from './OrgDisputeButton'
import s from './OrgDayEntries.module.css'

/**
 * O23 — dòng mốc giờ + muộn/sớm của MỘT bản ghi, dùng chung cho cả nhánh sửa
 * được lẫn nhánh chỉ-đọc. Bản ghi kiểu tick (không mốc) → `null`, không
 * render gì: màn hình phải trông y hệt trước feature (REQ-3.1).
 */
function clockLine(
  entry: OrgEntry,
  tClock: Awaited<ReturnType<typeof getTranslations>>,
): string | null {
  if (!entry.clock_in) return null
  const range = entry.is_open
    ? tClock(entry.missing_clock_out ? 'missingOut' : 'openSince', {
        time: hhmmFromIso(entry.clock_in),
      })
    : `${hhmmFromIso(entry.clock_in)} – ${hhmmFromIso(entry.clock_out)}`
  const late = entry.late_minutes ? ` · ${tClock('lateBadge', { n: entry.late_minutes })}` : ''
  const early = entry.early_leave_minutes
    ? ` · ${tClock('earlyBadge', { n: entry.early_leave_minutes })}`
    : ''
  return `${range}${late}${early}`
}

/**
 * **Chấm công đội** — một **ngày** × nhiều người. REQ-1, REQ-5, REQ-8.
 *
 * ## Một ngày, không một tháng
 *
 * `/overview` đã có **một tháng × nhiều người** (`OrgTimesheetMatrix`). Màn này không
 * dùng lại ma trận đó vì một ô của nó rộng ~40px và mang **tổng của cả ngày** (O3 cho
 * phép nhiều bản ghi trong một ngày): không nhập được loại công + giờ + ghi chú vào
 * đó, và sửa "tổng" thì không biết đang sửa bản ghi nào.
 *
 * Cùng dữ liệu, **hai mức chi tiết** — đúng lý do `OrgMyEntriesList` cũng không dùng
 * lại ma trận.
 *
 * ## Kế toán
 *
 * `canWriteEntries(role)` sai → **không render** ô nhập/nút nào (REQ-5). Không phải
 * render-rồi-disable: một nút mờ vẫn nói *"bạn thiếu cái gì đó"*, còn không có nút thì
 * đúng — Kế toán **đọc và đối soát**, đó là vai trò của họ, không phải phiên bản thiếu
 * quyền của Quản lý.
 */
export async function OrgDayEntries({
  locale,
  role,
  date,
  todayIso,
  members,
  workTypes,
  entries,
  absences,
  futureBlocked,
  selfMemberId,
  workplaces = [],
  branchLabelKey = 'labelNeutral',
  proxyClockOn = true,
  periodLock = null,
  disputes = [],
  leaveDays,
}: {
  locale: string
  role: OrgRole
  /** Ngày đang chấm, `yyyy-MM-dd`. Đã được trang kẹp về ≤ hôm nay. */
  date: string
  todayIso: string
  members: OrgMember[]
  /**
   * `organization_members.id` của **chính người đang xem** (`membership.member_id`).
   *
   * 🔴 Bắt buộc cho đường **Nhân sự** — xem `visible` bên dưới. `null` là **có thể**
   * (lỗ hợp đồng đã ghi trong `OrgMembership.member_id`), và nơi này phải xử lý được.
   */
  selfMemberId: string | null
  workTypes: OrgWorkType[]
  /** Bản ghi của **đúng** ngày `date` (`?from=date&to=date`). */
  entries: OrgEntry[]
  /** Ngày vắng bị trừ lương của **đúng** ngày `date` — O17. */
  absences: OrgAbsence[]
  /** `true` khi người dùng đã yêu cầu một ngày **tương lai** và ta đã kẹp lại. */
  futureBlocked: boolean
  /**
   * Công trình cấp tổ chức (O12 — W8), **nguyên văn** `/workplaces?scope=org` gồm cả
   * hàng đã lưu trữ. Mặc định `[]`: trang gọi endpoint đó vô điều kiện từ 2026-08-03, và
   * tổ chức chưa khai công trình nào thì ô chọn **không render** (REQ-4) — màn hình
   * trông giống hệt trước O12.
   */
  workplaces?: OrgWorkplace[]
  /** `org_branches` REQ-1 — chuyển tiếp xuống `OrgEntryRowForm`, xem docblock ở đó. */
  branchLabelKey?: string
  /**
   * `org_operating_mode` REQ-5 — tổ chức còn cho CHẤM HỘ không.
   *
   * 🔴 Chỉ khoá **affordance tạo** cho người KHÁC. Hàng đã có bản ghi vẫn sửa
   * và xoá được (REQ-14), và tự ghi công của chính mình cũng không bị khoá bởi
   * công tắc này — server bỏ qua khi `target === caller`.
   *
   * Mặc định `true`: backend cũ không trả field ⇒ hành vi như trước.
   */
  proxyClockOn?: boolean
  /**
   * O5b — khoá sổ của **kỳ chứa `date`** (REQ-6.1).
   *
   * 🔴 Trang gọi `/period-locks/current?anchor=${date}`, **không** phải kỳ đang chạy: mở
   * `/entries?date=` của tháng trước là chuyện bình thường, và lấy khoá của kỳ hiện tại sẽ
   * trả lời cho một kỳ khác.
   */
  periodLock?: PeriodLock | null
  /**
   * O21 — báo sai của **chính người xem** (server đã siết phạm vi cho vai Nhân
   * sự; Chủ/Quản lý nhận cả tổ chức nên phải lọc theo `selfMemberId` ở đây).
   * Mặc định `[]` để backend chưa deploy O21 không làm vỡ trang.
   */
  disputes?: EntryDispute[]
  /**
   * O8 REQ-8 — map `"<memberId>|<date>"` → loại nghỉ, **chỉ đơn đã duyệt**.
   * Không truyền = tính năng vắng mặt, hàng trông y hệt trước O8.
   */
  leaveDays?: Map<string, LeaveType>
}) {
  const t = await getTranslations({ locale, namespace: 'org' })
  // O23 — badge vào–ra. Tên khác `t`/`tLock`: check-messages dò biến ↔ namespace.
  const tClock = await getTranslations({ locale, namespace: 'orgClock' })
  /* Chuỗi khoá sổ ở namespace riêng — xem `OrgPeriodLockPanel`. */
  const tLock = await getTranslations({ locale, namespace: 'orgPeriodLock' })

  /*
   * ══════════════════════════════════════════════════════════════════════════════
   * O5b REQ-6.1 — ngày đã chốt sổ ⇒ **không render** ô nhập/nút nào
   * ══════════════════════════════════════════════════════════════════════════════
   *
   * 🔴 `isDateLocked`, **không** `isPeriodLocked`: màn này xem theo **ngày**. Dùng hàm kia
   * sẽ ẩn nút cho mọi ngày của kỳ kể cả ngày chưa bị khoá — và ngược lại, nếu kỳ đang xem
   * khác kỳ bị khoá thì không ẩn gì cả.
   *
   * ⚪ Đây là **bố cục**, chặn thật ở backend (`assert_period_not_locked`, 11 đường ghi).
   * Nhưng để nút sống rồi trả lỗi là bắt người dùng gõ xong mới biết công toi.
   */
  const dateLocked = isDateLocked(periodLock ?? null, date)

  const canWrite = canWriteEntries(role) && !dateLocked
  const isOwner = role === 'OWNER'

  /*
   * Chỉ nhân sự **đang làm việc**: đã bị gỡ khỏi tổ chức (`status !== 'ACTIVE'`) thì
   * không chấm công mới được — server cũng chặn bằng `assert_within_membership_dates`
   * và bộ lọc `deleted_at`. Lọc ở đây là **bố cục**, để không hiện một hàng mà mọi
   * lần Lưu đều lỗi.
   */
  const active = members
    .filter((m) => m.status === 'ACTIVE')
    .sort((a, b) => a.display_name.localeCompare(b.display_name, locale))

  /*
   * 🔴 **Nhân sự chỉ thấy hàng của CHÍNH MÌNH** — sửa 2026-07-31, lỗi của bản đầu.
   *
   * Backend chỉ trả bản ghi của họ (`resolve_visible_member_ids`: `MEMBER` →
   * `[chính mình]`). Bản đầu vẫn render **mọi** nhân sự, nên một Nhân sự thấy danh
   * sách đồng nghiệp mà **mỗi người kèm dòng "Chưa chấm công ngày này"** — một khẳng
   * định **SAI**: sự thật là *"bạn không được xem"*, không phải *"chưa có"*.
   *
   * Đó đúng là cái bẫy `0`-vs-không-có-dữ-liệu, chỉ đổi hình dạng: ở đây nó là
   * "trống" vs "bị che". Và nó tệ hơn một con số sai vì nó nói về **người khác** —
   * một Nhân sự có thể kết luận đồng nghiệp bị chấm thiếu công.
   *
   * ⚪ Đây là **bố cục**, không phải tầng phân quyền thứ hai: server vẫn là nơi lọc
   * thật. Ta chỉ thôi vẽ những hàng mà dữ liệu của chúng chắc chắn không về.
   */
  const visible = role === 'MEMBER' ? active.filter((m) => m.id === selfMemberId) : active

  /*
   * Bảng tra `work_type_id` → tên, cho nhật ký (O11).
   *
   * ⚪ Dựng từ `workTypes` **đã có sẵn** ở trang này (nó tải danh mục cho ô chọn) — không
   * gọi thêm API. Trang `/activity` thì phải gọi thêm một lượt vì nó không có sẵn.
   *
   * Không có bảng này thì dòng nhật ký đổi loại công hiện nguyên **UUID**.
   */
  const workTypeNames = new Map(workTypes.map((w) => [w.id, w.name]))
  // org_branches REQ-7 — Map, khong phai .find() trong vong lap: mot to chuc nhieu chi
  // nhanh x nhieu ban ghi thi .find() la N*M cho mot cai nhan.
  const branchNames = new Map(workplaces.map((wp) => [wp.id, wp.name]))

  const byMember = new Map<string, OrgEntry[]>()
  for (const entry of entries) {
    if (!entry.member_id) continue
    const list = byMember.get(entry.member_id) ?? []
    list.push(entry)
    byMember.set(entry.member_id, list)
  }

  /*
   * 🔴 HAI trạng thái rỗng **khác nhau** (REQ-8, REQ-8.1), không gộp.
   *
   * Gộp thành *"chưa thiết lập xong"* sẽ dẫn người dùng đi **sai màn**: hai lỗi này
   * sửa ở hai nơi khác nhau (`/settings` vs `/org`). Đây là loại nhầm khiến người dùng
   * kết luận "phần mềm hỏng" trong khi họ chỉ thiếu một bước.
   */
  if (workTypes.length === 0) {
    return (
      <div className={s.empty}>
        <h1 className={s.title}>{t('attendanceTitle')}</h1>
        <p>{t('attendanceNoWorkTypes')}</p>
        <Link className={s.cta} href="/settings">
          {t('attendanceNoWorkTypesCta')}
        </Link>
      </div>
    )
  }

  /*
   * Nhân sự mà ta **không xác định được là hàng nào** (`membership.member_id` là
   * `null` — lỗ hợp đồng đã ghi trong `OrgMembership.member_id`).
   *
   * Phải là khối RIÊNG, không dùng lại khối "chưa có nhân sự nào" bên dưới: khối đó
   * dẫn tới `/org` với chữ *"Thêm nhân sự"*, mà Nhân sự **không có quyền** đó. Đưa họ
   * một nút chắc chắn dẫn tới ngõ cụt còn tệ hơn nói thật là chưa xác định được.
   */
  if (role === 'MEMBER' && visible.length === 0) {
    return (
      <div className={s.empty}>
        <h1 className={s.title}>{t('attendanceTitle')}</h1>
        <p>{t('attendanceNoSelfMember')}</p>
      </div>
    )
  }

  if (active.length === 0) {
    return (
      <div className={s.empty}>
        <h1 className={s.title}>{t('attendanceTitle')}</h1>
        <p>{t('attendanceNoMembers')}</p>
        <Link className={s.cta} href="/org">
          {t('attendanceNoMembersCta')}
        </Link>
      </div>
    )
  }

  return (
    <section className={s.wrap}>
      <header className={s.header}>
        <h1 className={s.title}>{t('attendanceTitle')}</h1>
        <p className={s.lead}>{t('attendanceLead')}</p>
      </header>

      {/*
        Bộ chọn ngày là một `<form method="GET">` không có `action` → submit về **chính
        URL hiện tại**, nên nó giữ nguyên prefix locale và **chạy không cần JS**.

        `max={todayIso}` chặn ngày tương lai ở bộ chọn của browser. Nhưng nó KHÔNG đủ:
        gõ tay `?date=2027-01-01` vẫn vào được → trang phải kẹp lại ở server (xem
        `futureBlocked`). Chặn hai lớp vì lớp thứ nhất là gợi ý, không phải rào.
      */}
      <form className={s.dayPicker}>
        <label className={s.dayLabel} htmlFor="attendance-date">
          {t('attendanceDate')}
        </label>
        <input
          id="attendance-date"
          className={s.dayInput}
          type="date"
          name="date"
          defaultValue={date}
          max={todayIso}
        />
        <button className={s.dayBtn} type="submit">
          {t('attendanceDateGo')}
        </button>
      </form>

      {futureBlocked ? <p className={s.futureNote}>{t('attendanceFutureBlocked')}</p> : null}

      {/*
        O5b REQ-6.1 — **nói ra lý do** nút biến mất.
        Ẩn nút mà không giải thích thì người dùng kết luận app hỏng, hoặc rằng họ vừa mất
        quyền. Sự thật là thứ ba: kỳ đã chốt sổ, và Chủ mở khoá thì làm lại được.
      */}
      {dateLocked ? <p className={s.futureNote}>{tLock('lockedNoWrite')}</p> : null}

      <ul className={s.memberList}>
        {visible.map((member) => {
          const mine = byMember.get(member.id) ?? []
          /*
           * 🔴 **Nhân sự hưởng lương tháng đi một đường HOÀN TOÀN KHÁC** — O17 REQ-3/4.
           *
           * Không phải "ẩn bớt vài ô": câu hỏi của màn này đổi nghĩa. Với nhóm khoán là
           * *"hôm nay người này làm bao nhiêu"*; với nhóm lương tháng là *"hôm nay người
           * này có vắng không"*, và mặc định là **không**.
           *
           * Cho họ một ô nhập giờ sẽ mời gọi Chủ chấm đủ 26 ngày/tháng cho đúng nhóm mà
           * epic này tồn tại để **khỏi phải chấm** — và số giờ đó không đi vào công thức
           * nào, tức là dữ liệu chết ngay lúc nhập.
           */
          const monthly = member.salary_model === 'MONTHLY'
          const marked = absences.find((a) => a.member_id === member.id) ?? null
          return (
            <li className={s.memberRow} key={member.id}>
              <div className={s.memberHead}>
                <span className={s.memberName}>{member.display_name}</span>
                {/* Nhãn trung tính: không-có-tài-khoản là trạng thái **bình thường**
                    của nhân sự (thợ theo ngày), không phải lỗi cần sửa. */}
                {member.is_managed ? (
                  <span className={s.managedChip}>{t('attendanceManaged')}</span>
                ) : null}
                {/* Nói RÕ người này tính lương theo cách khác — nếu không, một hàng
                    không có ô nhập giờ trông như một hàng bị hỏng. */}
                {monthly ? (
                  <span className={s.managedChip}>{t('salaryModelMonthly')}</span>
                ) : null}
                {/*
                  O8 REQ-8 — ngày nghỉ ĐÃ DUYỆT phải nói ra là nghỉ. Không có
                  nhãn thì một hàng trống trông y hệt "quên chấm công", và
                  người quản lý sẽ đi hỏi một người đang nghỉ phép.
                */}
                {(() => {
                  const lt = leaveDays ? leaveOnDay(leaveDays, member.id, date) : null
                  return lt ? (
                    <span className={s.managedChip}>{t(`leaveType.${lt}`)}</span>
                  ) : null
                })()}
                {/*
                  O21 — chỉ hàng của CHÍNH người xem mới có nút. Quản lý xem công
                  người khác thì sửa thẳng, không "báo sai" với chính mình.
                */}
                {member.id === selfMemberId ? (
                  <OrgDisputeButton
                    date={date}
                    entryId={mine[0]?.id ?? null}
                    existing={disputeForDay(disputes, selfMemberId, date)}
                  />
                ) : null}
              </div>

              {monthly ? (
                <OrgAbsenceRow
                  memberId={member.id}
                  date={date}
                  absence={marked}
                  canWrite={canWrite}
                />
              ) : (
                <>

              {/*
                Bản ghi **đã có** của ngày đó hiện ra, không phải ô trống (REQ-1.2):
                một ô trống ở người đã được chấm sẽ khiến người dùng chấm lần thứ hai,
                và O3 **cho phép** nhiều bản ghi/ngày nên nó sẽ không bị chặn.
              */}
              {mine.length === 0 ? (
                <p className={s.noEntry}>{t('attendanceNoEntryYet')}</p>
              ) : (
                mine.map((entry) =>
                  canWrite ? (
                    <div key={entry.id}>
                      {/* O23 — mốc giờ hiện TRÊN form: form chỉ mang ô nhập,
                          còn "đang trong ca"/muộn-sớm là trạng thái đọc. */}
                      {clockLine(entry, tClock) ? (
                        <p className={s.clockLine}>{clockLine(entry, tClock)}</p>
                      ) : null}
                      <OrgEntryRowForm
                        memberId={member.id}
                        date={date}
                        workTypes={workTypes}
                        workplaces={workplaces}
                        branchLabelKey={branchLabelKey}
                        entry={{
                          id: entry.id,
                          work_type_id: entry.work_type_id,
                          hours: entry.hours,
                          day_kind: entry.day_kind,
                          blocks: entry.blocks,
                          note: entry.note ?? null,
                          status: entry.status,
                          // O23 — thiếu 2 dòng này là cùng lớp lỗi với
                          // `workplace_id` ngay dưới: ô giờ khởi tạo rỗng cho
                          // một bản ghi ĐANG CÓ mốc, lần Lưu kế tiếp coi như
                          // "không đổi mốc" (may là không mất dữ liệu vì
                          // clockPayload chỉ gửi khi đổi — nhưng người dùng
                          // không thấy mốc để sửa, tức REQ-5.1 chết).
                          clock_in: entry.clock_in ?? null,
                          clock_out: entry.clock_out ?? null,
                          /*
                           * 🔴 Thiếu dòng này là **mất dữ liệu**, không phải thiếu tính
                           * năng: `workplaceId` khởi tạo từ `entry?.workplace_id ?? ''`,
                           * nên bỏ trống ⇒ ô chọn hiện "không gán" cho một bản ghi
                           * **đang có** công trình, và lần Lưu kế tiếp gửi `null` đè lên.
                           */
                          workplace_id: entry.workplace_id,
                        }}
                        isOwner={isOwner}
                      />
                      {/* Lịch sử ngay dưới hàng — câu hỏi "sao công này đổi" nảy ra
                          đúng lúc đang nhìn con số đó (O11 REQ-4). */}
                      <OrgEntryHistory
                        locale={locale}
                        entryId={entry.id}
                        workTypeNames={workTypeNames}
                      />
                    </div>
                  ) : (
                    // Kế toán: chỉ đọc. Không có ô nhập nào để họ tưởng mình sửa được.
                    <div key={entry.id}>
                      <p className={s.readOnlyRow}>
                        {workTypes.find((wt) => wt.id === entry.work_type_id)?.name ??
                          t('attendanceUnknownWorkType')}{' '}
                        · {entry.hours}h{entry.note ? ` · ${entry.note}` : ''}
                        {/*
                          org_branches REQ-7 — ten chi nhanh tren ban ghi. Chi o hang
                          CHI-DOC: hang sua duoc da co o chon chi nhanh nen da hien ten.
                        */}
                        {entry.workplace_id && branchNames.has(entry.workplace_id)
                          ? ` · ${branchNames.get(entry.workplace_id)}`
                          : ''}
                        {entry.status === 'pending' ? ` · ${t('attendancePending')}` : ''}
                        {dayKindLabelKey(entry.day_kind) ? ` · ${t(dayKindLabelKey(entry.day_kind)!)}` : ''}
                        {hasBreakdown(entry.blocks) ? ` · ${blockSummary(entry.blocks!, (k) => t(k), locale)}` : ''}
                        {/* org_entry_approval REQ-5 — trạng thái từ chối + lý do. */}
                        {entry.status === 'rejected'
                          ? ` · ${t('attendanceRejected')}${entry.status_reason ? ` — ${entry.status_reason}` : ''}`
                          : ''}
                        {clockLine(entry, tClock) ? ` · ${clockLine(entry, tClock)}` : ''}
                      </p>
                      <OrgEntryHistory
                        locale={locale}
                        entryId={entry.id}
                        workTypeNames={workTypeNames}
                      />
                    </div>
                  ),
                )
              )}

              {/*
                Ô chấm MỚI — luôn có kể cả khi đã có bản ghi, vì O3 cho phép
                nhiều loại công trong một ngày (công thường + tăng ca).

                🔴 `org_operating_mode` REQ-5 + REQ-14 — tổ chức tắt chấm hộ thì
                ô TẠO của người KHÁC biến mất, nhưng hàng đã có bản ghi vẫn sửa
                và xoá được (chúng render ở nhánh trên, không qua điều kiện này).
                Ẩn cả `OrgEntryRowForm` là cắt luôn hai đường REQ-14 cố ý giữ.

                Tự ghi công của chính mình KHÔNG bị khoá: server bỏ qua công tắc
                khi `target === caller`.
              */}
              {canWrite && (proxyClockOn || member.id === selfMemberId) ? (
                <OrgEntryRowForm
                  memberId={member.id}
                  date={date}
                  workTypes={workTypes}
                  workplaces={workplaces}
                  branchLabelKey={branchLabelKey}
                  // Truyền kể cả ở chế độ tạo mới (nơi lý do không dùng tới): prop
                  // bắt buộc nên TS bắt được nếu ai đó thêm luồng sửa mà quên nó.
                  isOwner={isOwner}
                />
              ) : null}
                </>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
