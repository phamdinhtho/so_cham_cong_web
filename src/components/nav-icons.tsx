import type { AppNavKey } from '@/lib/nav'
import { IconCalendarCheck, IconChart, IconPayments, IconSettings, IconUsers } from './icons'

/**
 * Icon cho `APP_NAV` — dùng chung bởi `BottomNav` (thanh đáy mobile) và
 * `AppShell` (nav desktop), để hai nơi không định nghĩa hai bản có thể lệch
 * nhau khi thêm/đổi mục nav.
 */
export const APP_NAV_ICONS: Record<AppNavKey, (p: { className?: string }) => React.ReactElement> = {
  overview: IconChart,
  org: IconUsers,
  entries: IconCalendarCheck,
  reconcile: IconPayments,
  settings: IconSettings,
}
