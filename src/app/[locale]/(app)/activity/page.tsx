import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { Link } from '@/i18n/navigation'
import { ActivityLogList } from '@/components/ActivityLogList'
import { LinkPending } from '@/components/LinkPending'
import { apiFetch, apiFetchPaged } from '@/lib/api'
import { resolveAppMode } from '@/lib/mode-server'
import { canExport, type OrgMember, type OrgMembership } from '@/lib/org'
import type { OrgWorkType } from '@/lib/org-catalog'
import {
  activityHref,
  buildActivityQuery,
  hasActiveFilters,
  isAuditTargetType,
  parseActivityFilters,
  type AuditLogRow,
} from '@/lib/org-activity'
import { requireSession } from '@/lib/require-session'
import { ActivityFilters } from './ActivityFilters'
import s from './activity.module.css'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'org' })
  return { title: t('activityTitle') }
}

/**
 * **Nhật ký hoạt động** (O11) — spec `../../../../../specs/org_activity_log/`.
 *
 * ## Route này KHÔNG có trên nav, và đó là chủ đích
 *
 * `lib/nav.ts` giữ 5 mục. Nhật ký là bề mặt **tra cứu khi tranh chấp**, không phải việc
 * hằng ngày — một mục nav thứ 6 cho nó sẽ làm loãng 5 mục còn lại trên điện thoại.
 * Đường vào: link ở khối tổ chức của `/overview`, và lịch sử từng bản ghi ở `/entries`.
 *
 * ⚠️ Đánh đổi thành thật: route không có trên nav thì **chỉ tìm được qua link**. Nếu
 * người dùng nói *"không biết xem nhật ký ở đâu"* thì lời giải là **link nổi hơn**, không
 * phải thêm mục nav — hoặc lúc đó mới thêm, dựa trên phản hồi thật.
 *
 * ## Mọi vai đều vào được
 *
 * Kể cả **Nhân sự** (REQ-1.0): server tự siết phạm vi còn dòng về chính họ. Nên ở đây
 * **không** có nhánh "bạn không có quyền" — thứ duy nhất khác biệt theo vai là **ô lọc
 * theo nhân sự** và **nút Xuất**.
 *
 * Không có `export const dynamic = 'error'`: trang đọc cookie session.
 */
export default async function ActivityPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{
    page?: string
    member?: string
    from?: string
    to?: string
    action?: string
  }>
}) {
  const { locale } = await params
  setRequestLocale(locale)
  const sp = await searchParams
  const t = await getTranslations({ locale, namespace: 'org' })

  /*
   * Nhật ký là khái niệm **cấp tổ chức** — `entry_audit_logs.organization_id` là NOT
   * NULL. Ở chế độ Cá nhân nó không có nghĩa gì: người dùng sửa bản ghi của **chính
   * mình** thì không có ai để đối soát với.
   *
   * Nói ra thay vì 404: người dùng bấm một link từ `/overview` rồi nhận 404 sẽ tưởng
   * link hỏng.
   */
  if ((await resolveAppMode()) !== 'org') {
    return (
      <div className={s.notice}>
        <h1 className={s.title}>{t('activityTitle')}</h1>
        <p>{t('activityPersonalMode')}</p>
        <Link className={s.cta} href="/entries">
          {t('activityPersonalModeCta')}
        </Link>
      </div>
    )
  }

  const filters = parseActivityFilters(sp)

  const membership = await requireSession(locale, () =>
    apiFetch<OrgMembership | null>('/organizations/me'),
  )

  if (!membership) {
    return (
      <div className={s.notice}>
        <h1 className={s.title}>{t('onboardTitle')}</h1>
        <p>{t('dashboardNoOrg')}</p>
        <Link className={s.cta} href="/org">
          {t('dashboardNoOrgCta')}
        </Link>
      </div>
    )
  }

  const role = membership.role
  const isMember = role === 'MEMBER'

  /*
   * `/organizations/members` **chỉ gọi khi không phải Nhân sự**: nó phục vụ duy nhất ô
   * lọc theo người, mà ô đó bị bỏ với Nhân sự (REQ-1.4 — mọi lựa chọn ngoài chính mình
   * đều 403). Gọi rồi không dùng là kéo về danh sách toàn bộ đồng nghiệp cho một người
   * không cần nó.
   */
  /*
   * 🔴 Lời gọi thứ ba (`/work-types?scope=org`) **thêm 2026-07-31 sau khi xem dữ liệu
   * thật** — `design.web.md` chỉ liệt 2 lời gọi.
   *
   * Lý do: `changes.work_type_id` chứa **UUID**. Không có bảng tra tên, một dòng nhật ký
   * đổi loại công hiện nguyên `adbceb41-524c-…` — vô nghĩa trên một tài liệu đối soát.
   * Và dòng `delete` **luôn** có `work_type_id` trong ảnh chụp trước, nên nó không phải
   * ca hiếm.
   *
   * ⚪ Rẻ: danh mục loại công của một tổ chức là danh sách ngắn, và `/entries` +
   * `/overview` đã gọi nó sẵn.
   */
  /*
   * 🔴 Lời gọi thứ **tư** (O12 REQ-10) — trong CÙNG `Promise.all`, không thêm một vòng
   * chờ nào.
   *
   * Nó trả lời câu web không tự biết được: *"tổ chức này đã có sự kiện cấu hình chưa"*.
   * Thiếu nó thì chỉ còn hai cách, cả hai đều tệ: suy từ trang đang xem (**hỏng im
   * lặng** — trang 1 toàn dòng `entry` không chứng minh được gì) hoặc gọi một request
   * cho mỗi loại (2 request thừa hôm nay, **4** sau `org_teams`).
   */
  const [log, members, workTypes, targets] = await requireSession(locale, () =>
    Promise.all([
      apiFetchPaged<AuditLogRow>(`/entry-audit-logs?${buildActivityQuery(filters)}`),
      isMember
        ? Promise.resolve([] as OrgMember[])
        : apiFetch<OrgMember[]>('/organizations/members'),
      apiFetch<OrgWorkType[]>('/work-types?scope=org'),
      apiFetch<{ target_types: string[] }>('/entry-audit-logs/target-types'),
    ]),
  )

  /*
   * ⚠️ **Giao với `AUDIT_TARGET_TYPES` là bắt buộc, không phải phòng xa.**
   *
   * Backend có thể trả một loại mà bản web đang chạy chưa có nhãn — đúng kịch bản
   * `org_teams` deploy trước web. Đưa thẳng vào `<option>` là **next-intl ném lúc
   * chạy**, còn `build` thì vẫn xanh. Bỏ qua giá trị lạ ở đây là suy giảm êm: dòng log
   * của loại đó **vẫn hiện** trong danh sách, chỉ là không lọc riêng được.
   */
  const availableTargets = targets.target_types.filter(isAuditTargetType)

  const workTypeNames = new Map(workTypes.map((w) => [w.id, w.name]))

  const filtering = hasActiveFilters(filters)
  // `total_pages` do SERVER tính — không tự chia lại (xem ghi chú ở `lib/org-activity.ts`).
  const pages = log.meta.total_pages

  return (
    <section className={s.wrap}>
      <header className={s.header}>
        <h1 className={s.title}>{t('activityTitle')}</h1>
        <p className={s.lead}>{isMember ? t('activityLeadMember') : t('activityLead')}</p>
      </header>

      <ActivityFilters
        locale={locale}
        filters={filters}
        members={members}
        showMemberFilter={!isMember}
        availableTargets={availableTargets}
      />

      {/*
        Nút Xuất chỉ cho Chủ + Kế toán (`ROLES_THAT_CAN_EXPORT`). Quản lý **không** thấy
        nút — xuất file là mang dữ liệu **ra khỏi** hệ thống, khác hẳn xem trên màn hình.

        ⚠️ `/export` **bắt buộc** khoảng ngày. Nên khi chưa chọn, ta hiện **lời nhắc**
        thay vì một nút chắc chắn trả 400: để người dùng bấm rồi mới biết là bắt họ đoán.
      */}
      {canExport(role) ? (
        filters.from && filters.to ? (
          <a
            className={s.exportBtn}
            href={`/bff/export/activity-csv?from=${filters.from}&to=${filters.to}${
              filters.member ? `&member=${filters.member}` : ''
            }`}
          >
            {t('activityExport')}
          </a>
        ) : (
          <p className={s.exportHint}>{t('activityExportNeedRange')}</p>
        )
      ) : null}

      {log.data.length === 0 ? (
        /*
         * 🔴 HAI câu rỗng khác nhau (REQ-3), phân biệt bằng **có bộ lọc hay không** —
         * KHÔNG bằng `total_items`.
         *
         * `total_items === 0` không phân biệt được *"tổ chức chưa có hoạt động nào"* (chờ
         * dữ liệu) với *"không có kết quả cho bộ lọc này"* (nới bộ lọc). Gộp lại thì
         * người dùng ngồi chờ một thứ đã có sẵn, chỉ vì bộ lọc đang chặn nó.
         */
        <div className={s.empty}>
          <p>{filtering ? t('activityEmptyNoMatch') : t('activityEmptyNoData')}</p>
          {filtering ? (
            <Link className={s.cta} href="/activity">
              {t('activityFilterClear')}
            </Link>
          ) : null}
        </div>
      ) : (
        <>
          <ActivityLogList locale={locale} rows={log.data} workTypeNames={workTypeNames} />

          {pages > 1 ? (
            <nav className={s.pager}>
              {filters.page > 1 ? (
                <Link
                  className={s.pageLink}
                  href={activityHref({ ...filters, page: filters.page - 1 })}
                >
                  {t('activityPagePrev')}
                  <LinkPending />
                </Link>
              ) : (
                <span className={s.pageLinkOff}>{t('activityPagePrev')}</span>
              )}

              <span className={s.pageInfo}>
                {t('activityPageInfo', { page: filters.page, pages })}
              </span>

              {filters.page < pages ? (
                <Link
                  className={s.pageLink}
                  href={activityHref({ ...filters, page: filters.page + 1 })}
                >
                  {t('activityPageNext')}
                  <LinkPending />
                </Link>
              ) : (
                <span className={s.pageLinkOff}>{t('activityPageNext')}</span>
              )}
            </nav>
          ) : null}
        </>
      )}
    </section>
  )
}
