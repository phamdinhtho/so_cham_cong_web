import { getTranslations } from 'next-intl/server'
import { Link } from '@/i18n/navigation'
import type { OrgMember } from '@/lib/org'
import { AUDIT_ACTIONS, type ActivityFilters as Filters } from '@/lib/org-activity'
import { actionLabel } from '@/components/ActivityLogList'
import s from './activity.module.css'

/**
 * Bộ lọc nhật ký — **form GET**, không JS.
 *
 * Submit về chính URL hiện tại nên nó giữ prefix locale và chạy khi JS tắt. Trạng thái
 * nằm hoàn toàn trong **URL** (REQ-2.1): một dòng nhật ký đang tranh chấp phải **chia
 * sẻ được bằng link**, và back/forward phải đúng.
 *
 * Server Component — không có state nào.
 */
export async function ActivityFilters({
  locale,
  filters,
  members,
  /**
   * `false` khi người xem là **Nhân sự**.
   *
   * 🔴 Lúc đó ô "theo nhân sự" **không được render**: phạm vi của họ đã cố định ở chính
   * mình, và chọn bất kỳ ai khác sẽ nhận **403** (REQ-1.4). Một ô lọc mà mọi lựa chọn
   * ngoài một cái đều lỗi thì không phải ô lọc — đó là bãi mìn.
   */
  showMemberFilter,
}: {
  locale: string
  filters: Filters
  members: OrgMember[]
  showMemberFilter: boolean
}) {
  const t = await getTranslations({ locale, namespace: 'org' })

  const sorted = [...members].sort((a, b) => a.display_name.localeCompare(b.display_name, locale))

  return (
    <form className={s.filters}>
      {showMemberFilter ? (
        <label className={s.field}>
          <span className={s.fieldLabel}>{t('activityFilterMember')}</span>
          <select className={s.input} name="member" defaultValue={filters.member ?? ''}>
            <option value="">{t('activityFilterAll')}</option>
            {sorted.map((m) => (
              <option key={m.id} value={m.id}>
                {m.display_name}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      <label className={s.field}>
        <span className={s.fieldLabel}>{t('activityFilterFrom')}</span>
        <input className={s.input} type="date" name="from" defaultValue={filters.from ?? ''} />
      </label>

      <label className={s.field}>
        <span className={s.fieldLabel}>{t('activityFilterTo')}</span>
        <input className={s.input} type="date" name="to" defaultValue={filters.to ?? ''} />
      </label>

      <label className={s.field}>
        <span className={s.fieldLabel}>{t('activityFilterAction')}</span>
        <select className={s.input} name="action" defaultValue={filters.action ?? ''}>
          <option value="">{t('activityFilterAll')}</option>
          {/*
            Đủ **6** giá trị, kể cả 3 cái chưa có nguồn sinh (`approve`/`reject` = O3
            Phase 2, `sync_overwrite` = O4). Lọc theo một loại chưa có dữ liệu chỉ ra 0
            kết quả — vô hại. Còn thiếu nó thì ngày O4 ship, người dùng thấy một loại
            thao tác trong danh sách mà **không lọc được**.
          */}
          {AUDIT_ACTIONS.map((a) => (
            <option key={a} value={a}>
              {actionLabel(t, a)}
            </option>
          ))}
        </select>
      </label>

      <div className={s.filterActions}>
        <button className={s.applyBtn} type="submit">
          {t('activityFilterApply')}
        </button>
        {/*
          Nút xoá bộ lọc là **link tới `/activity` trần**, không phải reset form: reset
          chỉ đổi ô nhập mà URL vẫn giữ bộ lọc cũ, nên trang không đổi và người dùng
          tưởng nút hỏng.
        */}
        <Link className={s.clearLink} href="/activity">
          {t('activityFilterClear')}
        </Link>
      </div>
    </form>
  )
}
