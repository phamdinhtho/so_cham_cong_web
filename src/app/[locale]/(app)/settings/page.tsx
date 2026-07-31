import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { PeriodSettingsForm } from '@/components/PeriodSettingsForm'
import { RateMatrix } from '@/components/RateMatrix'
import { WorkTypeManager } from '@/components/WorkTypeManager'
import { WorkplaceManager } from '@/components/WorkplaceManager'
import { OrgAllowanceManager } from '@/components/OrgAllowanceManager'
import { OrgRateMatrix } from '@/components/OrgRateMatrix'
import { OrgWorkTypeManager } from '@/components/OrgWorkTypeManager'
import { apiFetch } from '@/lib/api'
import { resolveAppMode } from '@/lib/mode-server'
import { canReadOrgAllowances, type OrgAllowance } from '@/lib/org-allowances'
import type { OrgWorkType } from '@/lib/org-catalog'
import { canReadOrgRates, type OrgWorkplaceRate } from '@/lib/org-rates'
import type { OrgMember, OrgMembership } from '@/lib/org'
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
  /*
   * Rẽ theo chế độ TRƯỚC khi gọi API — cùng khuôn với `/overview`.
   *
   * Nhánh cá nhân dưới đây gọi 4 endpoint mà nhánh tổ chức không dùng cái nào.
   * `resolveAppMode()` có `cache()` nên trang này và `(app)/layout.tsx` chắc chắn
   * thấy CÙNG một câu trả lời.
   */
  if ((await resolveAppMode()) === 'org') {
    return <OrgSettingsSection locale={locale} />
  }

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

/**
 * Nhánh **chế độ Tổ chức** của `/settings` — bảng giá công của tổ chức (O2).
 *
 * Ba khối cùng trả lời một câu hỏi: *"một ngày công của người này đáng bao nhiêu?"*
 * — nên chúng ở cùng một màn, đúng như bản cá nhân gộp loại công + nơi làm việc +
 * ma trận đơn giá.
 */
async function OrgSettingsSection({ locale }: { locale: string }) {
  const tOrg = await getTranslations({ locale, namespace: 'orgCatalog' })

  const membership = await requireSession(locale, () =>
    apiFetch<OrgMembership | null>('/organizations/me'),
  )
  if (!membership) {
    // Bật chế độ Tổ chức mà chưa có tổ chức: `/org` là nơi giải thích và cho tạo/tham
    // gia. Không tự chuyển hướng — người dùng bấm "Thiết lập" rồi bị đẩy sang URL khác
    // sẽ không hiểu chuyện gì vừa xảy ra.
    return <p className={s.hint}>{tOrg('workTypeReadOnlyHint')}</p>
  }

  const role = membership.role

  /*
   * 🔴 BỎ HẲN lượt fetch của Quản lý, không chỉ ẩn khối.
   *
   * `GET /workplace-rates?scope=org` và `GET /allowances?scope=org` trả **403** cho
   * `MANAGER`, và `apiFetch` **ném**. Nằm trong `Promise.all` thì một lượt 403 làm
   * **CẢ TRANG /settings sập** với mọi Quản lý — không phải "thiếu một khối".
   *
   * Hai agent làm hai panel khác nhau (C2, C3) độc lập cùng chỉ ra đúng chỗ này. Đó là
   * lý do nó là điều kiện của chỗ nối, không phải một tối ưu.
   */
  const readRates = canReadOrgRates(role)
  const readAllowances = canReadOrgAllowances(role)

  const [orgWorkTypes, members, rates, allowances] = await requireSession(locale, () =>
    Promise.all([
      apiFetch<OrgWorkType[]>('/work-types?scope=org'),
      apiFetch<OrgMember[]>('/organizations/members'),
      readRates ? apiFetch<OrgWorkplaceRate[]>('/workplace-rates?scope=org') : Promise.resolve([]),
      readAllowances ? apiFetch<OrgAllowance[]>('/allowances?scope=org') : Promise.resolve([]),
    ]),
  )

  return (
    <>
      <h1>{tOrg('workTypeTitle')}</h1>

      <div className={s.sections}>
        <section className={s.card}>
          <OrgWorkTypeManager locale={locale} role={role} items={orgWorkTypes} />
        </section>

        {/* Chỉ render khối khi vai trò đọc được — xem ghi chú 403 ở trên. */}
        {readRates && (
          <section className={s.card}>
            <OrgRateMatrix
              locale={locale}
              role={role}
              members={members}
              workTypes={orgWorkTypes}
              rates={rates}
              /* `member_id` của chính người xem — thêm vào `/organizations/me` ngày
                 2026-07-31 đúng vì màn này: không có nó, Nhân sự không biết hàng nào là
                 của mình. */
              viewerMemberId={membership.member_id ?? undefined}
            />
          </section>
        )}

        {readAllowances && (
          <section className={s.card}>
            <OrgAllowanceManager locale={locale} role={role} items={allowances} members={members} />
          </section>
        )}
      </div>
    </>
  )
}
