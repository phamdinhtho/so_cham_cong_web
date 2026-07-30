import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { PeriodSettingsForm } from '@/components/PeriodSettingsForm'
import { RateMatrix } from '@/components/RateMatrix'
import { WorkTypeManager } from '@/components/WorkTypeManager'
import { WorkplaceManager } from '@/components/WorkplaceManager'
import { apiFetch } from '@/lib/api'
import { requireSession } from '@/lib/require-session'
import type { UserSetting, WorkType, Workplace, WorkplaceRate } from '@/lib/models'
import {
  MONTHLY_GOAL_SETTING_KEY,
  PAY_PERIOD_SETTING_KEY,
  readMonthlyGoal,
  readPayPeriodEndDay,
} from '@/lib/stats'
import s from './settings.module.css'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'settings' })
  return { title: t('metaTitle') }
}

/**
 * **Thiết lập** — gộp `/work-types` + `/workplaces` + **ma trận đơn giá**
 * (hoàn tất pass gom màn hình 2026-07-30: 7 màn → 3).
 *
 * Ba khối trên cùng một màn vì chúng là **một quyết định**: "tôi làm những loại
 * công gì, cho những chủ nào, và mỗi chủ trả bao nhiêu cho từng loại". Tách ra 3
 * trang thì ô đơn giá ở trang thứ ba tham chiếu tới dữ liệu người dùng phải nhớ
 * từ 2 trang trước.
 *
 * Ma trận đơn giá (`workplace` REQ-5) trước đây **không có nhà**: web đọc và tính
 * đúng `workplace_rates` nhưng không có đường tạo/sửa — đơn giá riêng theo chủ chỉ
 * khai được trên app. Đây là chỗ tự nhiên của nó.
 *
 * Không có `export const dynamic = 'error'`: trang đọc cookie session.
 */
export default async function SettingsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  setRequestLocale(locale)
  const t = await getTranslations({ locale, namespace: 'settings' })

  const [workTypes, workplaces, rates, settings] = await requireSession(locale, () =>
    Promise.all([
      apiFetch<WorkType[]>('/work-types'),
      apiFetch<Workplace[]>('/workplaces'),
      apiFetch<WorkplaceRate[]>('/workplace-rates'),
      apiFetch<UserSetting[]>('/user-settings'),
    ]),
  )

  const sortedWorkplaces = [...workplaces].sort(
    (a, b) => Number(a.is_archived) - Number(b.is_archived) || a.sort_order - b.sort_order,
  )
  const activeWorkplaces = sortedWorkplaces.filter((wp) => !wp.is_archived)

  return (
    <>
      <h1>{t('title')}</h1>

      <div className={s.sections}>
        {/* Kỳ công đứng ĐẦU: nó đổi ranh giới kỳ nên đổi mọi con số ở 3 màn còn
            lại — quan trọng hơn cấu hình loại công/nơi làm việc. */}
        <section className={s.card}>
          <h2 className={s.sectionTitle}>{t('periodTitle')}</h2>
          <PeriodSettingsForm
            initialPayPeriodEndDay={readPayPeriodEndDay(settings)}
            initialMonthlyGoal={readMonthlyGoal(settings)}
            hasServerValues={settings.some(
              (row) => row.key === PAY_PERIOD_SETTING_KEY || row.key === MONTHLY_GOAL_SETTING_KEY,
            )}
          />
        </section>

        <section className={s.card}>
          <h2 className={s.sectionTitle}>{t('workTypesTitle')}</h2>
          <WorkTypeManager items={workTypes} />
        </section>

        <section className={s.card}>
          <h2 className={s.sectionTitle}>{t('workplacesTitle')}</h2>
          <WorkplaceManager items={sortedWorkplaces} />
        </section>

        <section className={s.card}>
          <h2 className={s.sectionTitle}>{t('rateMatrixTitle')}</h2>
          <RateMatrix
            locale={locale}
            workplaces={activeWorkplaces}
            workTypes={workTypes}
            rates={rates}
          />
        </section>
      </div>
    </>
  )
}
