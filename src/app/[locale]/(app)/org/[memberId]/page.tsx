import type { Metadata } from 'next'
import { readRateScheme } from '@/lib/org-rate-scheme'
import { notFound } from 'next/navigation'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { Link } from '@/i18n/navigation'
import { OrgPeriodNav } from '@/components/OrgPeriodNav'
import { apiFetch, apiFetchPaged } from '@/lib/api'
import { apiErrorCode } from '@/lib/api-errors'
import {
  canSeeMoney,
  isOwner,
  orgPayPeriodEndDay,
  orgStandardWorkDays,
  type OrgMember,
  type OrgMembership,
} from '@/lib/org'
import { groupAbsencesByMember, type OrgAbsence } from '@/lib/org-absences'
import type { OrgAllowance } from '@/lib/org-allowances'
import type { AuditLogRow } from '@/lib/org-activity'
import type { OrgWorkType } from '@/lib/org-catalog'
import { canReadOrgRates, type OrgWorkplaceRate } from '@/lib/org-rates'
import type { OrgEntry } from '@/lib/org-timesheet'
import type { OrgWorkplace } from '@/lib/org-workplaces'
import { requireSession } from '@/lib/require-session'
import { parseAnchor, resolveMonthSpan, shiftMonthSpan } from '@/lib/stats'
import type { OrgAdvance } from '../../reconcile/org-advance-types'
import { MemberActions } from './MemberActions'
import { MemberMergePanel } from './MemberMergePanel'
import { MemberIdentityCard } from './MemberIdentityCard'
import { MemberPeriodMoney } from './MemberPeriodMoney'
import { MemberPeriodWork } from './MemberPeriodWork'
import { MemberRecentActivity } from './MemberRecentActivity'
import { MemberScopeControls } from './MemberScopeControls'
import s from './profile.module.css'

/** Chốt OQ-2 — 10 dòng nhật ký gần nhất, phần còn lại xem ở `/activity`. */
const ACTIVITY_ROWS = 10

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'orgMemberProfile' })
  return { title: t('metaTitle') }
}

/**
 * **Hồ sơ nhân sự** (O1) — spec `../../../../../../specs/org_member_profile/`.
 *
 * ## Giá trị của trang này là TỔNG HỢP THEO NGƯỜI, không phải một lời gọi mới
 *
 * `feature-status.md` từng ghi mục này là *"backend đã xong
 * (`GET /organizations/members/:id`), web chỉ chưa gọi"*. Đúng, nhưng gây hiểu nhầm về
 * khối lượng: endpoint đó trả **đúng cùng shape** với **một dòng** của
 * `GET /organizations/members` — không có field nào thêm. Một trang chỉ gọi nó sẽ hiển
 * thị đúng những gì bảng nhân sự ở `/org` đã hiển thị, chỉ khác bố cục.
 *
 * Thứ trang này làm được mà 4 màn kia không làm được: gom **công + tiền + lịch sử sửa
 * đổi** của **một người** trong **một kỳ** về một chỗ.
 *
 * ## Không có `export const dynamic = 'error'`
 *
 * Trang đọc cookie session và dữ liệu theo người ⇒ **`ƒ Dynamic`**. Đặt `'error'` ở đây
 * làm `build` fail (không phải một tối ưu bị bỏ sót) — xem rule 7 của `CLAUDE.md`.
 *
 * ## 🔴 Ba luật phải giữ, mỗi luật là một lỗi lệch số đã xảy ra thật trong repo này
 *
 * 1. **Một `span` cho cả ba khối.** Chúng nhận `span` từ đây, không tự tính — ba khối tự
 *    tính kỳ là ba cơ hội lệch nhau, và người đọc sẽ tin cả ba.
 * 2. **Kỳ là kỳ của TỔ CHỨC** (`orgPayPeriodEndDay`), không phải `pay_period_end_day`
 *    của người đang xem (đó là cài đặt cá nhân — hai Kế toán sẽ thấy hai con số cho cùng
 *    một người).
 * 3. **Không `?? 0` cho trường tiền.** Với Quản lý các key tiền **biến mất khỏi object**,
 *    và `0` là một mức tiền hợp lệ. Gate bằng `canSeeMoney(role)`.
 */
export default async function OrgMemberProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; memberId: string }>
  searchParams: Promise<{ anchor?: string }>
}) {
  const { locale, memberId } = await params
  const { anchor: rawAnchor } = await searchParams
  setRequestLocale(locale)

  /*
   * Hai biến `t` **khác tên** cho hai namespace — `t` và `tOrg`, không phải `t` hai lần.
   *
   * `scripts/check-messages.mjs` (kiểm tra 5) dò biến ↔ namespace bằng regex, không có
   * phạm vi. Cùng tên biến với hai namespace làm nó **bỏ qua trọn file**, tức mọi khoá
   * của trang này mất lớp kiểm tra duy nhất bắt được thiếu khoá.
   */
  const t = await getTranslations({ locale, namespace: 'orgMemberProfile' })
  const tOrg = await getTranslations({ locale, namespace: 'org' })

  const membership = await requireSession(locale, () =>
    apiFetch<OrgMembership | null>('/organizations/me'),
  )

  /*
   * Chưa thuộc tổ chức nào là trạng thái **hợp lệ**, không phải lỗi — cùng cách
   * `/overview` và `/activity` xử lý. Không redirect: người dùng bấm một link rồi bị
   * đẩy sang URL khác sẽ không hiểu chuyện gì vừa xảy ra.
   */
  if (!membership) {
    return (
      <section className={s.wrap}>
        <h1 className={s.title}>{tOrg('onboardTitle')}</h1>
        <p className={s.lead}>{tOrg('dashboardNoOrg')}</p>
        <Link className={s.viewAll} href="/org">
          {tOrg('dashboardNoOrgCta')}
        </Link>
      </section>
    )
  }

  const role = membership.role

  /*
   * ══════════════════════════════════════════════════════════════════════════════
   * REQ-1.1 — Nhân sự: **một câu đọc được**, không phải trang trắng
   * ══════════════════════════════════════════════════════════════════════════════
   *
   * ⚠️ Đây **không** phải tầng phân quyền thứ hai (thứ mà Business Rules cấm dựng).
   * REQ-1.1 yêu cầu đúng hành vi này: *"không tạo lối vào, và hiển thị trang lỗi đọc
   * được nếu họ gõ thẳng URL"*. Chặn thật vẫn ở backend — `GET /members/:id` ném 403
   * `ORG_005`, bắt ở dưới.
   *
   * Trả về **trước khi** gọi 8 endpoint: với Nhân sự phần lớn trong số đó trả 403, nên
   * gọi rồi bỏ chỉ để ghi 8 dòng lỗi vào log mỗi lần một người gõ URL sai.
   */
  if (role === 'MEMBER') {
    return (
      <section className={s.wrap}>
        <h1 className={s.title}>{t('metaTitle')}</h1>
        <p className={s.lead}>{t('forbidden')}</p>
        <Link className={s.viewAll} href="/org">
          {t('backToOrg')}
        </Link>
      </section>
    )
  }

  // Luật 2 ở docstring: kỳ của **tổ chức**, không phải của người đang xem.
  const payPeriodEndDay = orgPayPeriodEndDay(membership)
  const span = resolveMonthSpan(parseAnchor(rawAnchor), payPeriodEndDay)
  const prevSpan = shiftMonthSpan(span, payPeriodEndDay, -1)
  const nextSpan = shiftMonthSpan(span, payPeriodEndDay, 1)

  const withMoney = canSeeMoney(role)

  let fetched
  try {
    fetched = await requireSession(locale, () =>
      Promise.all([
        /*
         * ⚠️ **Trang này đòi backend đang chạy PHẢI có `GET /organizations/members/:id`.**
         *
         * Tới 2026-08-03 lời gọi này rẽ theo cờ `orgV2Enabled()`, có nhánh dự phòng đọc
         * cùng shape từ `GET /organizations/members` — vì endpoint chi tiết nằm sau cờ và
         * một route chưa deploy trả **404 của Express**, không phân biệt được với `ORG_006`
         * *"nhân sự này không thuộc tổ chức"*.
         *
         * Cờ đã bị xoá (quyết định chủ dự án), nên nhánh dự phòng đi theo. Hệ quả còn lại:
         * nếu backend chưa deploy thì trang này ra **404 thay vì một câu giải thích**.
         */
        apiFetch<OrgMember>(`/organizations/members/${memberId}`),
        apiFetch<OrgEntry[]>(`/entries?scope=org&from=${span.start}&to=${span.end}`),
        apiFetch<OrgWorkType[]>('/work-types?scope=org'),
        /*
         * Quản lý **không đọc được** `/workplace-rates?scope=org` (403 — dữ liệu tiền).
         * Trả `[]` thay vì để 403 làm vỡ cả trang: khối tiền của họ dù sao cũng không
         * render, nên thiếu đơn giá riêng không ảnh hưởng gì họ thấy.
         */
        canReadOrgRates(role)
          ? apiFetch<OrgWorkplaceRate[]>('/workplace-rates?scope=org')
          : Promise.resolve([] as OrgWorkplaceRate[]),
        /*
         * ⚪ **KHÔNG** gate theo `withMoney`. Ngày vắng là dữ liệu **chấm công**, và
         * Quản lý cần nó để đọc đúng hồ sơ của nhóm lương tháng — với họ, "0 công"
         * nghĩa là **đủ lương**, không phải **không có thu nhập**. Cùng cách
         * `/overview`, `/reconcile`, `/slip` gọi nó.
         */
        apiFetch<OrgAbsence[]>(`/member-absences?from=${span.start}&to=${span.end}`),
        withMoney
          ? apiFetch<OrgAdvance[]>(
              `/advance-deductions?scope=org&from=${span.start}&to=${span.end}`,
            )
          : Promise.resolve([] as OrgAdvance[]),
        /*
         * 🔴 **Lời gọi thứ bảy — phụ cấp — THÊM so với `design.web.md` (8 thay vì 7).**
         *
         * Không phải "cho đủ": `/slip` đưa `slipAllowanceIncome` vào `netIncomeFrom()`
         * cho **cùng một người, cùng một kỳ**. Bỏ nó ở đây thì "thực nhận" của hồ sơ
         * **khác** con số trên tờ phiếu công đã in — đúng loại lệch số mà W10 mục 2 tồn
         * tại để bắt, và đúng lỗi `design.web.md` của O19 đã mắc một lần (*"comment
         * không sửa được lỗi"*).
         */
        withMoney
          ? apiFetch<OrgAllowance[]>('/allowances?scope=org')
          : Promise.resolve([] as OrgAllowance[]),
        /*
         * `apiFetchPaged`, **không** `apiFetch`: `/entry-audit-logs` là endpoint phân
         * trang (trả `meta`), và `apiFetch` sẽ ném vì shape không khớp.
         */
        apiFetchPaged<AuditLogRow>(
          `/entry-audit-logs?subject_member_id=${memberId}&page=1&page_size=${ACTIVITY_ROWS}`,
        ),
        /*
         * O12 phạm vi (`specs/org_teams/` REQ-1, REQ-2). Ba lời gọi, và **chỉ Chủ**:
         * hai endpoint `GET` kia `assert_owner` phía backend, nên gọi bằng vai khác
         * là 403 làm vỡ cả trang. Vai khác nhận `[]` — khối gán không render cho họ.
         *
         * `/workplaces?scope=org` thì mọi vai đọc được (đã dùng ở `/overview`).
         */
        apiFetch<OrgWorkplace[]>('/workplaces?scope=org'),
        isOwner(role)
          ? apiFetch<{ workplace_ids: string[] }>(`/organizations/members/${memberId}/workplaces`)
          : Promise.resolve({ workplace_ids: [] as string[] }),
        isOwner(role)
          ? apiFetch<{ workplace_ids: string[] }>(`/organizations/members/${memberId}/scope`)
          : Promise.resolve({ workplace_ids: [] as string[] }),
      ]),
    )
  } catch (err) {
    /*
     * ⚠️ `try/catch` quanh `requireSession` phải **ném tiếp** mọi thứ không nhận ra.
     *
     * `redirect()` của `requireSession` hoạt động bằng cách throw một error đặc biệt cho
     * Next bắt; nuốt nó ở đây là trang treo (docstring của `require-session.ts` cảnh báo
     * đúng điều này). `apiErrorCode` trả `null` cho error đó ⇒ rơi xuống `throw err`.
     */
    const code = apiErrorCode(err)
    // `ORG_006` = nhân sự không thuộc tổ chức này ⇒ 404 của Next, không phải lỗi 500.
    if (code === 'ORG_006') notFound()
    // `ORG_005` = 403 `ORG_NOT_MANAGER_UP`. Vai Nhân sự đã bị chặn ở trên, nên tới đây
    // nghĩa là backend siết chặt hơn bảng vai trò của web — hiện câu của backend.
    if (code === 'ORG_005') {
      return (
        <section className={s.wrap}>
          <h1 className={s.title}>{t('metaTitle')}</h1>
          <p className={s.lead}>{t('forbidden')}</p>
          <Link className={s.viewAll} href="/org">
            {t('backToOrg')}
          </Link>
        </section>
      )
    }
    throw err
  }

  const [
    member,
    entries,
    orgWorkTypes,
    memberRates,
    absences,
    advances,
    allowances,
    activity,
    orgWorkplaces,
    ownWorkplaces,
    managerScope,
  ] = fetched

  // `apiFetch` da nem voi ORG_006; guard nay chi de kieu khong the la `null`.
  if (!member) notFound()

  /*
   * **Lọc theo `member_id` SAU khi fetch** — `/entries?scope=org` không nhận bộ lọc theo
   * người (backend chưa có tham số đó), đúng cách `/overview` lọc theo công trình và
   * `/slip` lọc theo người được in phiếu.
   *
   * ⚪ Đây **không** phải tầng phân quyền thứ hai: Chủ/Kế toán *được* xem cả tổ chức, và
   * chọn ra một người là **lựa chọn của người dùng** ("mở hồ sơ anh Tư").
   */
  const memberEntries = entries.filter((e) => e.member_id === member.id)
  const memberAdvances = advances.filter((a) => a.member_id === member.id)
  const memberAbsences = groupAbsencesByMember(absences).get(member.id) ?? []

  return (
    <section className={s.wrap}>
      <header className={s.header}>
        <Link className={s.back} href="/org">
          ← {t('backToOrg')}
        </Link>
        <h1 className={s.title}>{member.display_name}</h1>
        <p className={s.lead}>{t('metaTitle')}</p>
      </header>

      {/* REQ-6 — một bộ chuyển kỳ cho cả trang. Ba khối bên dưới nhận **cùng** `span`
          từ đây, không tự tính. */}
      <OrgPeriodNav
        locale={locale}
        span={span}
        payPeriodEndDay={payPeriodEndDay}
        prevHref={`/org/${member.id}?anchor=${prevSpan.start}`}
        nextHref={`/org/${member.id}?anchor=${nextSpan.start}`}
      />

      <MemberIdentityCard locale={locale} member={member} role={role} />

      {/* Chuyển quyền Chủ **cố ý không có** ở đây (cùng lý do nút gỡ): nó không đảo
          ngược được từ phía người bấm. Nó vẫn ở `/org`. */}
      <MemberActions locale={locale} member={member} role={role} />

      {/* REQ-8 — gop nhan su trung. Chi Chu; component tu an voi vai khac. */}
      <MemberMergePanel member={member} role={role} />

      {/* O12 — 2 khối gán phạm vi. Tự ẩn khi tổ chức chưa có công trình nào (REQ-6). */}
      <MemberScopeControls
        member={member}
        viewerRole={role}
        workplaces={orgWorkplaces}
        memberWorkplaceIds={ownWorkplaces.workplace_ids}
        managerScopeIds={managerScope.workplace_ids}
      />

      <MemberPeriodWork
        locale={locale}
        role={role}
        span={span}
        member={member}
        entries={memberEntries}
        workTypes={orgWorkTypes}
        memberRates={memberRates}
      />

      <MemberPeriodMoney
        locale={locale}
        role={role}
        span={span}
        member={member}
        entries={memberEntries}
        workTypes={orgWorkTypes}
        memberRates={memberRates}
        advances={memberAdvances}
        allowances={allowances}
        absences={memberAbsences}
        standardWorkDays={orgStandardWorkDays(membership)}
        rateScheme={readRateScheme(membership.organization)}
      />

      <MemberRecentActivity
        locale={locale}
        memberId={member.id}
        rows={activity.data}
        limit={ACTIVITY_ROWS}
        workTypes={orgWorkTypes}
      />
    </section>
  )
}
