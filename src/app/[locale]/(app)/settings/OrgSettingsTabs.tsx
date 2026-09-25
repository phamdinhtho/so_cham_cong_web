import { Link } from '@/i18n/navigation'
import s from './settings.module.css'

export type OrgSettingsTab = 'org' | 'period' | 'salary' | 'catalog' | 'allowances'

export const ORG_SETTINGS_TABS: readonly OrgSettingsTab[] = ['org', 'period', 'salary', 'catalog', 'allowances']

/**
 * Thanh tab của `/settings` chế độ Doanh nghiệp — gộp 6 khối trước đây xếp
 * thẳng đuôi nhau (10 form nếu tính cả các form lồng trong khối kỳ chốt
 * công) thành 4 nhóm theo câu hỏi chúng trả lời.
 *
 * Chuyển tab qua **query `?tab=`**, không `useState`: khớp convention đã có
 * ở chính trang này (`?calendarYear=`) và ở `/overview` (`?anchor=`) — state
 * xem được qua URL, chia sẻ được bằng link, và trang vẫn là Server Component
 * thuần, không cần bọc `'use client'` chỉ để đổi tab.
 */
export function OrgSettingsTabs({
  active,
  available,
  labels,
  navLabel,
}: {
  active: OrgSettingsTab
  /** Chỉ liệt kê tab có nội dung cho vai đang xem — ẩn tab rỗng thay vì để
   *  người dùng bấm vào một tab không có gì. */
  available: readonly OrgSettingsTab[]
  labels: Record<OrgSettingsTab, string>
  navLabel: string
}) {
  if (available.length <= 1) return null

  return (
    <nav className={s.tabs} aria-label={navLabel}>
      {available.map((tab) => (
        <Link
          key={tab}
          href={`/settings?tab=${tab}`}
          className={tab === active ? `${s.tab} ${s.tabCurrent}` : s.tab}
          aria-current={tab === active ? 'page' : undefined}
        >
          {labels[tab]}
        </Link>
      ))}
    </nav>
  )
}
