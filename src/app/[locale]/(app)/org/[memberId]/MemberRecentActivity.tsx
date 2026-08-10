import { getTranslations } from 'next-intl/server'
import { Link } from '@/i18n/navigation'
import { ActivityLogList } from '@/components/ActivityLogList'
import { activityHref, type AuditLogRow } from '@/lib/org-activity'
import type { OrgWorkType } from '@/lib/org-catalog'
import s from './profile.module.css'

/**
 * **Khối lịch sử hoạt động** của hồ sơ nhân sự — REQ-5, chốt OQ-2 (10 dòng gần nhất).
 *
 * ## 🔴 Tái dùng `ActivityLogList`, KHÔNG tự format dòng nhật ký
 *
 * Hai lý do, lý do thứ hai nặng hơn:
 *
 * 1. Dòng nhật ký mang `hidden_field_count` — *"còn N trường bạn không được xem"*. Tự
 *    format là làm **bản thứ hai** của luật ẩn tiền, và bản thứ hai sẽ là bản quên mất
 *    dòng đó khi O-nào-đó thêm một trường tiền mới.
 * 2. Đây là nội dung người ta đọc khi **tranh chấp tiền công**. Hai cách trình bày cùng
 *    một sự việc là thứ tệ nhất có thể có — nó cho hai bên hai câu chuyện.
 *
 * ## Vì sao 10 dòng + một link, không phải cả danh sách
 *
 * Nhiều hơn thì hồ sơ thành hai trang chồng lên nhau (nhật ký là bề mặt **tra cứu**, có
 * bộ lọc và phân trang riêng ở `/activity`); ít hơn thì phải bấm sang chỗ khác mới thấy
 * được gì.
 */
export async function MemberRecentActivity({
  locale,
  memberId,
  rows,
  limit,
  workTypes,
}: {
  locale: string
  memberId: string
  /** `GET /entry-audit-logs?subject_member_id=…` — backend đã lọc, đã sắp mới nhất trước. */
  rows: AuditLogRow[]
  /** Chỉ để nói ra con số trong câu chú thích — page là nơi đặt `page_size`. */
  limit: number
  /**
   * Danh mục loại công, để đổi `changes.work_type_id` từ **UUID** sang tên đọc được.
   *
   * 🔴 Thiếu nó thì một dòng đổi loại công hiện nguyên `adbceb41-524c-…` trên một tài
   * liệu đối soát — lỗi đã xảy ra thật ở `/activity` (sửa 2026-07-31).
   */
  workTypes: OrgWorkType[]
}) {
  const t = await getTranslations({ locale, namespace: 'orgMemberProfile' })

  const workTypeNames = new Map(workTypes.map((w) => [w.id, w.name]))

  return (
    <section className={s.section}>
      <h2 className={s.sectionTitle}>{t('activityTitle')}</h2>

      {rows.length === 0 ? (
        <p className={s.empty}>{t('activityEmpty')}</p>
      ) : (
        <>
          {/*
            `hideSubject` — mọi dòng đều nói về **cùng một người** (server đã lọc theo
            `subject_member_id`), nên nhắc lại tên ở từng dòng là nhiễu. Cùng cách
            `/entries` dùng nó cho lịch sử một bản ghi.
          */}
          <ActivityLogList locale={locale} rows={rows} hideSubject workTypeNames={workTypeNames} />
          <p className={s.note}>{t('activityLimitNote', { count: limit })}</p>
        </>
      )}

      {/*
        Link **luôn** hiện, kể cả khi 0 dòng: `/activity` có bộ lọc theo khoảng ngày, nên
        *"kỳ này không có gì"* không đồng nghĩa *"chưa từng có gì"*.

        ⚠️ Dùng `activityHref()` chứ không tự ghép chuỗi — tên tham số ở URL của web
        (`member`) **khác** tên ở API (`subject_member_id`), và chỗ dịch hai tên đó là
        `buildActivityQuery`. Tự ghép là chọn sai một trong hai tên.
      */}
      <Link className={s.viewAll} href={activityHref({ member: memberId })}>
        {t('activityViewAll')} →
      </Link>
    </section>
  )
}
