import { getTranslations } from 'next-intl/server'
import { Link } from '@/i18n/navigation'
import {
  // `canSeeMoney` KHÔNG còn import ở đây (2026-07-31, W4): quyết định cột tiền nằm
  // TRONG `OrgTimesheetMatrix`/`OrgMyEntriesList`. Một điều kiện tiền ở hai chỗ là
  // cách chắc nhất để hai chỗ lệch nhau — và bên lệch sẽ là bên lộ tiền.
  canManageMembers,
  canManageMoney,
  canWriteEntries,
  computeHeadcount,
  computeOrgAlerts,
  isOwner,
  type OrgMember,
  type OrgRole,
  type Organization,
} from '@/lib/org'
import type { MemberDatePair, ShiftReconcile } from '@/lib/org-shifts'
import { approvalModeLabelKey, effectiveApprovalMode } from '@/lib/org-approval'
import type { PeriodLock } from '@/lib/org-period-lock'
import type { OrgWorkType } from '@/lib/org-catalog'
import type { WorkplaceFilterOption } from '@/lib/org-workplaces'
import type { OrgWorkplaceRate } from '@/lib/org-rates'
import type { OrgAbsence } from '@/lib/org-absences'
import type { OrgEntry } from '@/lib/org-timesheet'
import type { DateSpan } from '@/lib/stats'
import { OrgMyEntriesList } from './OrgMyEntriesList'
import { OrgPeriodLockPanel } from './OrgPeriodLockPanel'
import { OrgPeriodNav } from './OrgPeriodNav'
import { OrgTimesheetMatrix } from './OrgTimesheetMatrix'
import { readRateScheme } from '@/lib/org-rate-scheme'
import {
  IconBadgeCheck,
  IconCheckCircle,
  IconClock,
  IconRefresh,
  IconUsers,
} from './icons'
import s from './OrgOverview.module.css'

/**
 * Bảng điều khiển **chế độ Tổ chức** — khác nhau theo vai trò (yêu cầu chủ dự án
 * 2026-07-30: *"tổ chức cũng cần có dashboard cho nhân viên và dashboard cho owner
 * khác nhau"*).
 *
 * Hai bảng, không phải một bảng ẩn/hiện từng khối:
 *
 * | Vai trò | Câu hỏi họ mở trang này để trả lời |
 * |---|---|
 * | Chủ / Quản lý / Kế toán | *"Tổ chức của tôi đang thế nào, có gì cần tôi làm?"* |
 * | Nhân sự | *"Công của tôi thế nào, ai thấy nó, tôi cần làm gì?"* |
 *
 * Gộp hai câu đó vào một layout rồi ẩn bớt sẽ cho Nhân sự một trang **chủ yếu là ô
 * trống** — họ không có quyền xem phần lớn số liệu quản lý, nên phần còn lại không
 * trả lời được câu hỏi của họ.
 *
 * Là **Server Component**: trang này chỉ đọc và điều hướng, không có tương tác nào.
 * Mọi thao tác sửa đổi nằm ở `/org` (`OrgPanel`, Client). Nhờ vậy namespace `org`
 * không phải gánh thêm gì ở phía client.
 */
export async function OrgOverview({
  locale,
  organization,
  role,
  members,
  todayIso,
  span,
  payPeriodEndDay,
  prevHref,
  nextHref,
  entries,
  workplaceOptions,
  branchLabelKey = 'labelNeutral',
  selectedWorkplace,
  anchorForLinks,
  shiftStats,
  leaveDays = [],
  emptyDays,
  orgWorkTypes,
  memberRates,
  absences,
  periodLock,
  mySettlement,
  selfMember,
}: {
  locale: string
  organization: Organization
  /** Vai trò của **người đang xem**. */
  role: OrgRole
  members: OrgMember[]
  todayIso: string
  /**
   * Kỳ đang xem — từ 2026-08-01 (O13) là **kỳ chốt công của tổ chức**, không còn cứng
   * là tháng dương lịch. Tính ở `overview/page.tsx`.
   */
  span: DateSpan
  /** Ngày chốt công của tổ chức (`0` = tháng dương lịch) — chỉ để dựng nhãn kỳ. */
  payPeriodEndDay: number
  prevHref: string
  nextHref: string
  /** ⚠️ **Đã lọc theo công trình** ở `overview/page.tsx` — không lọc lại ở đây. */
  entries: OrgEntry[]
  /**
   * Option của bộ lọc công trình (O12 REQ-3). **Rỗng** khi tổ chức chưa khai công trình
   * nào ⇒ **không render** dải lọc, đúng REQ-4: màn hình phải trông giống hệt hôm nay.
   */
  workplaceOptions: WorkplaceFilterOption[]
  /**
   * `org_branches` REQ-1 — khoá i18n của chữ gọi thực thể địa điểm, theo loại hình
   * kinh doanh. Trang truyền xuống vì nó có `membership`; component không tự đoán.
   */
  branchLabelKey?: string
  /** `undefined` = tất cả · `null` = chưa gán · id = công trình đó. */
  selectedWorkplace: string | null | undefined
  /**
   * `span.start` để link lọc **mang theo kỳ đang xem**.
   *
   * 🔴 Thiếu nó là bấm lọc xong bị ném về kỳ hiện tại — đúng cái bug `?anchor=` của
   * `/slip` đã sửa 2026-08-01 (*"link nào phát ra từ tờ phiếu thì phải mang `anchor`
   * theo"*).
   */
  anchorForLinks: string
  /**
   * Đối chiếu kế hoạch vs thực tế của kỳ (O7 REQ-4) — tính ở `overview/page.tsx`
   * trên `entries` CHƯA lọc công trình. `null` = kỳ không xếp ca nào ⇒ ẩn dải
   * (đội chưa dùng tính năng thì 0/0/0/0 là nhiễu).
   */
  shiftStats: ShiftReconcile | null
  /** 0.6 / REQ-4.3 — ngày nghỉ đã duyệt của kỳ, đã nở ra từng ngày. */
  leaveDays?: MemberDatePair[]
  /**
   * O25 REQ-3 — ngày làm việc đã qua trong kỳ mà CẢ ĐỘI 0 bản ghi. Tính ở
   * `overview/page.tsx` trên entries CHƯA lọc công trình (`entries` prop ở
   * đây ĐÃ lọc — tự tính tại chỗ sẽ báo "ngày trống" oan khi đang lọc).
   */
  emptyDays: string[]
  orgWorkTypes: OrgWorkType[]
  /**
   * Đơn giá riêng theo người. **Rỗng với Quản lý** — backend trả 403 cho họ ở
   * `/workplace-rates?scope=org` (dữ liệu tiền), và cột tiền của họ dù sao cũng bị
   * ẩn nên thiếu nó không ảnh hưởng gì họ thấy.
   */
  memberRates: OrgWorkplaceRate[]
  /** Ngày vắng bị trừ lương của kỳ — O17. Truyền xuống ma trận bảng công. */
  absences: OrgAbsence[]
  /**
   * O5b — trạng thái **khoá sổ** của kỳ đang xem.
   *
   * `null` có **hai** nghĩa gộp lại, và gộp là có chủ đích: kỳ chưa khoá · backend chưa
   * deploy endpoint (404 đã bị `.catch` ở `page.tsx`). Cả hai dẫn tới cùng một bố cục —
   * *"không có khoá sổ"*. (Nghĩa thứ ba, *"cờ `orgV2Enabled()` tắt"*, mất khi cờ bị xoá
   * 2026-08-03.)
   */
  periodLock: PeriodLock | null
  /** O9 phần sau (REQ-2.2) — null khi backend chưa có endpoint. */
  mySettlement: { paid: boolean; paid_at: string | null } | null
  /**
   * O22 — hàng nhân sự của **chính người xem** (`membership.member_id`), cho danh
   * sách công của Nhân sự lương giờ. `undefined` = không xác định được (tài khoản cũ
   * `member_id: null`) ⇒ hành vi khoán như cũ.
   */
  selfMember?: OrgMember
}) {
  const t = await getTranslations({ locale, namespace: 'org' })
  // Tên khác `t` — check-messages dò cặp biến ↔ namespace bằng regex.
  const tWorkplace = await getTranslations({ locale, namespace: 'orgWorkplace' })
  const counts = computeHeadcount(members, todayIso)
  const alerts = computeOrgAlerts(members, organization, role)
  const num = new Intl.NumberFormat(locale)
  const manages = canManageMembers(role)

  /*
   * `me` có thể là `undefined` một cách hợp lệ: `GET /organizations/members` trả về
   * nhân sự theo `organization_members.id`, còn ở đây chỉ có vai trò của người xem
   * chứ không có `member_id` của họ. Nên phải dò — và với vai trò quản lý thì
   * "Owner đầu tiên tìm thấy" không đủ chính xác để dùng.
   *
   * Vì thế `me` CHỈ dùng cho bảng của Nhân sự, nơi phép dò là xác định: một tổ chức
   * chỉ có một hàng ứng với `role` + `has_account` của người đang đăng nhập trong
   * đa số trường hợp. Nếu không tìm được thì bảng vẫn render, chỉ thiếu 2 mốc ngày —
   * chứ không hiện của người khác.
   */
  const me = !manages ? members.find((m) => m.role === role && m.has_account) : undefined

  return (
    <div className={s.wrap}>
      <header className={s.head}>
        <div>
          <p className={s.eyebrow}>{t('dashboardEyebrow')}</p>
          <h1>{organization.name}</h1>
        </div>
        <span className={s.roleBadge}>{t(`role.${role}`)}</span>
      </header>

      {manages ? (
        <>
          {/* ── Bảng của Chủ / Quản lý / Kế toán ─────────────────────────── */}
          <ul className={s.metrics}>
            <li>
              <span className={s.value}>{num.format(counts.total)}</span>
              <span className={s.label}>
                  <IconUsers />
                  {t('metricTotal')}
                </span>
            </li>
            <li>
              <span className={s.value}>{num.format(counts.active)}</span>
              <span className={s.label}>
                  <IconCheckCircle />
                  {t('metricActive')}
                </span>
            </li>
            <li>
              <span className={s.value}>{num.format(counts.managed)}</span>
              <span className={s.label}>
                  <IconBadgeCheck />
                  {t('metricManaged')}
                </span>
            </li>
            <li>
              <span className={s.value}>{num.format(counts.pendingInvites)}</span>
              <span className={s.label}>
                  <IconClock />
                  {t('metricPending')}
                </span>
            </li>
            {/* O26 REQ-4 — đếm RIÊNG; ẩn khi 0 để đội không dùng thời vụ
                không phải nhìn một ô luôn bằng 0. */}
            {counts.seasonal > 0 && (
              <li>
                <span className={s.value}>{num.format(counts.seasonal)}</span>
                <span className={s.label}>
                  <IconRefresh />
                  {t('metricSeasonal')}
                </span>
              </li>
            )}
          </ul>

          {alerts.length > 0 && (
            <ul className={s.alerts}>
              {alerts.map((a) => (
                <li key={a.key}>
                  {a.count === undefined ? t(a.key) : t(a.key, { count: a.count })}
                </li>
              ))}
            </ul>
          )}

          {/*
            🔓 Khối "chưa có" đã được thay bằng bảng công thật ngày 2026-07-31
            (spec `org_entries` W4, REQ-9). Trước đó nó nói *"chưa có"* vì `entries`
            chưa nhận `?scope=org` — giờ đã nhận.

            `canSeeMoney(role)` vẫn là thứ quyết định cột tiền, nhưng nó nằm TRONG
            `OrgTimesheetMatrix` chứ không ở đây: một điều kiện tiền ở hai chỗ là
            cách chắc nhất để hai chỗ lệch nhau.
          */}
          {/*
            Bộ chuyển kỳ đứng **ngay trên** bảng công, không ở đầu trang: nó đổi đúng
            cái bảng này, và đặt xa thứ nó điều khiển là mời gọi hiểu nhầm rằng nó đổi
            cả dải số nhân sự phía trên (dải đó là **hiện trạng hôm nay**, không theo kỳ).
          */}
          <OrgPeriodNav
            locale={locale}
            span={span}
            payPeriodEndDay={payPeriodEndDay}
            prevHref={prevHref}
            nextHref={nextHref}
          />

          {/*
            Dải lọc theo công trình (O12 REQ-3). **Không render khi `workplaceOptions`
            rỗng** — tổ chức chưa chia công trình thì màn hình giống hệt hôm nay (REQ-4).

            Link, không phải nút: `OrgOverview` là Server Component, và bộ lọc nên chia
            sẻ được bằng URL. Mỗi link mang theo `anchor` để không nhảy kỳ.
          */}
          {workplaceOptions.length > 0 && (
            <nav className={s.workplaceFilter} aria-label={tWorkplace('filterLabel', { label: tWorkplace(branchLabelKey) })}>
              <Link
                href={`/overview?anchor=${anchorForLinks}`}
                aria-current={selectedWorkplace === undefined ? 'true' : undefined}
              >
                {tWorkplace('filterAll')}
              </Link>
              {workplaceOptions.map((option) => (
                <Link
                  key={option.workplaceId ?? '__none__'}
                  href={`/overview?anchor=${anchorForLinks}&workplace=${option.workplaceId ?? 'none'}`}
                  aria-current={selectedWorkplace === option.workplaceId ? 'true' : undefined}
                >
                  {option.workplace?.name ?? tWorkplace('filterUnassigned')} ({option.count})
                </Link>
              ))}
            </nav>
          )}

          {/*
            `anchor` + `selectedWorkplace` chỉ dùng để dựng link xuất CSV: nút phải mang
            ĐÚNG kỳ và bộ lọc đang xem, nếu không file tải về mô tả một tập dữ liệu khác
            cái người dùng đang nhìn.
          */}
          {/*
            O5b — badge "Đã chốt sổ" + nút chốt/mở khoá, **ngay trên bảng công**.

            ⚠️ Trước 2026-08-03 khối này nằm sau cờ `orgV2Enabled()`. Cờ đã bị xoá, nên
            backend đang chạy **bắt buộc** phải có `/period-locks` — nếu chưa, nút "Chốt sổ"
            sẽ nhận 404 thô.

            ⚠️ Đặt **trên** ma trận, không dưới: người dùng phải biết kỳ đã chốt **trước
            khi** đọc các con số, không phải sau.
          */}
          <OrgPeriodLockPanel
            locale={locale}
            role={role}
            lock={periodLock}
            span={span}
            anchor={anchorForLinks}
            emptyDays={emptyDays}
          />

          {/*
            O9 phần sau — REQ-2.2: người xem thấy kỳ CỦA MÌNH đã trả chưa (mọi
            vai — trạng thái của chính họ, không phải tiền người khác);
            Chủ/Kế toán có thêm lối vào màn Trả lương.
          */}
          {mySettlement && (
            <p
              className={
                mySettlement.paid ? `${s.myPayroll} ${s.myPayrollPaid}` : s.myPayroll
              }
            >
              {/*
                Icon + màu theo TRẠNG THÁI, không phải trang trí: "đã trả" và
                "chưa trả" là hai kết luận trái ngược về tiền của chính người
                xem, mà bản trước cho cả hai cùng một hộp viền xám — phải đọc
                hết câu mới biết mình đã được trả hay chưa.
              */}
              {mySettlement.paid ? (
                <IconCheckCircle className={s.payIcon} />
              ) : (
                <IconClock className={s.payIcon} />
              )}{' '}
              {mySettlement.paid && mySettlement.paid_at
                ? t('payrollMinePaid', {
                    date: mySettlement.paid_at.slice(0, 10).split('-').reverse().join('/'),
                  })
                : t('payrollMineUnpaid')}
              {canManageMoney(role) && (
                <>
                  {' · '}
                  <Link href={`/payroll?date=${anchorForLinks}`}>{t('payrollLink')} →</Link>
                </>
              )}
            </p>
          )}

          {/*
            O7 REQ-4 — dải đối chiếu kế hoạch vs thực tế, NGAY TRÊN bảng công:
            "vắng"/"phát sinh" là ngữ cảnh để đọc các con số bên dưới. Mọi vai
            thấy (REQ-4.2 — bốn số này không phải tiền); link Xếp ca chỉ cho
            vai được xếp.
          */}
          {shiftStats && (
            <p className={s.shiftReconcile}>
              {t('shiftReconcile', {
                scheduled: shiftStats.scheduled,
                worked: shiftStats.worked,
                absent: shiftStats.absent,
                unplanned: shiftStats.unplanned,
              })}
              {/* 0.6 / REQ-1 — nhóm thứ 5, chỉ hiện khi có: "vắng" ở trên đã trừ nhóm này. */}
              {shiftStats.onLeave > 0 ? (
                <>
                  {' · '}
                  {t('reconcileOnLeave', { count: shiftStats.onLeave })}
                </>
              ) : null}
              {canWriteEntries(role) && (
                <>
                  {' · '}
                  <Link href={`/org/shifts?week=${anchorForLinks}`}>{t('shiftsLink')}</Link>
                </>
              )}
            </p>
          )}

          <OrgTimesheetMatrix
            locale={locale}
            role={role}
            span={span}
            entries={entries}
            workTypes={orgWorkTypes}
            members={members}
            memberRates={memberRates}
            absences={absences}
            leaveDays={leaveDays}
            anchor={anchorForLinks}
            selectedWorkplace={selectedWorkplace}
            lockedSnapshots={periodLock?.snapshots}
            /* O22 — luật làm-thêm cho cột tiền của nhóm lương giờ. Vắng ⇒ 8 / 1.5. */
            otThresholdHours={organization.ot_threshold_hours}
            otMultiplier={organization.ot_multiplier}
            rateScheme={readRateScheme(organization)}
          />

          <nav className={s.actions} aria-label={t('dashboardActions')}>
            <Link className={s.action} href="/org">
              {t('dashboardGoTeam')}
            </Link>
            {/* O7 — lối vào bảng xếp ca tuần, luôn hiện với vai được xếp (kể
                cả khi kỳ chưa có ca nào — nút biến mất thì không ai tìm ra
                đường vào tính năng, bài học nút Duyệt công bên app). */}
            {canWriteEntries(role) && (
              <Link className={s.actionGhost} href={`/org/shifts?week=${anchorForLinks}`}>
                {t('shiftsLink')}
              </Link>
            )}
            {isOwner(role) && (
              <Link className={s.actionGhost} href="/org">
                {t('dashboardGoSettings')}
              </Link>
            )}
            {/*
              Đường vào **duy nhất** tới nhật ký hoạt động (O11) cho vai quản lý —
              `/activity` **cố ý** không có trên nav (`lib/nav.ts` giữ 5 mục): nhật ký là
              bề mặt **tra cứu khi tranh chấp**, không phải việc hằng ngày.

              📌 Đánh đổi: route không có trên nav thì **chỉ tìm được qua link**. Nếu
              người dùng nói *"không biết xem ở đâu"* thì lời giải là **link nổi hơn**,
              không phải mục nav thứ 6.
            */}
            <Link className={s.actionGhost} href="/activity">
              {t('dashboardGoActivity')}
            </Link>
          </nav>
        </>
      ) : (
        <>
          {/* ── Bảng của Nhân sự ─────────────────────────────────────────── */}
          <section className={s.card}>
            <h2>{t('dashboardMemberTitle')}</h2>
            <dl className={s.facts}>
              <div>
                <dt>{t('colRole')}</dt>
                <dd>{t(`role.${role}`)}</dd>
              </div>
              <div>
                <dt>{t('dashboardApprovalFact')}</dt>
                <dd>{t(approvalModeLabelKey(effectiveApprovalMode(organization)))}</dd>
              </div>
              {/*
                Chỉ hiện 2 mốc khi tìm được đúng hàng của mình trong danh sách.
              */}
              {me && (
                <div>
                  <dt>{t('colDates')}</dt>
                  <dd>
                    {me.joined_at || me.left_at
                      ? `${me.joined_at ?? '—'} → ${me.left_at ?? '—'}`
                      : t('datesUnset')}
                  </dd>
                </div>
              )}
            </dl>
          </section>

          {/*
            Từ 31/07 chấm công cấp tổ chức đã mở, nên khối "tổ chức CHƯA thấy công bạn"
            cũ nói sai. Câu còn cần nói: công trong tổ chức thì Chủ/Quản lý thấy, công
            ở chế độ Cá nhân thì không — ranh giới đó vẫn đúng và vẫn dễ hiểu nhầm.
          */}
          <p className={s.visibility}>{t('dashboardMemberVisibility')}</p>

          {/*
            🔓 REQ-10 — bản ghi công của CHÍNH nhân sự, thay khối "chưa có" thứ hai.

            Dùng `OrgMyEntriesList` (danh sách theo ngày), KHÔNG dùng ma trận: ma trận
            cho **một** người là **một hàng**, nên toàn bộ trục "người" thành trang trí
            và 31 cột cho một hàng là cách khó nhất để đọc dữ liệu của chính mình.

            Backend đã lọc còn bản ghi của họ (REQ-2.1) — web KHÔNG lọc lại, vì lọc
            lại là dựng tầng phân quyền thứ hai ở client.
          */}
          <OrgMyEntriesList
            locale={locale}
            role={role}
            span={span}
            entries={entries}
            workTypes={orgWorkTypes}
            memberRates={memberRates}
            /* O22 REQ-5 — hàng của chính người xem + luật làm-thêm, cho nhóm lương giờ. */
            selfMember={selfMember}
            otThresholdHours={organization.ot_threshold_hours}
            otMultiplier={organization.ot_multiplier}
            rateScheme={readRateScheme(organization)}
          />

          <nav className={s.actions} aria-label={t('dashboardActions')}>
            <Link className={s.action} href="/entries">
              {t('dashboardGoEntries')}
            </Link>
            <Link className={s.actionGhost} href="/org">
              {t('dashboardGoTeamRead')}
            </Link>
            {/*
              Nhân sự **cũng** vào được nhật ký (REQ-1.0) — server tự siết phạm vi còn
              dòng về chính họ. Đây là chỗ trả lời *"tháng này có ai sửa gì của tôi
              không"* mà không phải mở lần lượt từng bản ghi.
            */}
            <Link className={s.actionGhost} href="/activity">
              {t('dashboardGoActivityMine')}
            </Link>
          </nav>
        </>
      )}
    </div>
  )
}
