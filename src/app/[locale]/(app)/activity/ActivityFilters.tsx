import { getTranslations } from 'next-intl/server'
import { SubmitPending } from '@/components/SubmitPending'
import { Link } from '@/i18n/navigation'
import type { OrgMember } from '@/lib/org'
import {
  AUDIT_ACTIONS,
  type ActivityFilters as Filters,
  type AuditTargetType,
} from '@/lib/org-activity'
 import { actionLabel, targetTypeLabel } from '@/components/ActivityLogList'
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
  /**
   * Các loại đối tượng **đang thực sự có** trong tổ chức (O12 REQ-10), đã lọc qua
   * `isAuditTargetType` ở `page.tsx`.
   *
   * 🔴 Mảng có **<= 1** phần tử ⇒ ô lọc **không được render**: tổ chức chưa có sự kiện
   * cấu hình nào thì màn hình phải trông y hệt trước O12, và một ô lọc chỉ có đúng một
   * lựa chọn là một ô lọc vô dụng.
   */
  availableTargets,
}: {
  locale: string
  filters: Filters
  members: OrgMember[]
  showMemberFilter: boolean
  availableTargets: AuditTargetType[]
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

      {/*
        🔴 O12 REQ-10 — ô lọc này **có điều kiện**, khác 3 ô trên.

        `<= 1` chứ không `=== 0`: tổ chức chỉ có dòng bản ghi công thì màn hình phải
        trông **y hệt trước O12**, và một ô lọc với đúng một lựa chọn không giúp được gì.

        📌 Nguồn là các loại **đang thực sự có**, không phải `AUDIT_TARGET_TYPES`. Nhờ
        vậy tổ chức có nhân sự nhưng chưa có công trình nào **không** bị chào một lựa
        chọn chắc chắn ra 0 kết quả. Với Nhân sự, backend trả cứng `['entry']` nên ô này
        tự biến mất — không cần điều kiện `isMember` nào ở đây.
      */}
      {availableTargets.length > 1 ? (
        <label className={s.field}>
          <span className={s.fieldLabel}>{t('activityFilterTarget')}</span>
          <select className={s.input} name="target" defaultValue={filters.target ?? ''}>
            <option value="">{t('activityFilterAll')}</option>
            {availableTargets.map((target) => (
              <option key={target} value={target}>
                {targetTypeLabel(t, target)}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      <div className={s.filterActions}>
        <SubmitPending className={s.applyBtn}>{t('activityFilterApply')}</SubmitPending>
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
