import Link from 'next/link'
import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { PeriodSettingsForm } from '@/components/PeriodSettingsForm'
import { RateMatrix } from '@/components/RateMatrix'
import { WorkTypeManager } from '@/components/WorkTypeManager'
import { WorkplaceManager } from '@/components/WorkplaceManager'
import { OrgAllowanceManager } from '@/components/OrgAllowanceManager'
import { OrgPeriodSettingsForm } from '@/components/OrgPeriodSettingsForm'
import { OrgShiftPolicyForm } from '@/components/OrgShiftPolicyForm'
import { OrgStarterPresetSection } from '@/components/OrgStarterPresetSection'
import { OrgOvertimeForm } from '@/components/OrgOvertimeForm'
import { OrgCalendarForm } from '@/components/OrgCalendarForm'
import { OrgRateSchemeForm } from '@/components/OrgRateSchemeForm'
import { OrgRateMatrix } from '@/components/OrgRateMatrix'
import { OrgSalaryModelPanel } from '@/components/OrgSalaryModelPanel'
import { OrgWorkTypeManager } from '@/components/OrgWorkTypeManager'
import { OrgWorkplaceManager } from '@/components/OrgWorkplaceManager'
import { apiFetch } from '@/lib/api'
import { ORG_SETTINGS_TABS, OrgSettingsTabs, type OrgSettingsTab } from './OrgSettingsTabs'
import { resolveAppMode } from '@/lib/mode-server'
import { canReadOrgAllowances, type OrgAllowance } from '@/lib/org-allowances'
import type { OrgWorkType } from '@/lib/org-catalog'
import type { OrgCalendar } from '@/lib/org-calendar'
import { readRateScheme, readRates as readRateTable } from '@/lib/org-rate-scheme'
import { canReadOrgRates, type OrgWorkplaceRate } from '@/lib/org-rates'
import { branchLabelKey, canWriteOrgWorkplaces, type OrgWorkplace } from '@/lib/org-workplaces'
import { isOwner, type OrgMember, type OrgMembership } from '@/lib/org'
import { approvalModeLabelKey, effectiveApprovalMode } from '@/lib/org-approval'
import { requireSession } from '@/lib/require-session'
import type { UserSetting, WorkType, Workplace, WorkplaceRate } from '@/lib/models'
import {
  MONTHLY_GOAL_SETTING_KEY,
  PAY_PERIOD_SETTING_KEY,
  readMonthlyGoal,
  readPayPeriodEndDay,
} from '@/lib/stats'
import s from './settings.module.css'

/** org_starter_preset REQ-8.2 — payload xem truoc. Chi TEN, chua co id. */
interface OrgStarterPreset {
  will_add: { work_types: string[]; workplaces: string[] }
  skipped: { work_types: string[]; workplaces: string[] }
}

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
export default async function SettingsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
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
    // O33 — năm của bảng ngày lễ đọc từ query (`?calendarYear=2027`); lạ ⇒ năm nay.
    const params = await searchParams
    const raw = params.calendarYear
    const year = Number(Array.isArray(raw) ? raw[0] : raw)
    const calendarYear = Number.isInteger(year) && year >= 2000 && year <= 2100 ? year : undefined
    // Tab đang chọn — chuỗi lạ (gõ tay URL) rơi về tab đầu ở `OrgSettingsSection`,
    // không phải lỗi.
    const rawTab = params.tab
    const tab = Array.isArray(rawTab) ? rawTab[0] : rawTab
    return <OrgSettingsSection locale={locale} calendarYear={calendarYear} rawTab={tab} />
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
async function OrgSettingsSection({
  locale,
  calendarYear,
  rawTab,
}: {
  locale: string
  calendarYear?: number
  rawTab?: string
}) {
  const tOrg = await getTranslations({ locale, namespace: 'orgCatalog' })
  /*
   * Tên biến `tTabs`, KHÔNG `t` — dù namespace `settings` cũng dùng `t` ở nhánh Cá
   * nhân của cùng file. Đó là namespace giống nhau nên không phạm luật của
   * `check-messages.mjs` (nó chỉ cấm MỘT tên biến trỏ tới HAI namespace khác
   * nhau), nhưng đặt tên khác vẫn rõ ràng hơn khi đọc trong hàm này.
   */
  const tTabs = await getTranslations({ locale, namespace: 'settings' })
  /*
   * 🔴 Tên **khác** `tOrg`/`tPeriod` là bắt buộc, không phải gu: `check-messages.mjs`
   * dò cặp biến ↔ namespace bằng **regex**, nên hai biến trùng tên cho hai namespace sẽ
   * làm nó kiểm sai. Đã có lỗi thật vì chuyện này ngay trong file này (gọi
   * `tOrg('periodTitle')` trong khi `tOrg` là `orgCatalog`).
   */
  const tWorkplace = await getTranslations({ locale, namespace: 'orgWorkplace' })
  /*
   * ⚠️ Biến **thứ hai**, gắn namespace `org` — khoá kỳ chốt công (O13) nằm ở đó, dùng
   * chung với `OrgPeriodNav` và `OrgPeriodSettingsForm`.
   *
   * ⛔ KHÔNG nhân bản 12 khoá sang `orgCatalog` cho tiện: hai bản của cùng một chuỗi sẽ
   * lệch nhau ở lần sửa copy tiếp theo, và bản lệch nằm ở màn nào thì không ai đoán được.
   *
   * 🔴 Tên **khác** `tOrg` là bắt buộc: `check-messages` dò biến ↔ namespace bằng regex
   * không có phạm vi, nên khai **cùng một tên biến** với hai namespace làm nó bỏ qua
   * trọn file — tức mọi khoá của trang này mất lớp kiểm tra. Chính lớp đó vừa bắt được
   * lỗi thật ở đây: bản đầu của tôi gọi `tOrg('periodTitle')`, mà `tOrg` là `orgCatalog`
   * chứ không phải `org` — next-intl sẽ nổ **lúc chạy**, `build` vẫn xanh.
   */
  const tPeriod = await getTranslations({ locale, namespace: 'org' })
  /* O5b — chuỗi khoá sổ, resolve ở server rồi truyền xuống Client Component. */
  const tLock = await getTranslations({ locale, namespace: 'orgPeriodLock' })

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

  /*
   * `/user-settings` là lời gọi **thứ năm, mới thêm cho O13** — trước đây nhánh tổ chức
   * chưa bao giờ đọc nó.
   *
   * Nó phục vụ ô kỳ **cá nhân** đứng cạnh ô kỳ tổ chức (REQ-7). Không phải "tiện thì
   * thêm": ẩn ô cá nhân đi thì người **chỉ** dùng chế độ Tổ chức không còn đường nào tìm
   * ra cài đặt cá nhân của chính mình — họ sẽ phải đoán rằng phải bật sang chế độ Cá
   * nhân trước, mà chẳng có gì nói cho họ biết điều đó.
   *
   * Endpoint này không phân quyền theo vai tổ chức (nó là dữ liệu của **tài khoản**), nên
   * không cần `readX ? ... : Promise.resolve([])` như hai lời gọi tiền.
   */
  /*
   * ⚠️ Công trình cấp tổ chức (O12) — tới 2026-08-03 lời gọi này nằm sau cờ `orgV2Enabled()`.
   *
   * Khác mọi lời gọi khác trong lô này: backend **đang chạy** mà chưa deploy `A5` sẽ
   * trả **200 OK kèm công trình CÁ NHÂN của người gọi** — không 400, không 404. Lý do:
   * `scope=org` đã là giá trị hợp lệ trong `ATTENDANCE_SCOPES` từ 31/07, nhưng
   * `/workplaces` controller trước A5 **không đọc nó**.
   *
   * Hệ quả nếu bỏ cờ: màn Thiết lập tổ chức liệt kê **nơi làm việc riêng của Owner**
   * như thể đó là công trình của tổ chức. Đây là suy giảm **nguy hiểm**, khác hẳn
   * O13/O17 nơi vắng field chỉ dẫn tới mặc định cũ.
   *
   * ✅ **Không** cần gác theo vai — `GET /workplaces?scope=org` cho **mọi vai** đọc
   * (REQ-1.2), khác hai lời gọi tiền ở trên. Tên công trình không phải trường tiền.
   */
  /*
   * org_starter_preset REQ-8.2/8.4 — xem truoc bo mau con thieu.
   *
   * ⚠️ Goi CHI khi la Chu. Goi roi bat 403 la moi lan Ke toan/Quan ly mo Cai dat lai
   * co mot request chac chan hong trong log — nhieu va vo ich.
   *
   * `.catch(() => null)` — backend chua deploy route nay (404) va "khong co gi de
   * them" cho cung mot ket qua o UI: an muc. De 404 noi len la vo ca trang Thiet lap.
   */
  const [orgWorkTypes, members, rates, allowances, userSettings, workplaces, periodLocks, calendar, starterPreset] =
    await requireSession(locale, () =>
      Promise.all([
        apiFetch<OrgWorkType[]>('/work-types?scope=org'),
        apiFetch<OrgMember[]>('/organizations/members'),
        readRates
          ? apiFetch<OrgWorkplaceRate[]>('/workplace-rates?scope=org')
          : Promise.resolve([]),
        readAllowances ? apiFetch<OrgAllowance[]>('/allowances?scope=org') : Promise.resolve([]),
        apiFetch<UserSetting[]>('/user-settings'),
        apiFetch<OrgWorkplace[]>('/workplaces?scope=org'),
        /*
         * O5b OQ-3 — **danh sách** kỳ đã chốt sổ, chỉ để biết *"có kỳ nào khoá không"*.
         *
         * 📌 Đọc ở đây chứ **không** dùng cờ `has_locked_periods` trong response của
         * `PATCH /organizations`: cờ đó chỉ về **sau** khi người dùng bấm Lưu, mà câu cảnh
         * báo phải có mặt **trước** lúc họ cân nhắc đổi ngày chốt. Cả hai đường đều tồn
         * tại và `design.web.md` đã nêu sẵn — đây là đường phù hợp với màn này.
         *
         * ⚪ Không gate theo vai: đường đọc `/period-locks` cho **mọi vai** (REQ-6).
         *
         * `.catch(() => [])` — backend chưa deploy (404) và "chưa khoá kỳ nào" cho cùng
         * một kết quả: không hiện cảnh báo. Để 404 nổi lên là vỡ cả trang Thiết lập.
         */
        apiFetch<unknown[]>('/period-locks').catch(() => [] as unknown[]),
        // O33 — backend đang chạy có thể chưa có route này ⇒ `null`, card ẩn, không lỗi.
        apiFetch<OrgCalendar>(
          `/organizations/calendar${calendarYear ? `?year=${calendarYear}` : ''}`,
        ).catch(() => null),
        isOwner(role)
          ? apiFetch<OrgStarterPreset>(
              // 🔴 PHAI truyen locale, va phai la CUNG locale ma nut ap gui di. Thieu no
              // thi may chu mac dinh `vi`: xem truoc so khop ten tieng Viet trong khi ap
              // lai ghi ten tieng Anh — nguoi dung thay mot dang, nhan mot dang khac.
              `/organizations/starter-preset?locale=${locale}`,
            ).catch(() => null)
          : Promise.resolve(null),
      ]),
    )

  /*
   * 4 tab thay cho 6 khối (10 form nếu tính cả các form lồng trong khối kỳ chốt
   * công) xếp thẳng đuôi nhau trước đây — chốt với chủ dự án 2026-09-24.
   *
   * `period`/`salary`/`catalog` LUÔN có nội dung (form kỳ chốt công, mô hình
   * lương, loại công đều render vô điều kiện) — chỉ `allowances` cần lọc theo
   * `readAllowances`, cùng điều kiện đã ẩn khối Phụ cấp trước đây.
   */
  const availableTabs = ORG_SETTINGS_TABS.filter((tab) => tab !== 'allowances' || readAllowances)
  const activeTab: OrgSettingsTab = availableTabs.includes(rawTab as OrgSettingsTab)
    ? (rawTab as OrgSettingsTab)
    : availableTabs[0]
  const tabLabels: Record<OrgSettingsTab, string> = {
    org: tTabs('orgTabs.org'),
    period: tTabs('orgTabs.period'),
    salary: tTabs('orgTabs.salary'),
    catalog: tTabs('orgTabs.catalog'),
    allowances: tTabs('orgTabs.allowances'),
  }

  return (
    <>
      <h1>{tOrg('workTypeTitle')}</h1>

      {/*
        org_plan_tier REQ-4 — dòng gói, TRƯỚC mọi form cấu hình. Vắng field
        (backend chưa deploy) đối xử như 'free'; giá trị lạ (bậc tương lai
        chưa có tên dịch) hiện thô — thà xấu còn hơn nói sai gói của người ta.
      */}
      <p className={s.planLine}>
        {tPeriod('planLabel')}:{' '}
        {!membership.organization.plan || membership.organization.plan === 'free'
          ? tPeriod('planFree')
          : membership.organization.plan}
      </p>

      <OrgSettingsTabs
        active={activeTab}
        available={availableTabs}
        labels={tabLabels}
        navLabel={tTabs('orgTabsNav')}
      />

      <div className={s.sections}>
        {/* Tab "Tổ chức" — thông tin doanh nghiệp + link nhanh đến trang quản lý. */}
        {activeTab === 'org' && (
        <section className={s.card}>
          <h2 className={s.sectionTitle}>{tTabs('orgTabs.org')}</h2>
          <div className={s.orgInfoBlock}>
            <p className={s.orgInfoName}>{membership.organization.name}</p>
            <p className={s.orgInfoMeta}>
              {tPeriod(`size.${membership.organization.size}`)}
              {' · '}
              {tPeriod(approvalModeLabelKey(effectiveApprovalMode(membership.organization)))}
            </p>
            {isOwner(role) ? (
              <Link href="/org?tab=settings" className={s.orgInfoCta}>
                {tTabs('orgInfoEditCta')} →
              </Link>
            ) : (
              <Link href="/org" className={s.orgInfoCta}>
                {tTabs('orgInfoViewCta')} →
              </Link>
            )}
          </div>
        </section>
        )}

        {/* Tab "Kỳ lương & ca làm" — kỳ chốt công đứng ĐẦU trong nhóm này: nó đổi
            ranh giới kỳ nên đổi mọi con số ở các nhóm còn lại. */}
        {activeTab === 'period' && (
        <section className={s.card}>
          <h2 className={s.sectionTitle}>{tPeriod('periodTitle')}</h2>
          {/*
            Hai khối **cạnh nhau**, mỗi khối nói rõ nó ảnh hưởng chế độ nào (REQ-7).
            Chốt 2026-08-01 sau khi cân ba phương án (ẩn ô cá nhân · hiện kèm ghi chú ·
            hiện cạnh nhau): đặt cạnh nhau là cách duy nhất làm sự khác biệt giữa hai ô
            **nhìn thấy được** thay vì phải đọc mới biết.
          */}
          <div className={s.periodPair}>
            <div className={s.periodCol}>
              <h3 className={s.periodColTitle}>{tPeriod('periodOrgLabel')}</h3>
              <OrgPeriodSettingsForm
                initialEndDay={membership.organization.pay_period_end_day ?? 0}
                canEdit={isOwner(role)}
                /*
                  Chuỗi đã resolve ở **Server** Component này rồi truyền xuống —
                  `OrgPeriodSettingsForm` là Client Component, và đọc namespace
                  `orgPeriodLock` trong đó sẽ buộc thêm nó vào `clientMessages`, tức nhồi
                  payload vào MỌI trang của app. Xem prop `lockedPeriodsNotice`.
                */
                lockedPeriodsNotice={
                  periodLocks.length > 0 ? tLock('settingsHasLockedPeriods') : null
                }
              />
              {/*
                O23 — policy ngoài khung giờ ca, đặt cùng cột "tổ chức": nó là
                cấu hình cấp tổ chức đi qua cùng `PATCH /organizations`, và
                người đọc cột này đang ở đúng mạch "luật chấm công của cả đội".
                Vắng field (backend chưa deploy O23) ⇒ 'pending' — đúng mặc
                định của migration, form vẫn hiện và lần Lưu đầu sẽ ghi thật.
              */}
              {/*
                org_starter_preset REQ-8.1 — CHI Chu (`starterPreset` chi khac null khi
                `isOwner`). An voi vai khac la an cho do vo duyen; may chu van chot bang
                `assert_owner`.

                Chuoi resolve o day roi truyen xuong prop — doc namespace trong Client
                Component se nhoi payload vao MOI trang, xem `OrgPeriodSettingsForm`.
              */}
              {starterPreset && (
                <div>
                  <h3 className={s.periodColTitle}>{tOrg('starterPresetTitle')}</h3>
                  <OrgStarterPresetSection
                    willAdd={[
                      ...starterPreset.will_add.work_types,
                      ...starterPreset.will_add.workplaces,
                    ]}
                    skipped={[
                      ...starterPreset.skipped.work_types,
                      ...starterPreset.skipped.workplaces,
                    ]}
                    labels={{
                      lead: tOrg('starterPresetLead'),
                      nothing: tOrg('starterPresetNothing'),
                      willAdd: tOrg('starterPresetWillAdd'),
                      skipped: tOrg('starterPresetSkipped'),
                      apply: tOrg('starterPresetApply'),
                    }}
                  />
                </div>
              )}
              <OrgShiftPolicyForm
                initialPolicy={membership.organization.out_of_window_policy ?? 'pending'}
                canEdit={isOwner(role)}
              />
              {/*
                O22 — luật làm-thêm của nhóm lương giờ, cùng cột "luật giờ của tổ
                chức". Vắng field (backend chưa deploy O22) ⇒ 8 / 1.5 — đúng mặc
                định của migration, lần Lưu đầu sẽ ghi thật.
              */}
              <OrgOvertimeForm
                initialThresholdHours={membership.organization.ot_threshold_hours ?? 8}
                initialMultiplier={membership.organization.ot_multiplier ?? 1.5}
                canEdit={isOwner(role)}
              />
              {/*
                org_time_blocks REQ-8 — chế độ hệ số + 8 hệ số, ngay dưới Làm thêm giờ: cùng
                một câu hỏi "giờ này ra bao nhiêu tiền". Vắng field (backend chưa deploy) ⇒
                flat + mặc định luật, lần Lưu đầu sẽ ghi thật.
              */}
              <OrgRateSchemeForm
                initialScheme={readRateScheme(membership.organization)}
                initialRates={readRateTable(membership.organization as unknown as Record<string, unknown>)}
                canEdit={isOwner(role)}
              />
              {/*
                O33 — lịch làm việc & ngày lễ, cùng cột "luật giờ của tổ chức": nó quyết
                loại ngày đóng lên từng công (đầu vào của hệ số). `null` = backend chưa có
                route ⇒ ẩn. `key` đổi theo dữ liệu để form nhận bản mới sau revalidate
                (draft nghỉ tuần reset), thay cho việc tự sync state với props.
              */}
              {calendar ? (
                <OrgCalendarForm
                  key={`${calendar.year}|${calendar.weekly_rest_days.join(',')}|${calendar.holidays
                    .map((h) => `${h.id}:${h.enabled ? 1 : 0}:${h.name}`)
                    .join('|')}`}
                  initial={calendar}
                  canEdit={isOwner(role)}
                />
              ) : null}
            </div>

            <div className={s.periodCol}>
              <h3 className={s.periodColTitle}>{tPeriod('periodSelfLabel')}</h3>
              <p className={s.periodColHint}>{tPeriod('periodSelfHint')}</p>
              <PeriodSettingsForm
                initialPayPeriodEndDay={readPayPeriodEndDay(userSettings)}
                initialMonthlyGoal={readMonthlyGoal(userSettings)}
                hasServerValues={userSettings.some(
                  (row) =>
                    row.key === PAY_PERIOD_SETTING_KEY || row.key === MONTHLY_GOAL_SETTING_KEY,
                )}
              />
            </div>
          </div>
        </section>
        )}

        {/*
          Tab "Lương & hệ số": mô hình lương trả lời "mỗi người tính theo cách nào",
          ma trận đơn giá trả lời "mỗi loại công/nơi làm đáng bao nhiêu" — cùng một
          câu hỏi lớn "tiền ra sao", khác câu hỏi "kỳ này tính từ ngày nào" của tab
          Kỳ lương & ca làm.
        */}
        {activeTab === 'salary' && (
        <>
        <section className={s.card}>
          <h2 className={s.sectionTitle}>{tPeriod('salaryModelTitle')}</h2>
          <OrgSalaryModelPanel
            locale={locale}
            members={members}
            role={role}
            standardWorkDays={membership.organization.standard_work_days ?? 26}
            // `?? 12` là mức mặc định của backend, KHÔNG phải `?? 0`: `0` nghĩa
            // là "tổ chức không cho phép năm", một câu trả lời khác hẳn với
            // "chưa đọc được giá trị".
            annualLeaveDays={membership.organization.annual_leave_days ?? 12}
            canEdit={isOwner(role)}
          />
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
        </>
        )}

        {/* Tab "Chi nhánh & loại việc" — loại công và nơi làm là cùng một quyết
            định ("tôi làm gì, ở đâu"), tách khỏi "tiền ra sao" của tab Lương. */}
        {activeTab === 'catalog' && (
        <>
        <section className={s.card}>
          <OrgWorkTypeManager locale={locale} role={role} items={orgWorkTypes} />
        </section>

        {/*
          Công trình / địa điểm (O12). Hai điều kiện, **cả hai đều cần**:

          `workplaces.length > 0 || canWrite` — REQ-4: tổ chức chưa khai công trình
             nào thì màn hình phải trông **giống hệt hôm nay**. Nhưng Chủ vẫn phải thấy
             nút "Thêm", nếu không sẽ không có đường nào tạo cái đầu tiên.
        */}
        {(workplaces.length > 0 || canWriteOrgWorkplaces(role)) && (
          <section className={s.card}>
            {/*
              org_branches REQ-1 (K7) — tiêu đề khối theo **loại hình kinh doanh**. Đây
              là chỗ quan trọng nhất của REQ-1: chủ quán cà phê đọc "Nơi làm việc" thì
              không nhận ra đây là chỗ khai chi nhánh — đúng lỗ hổng làm cả epic O35 tồn
              tại. Dữ liệu KHÔNG đổi, chỉ chữ đổi.
            */}
            <h2 className={s.sectionTitle}>
              {tWorkplace(branchLabelKey(membership.organization.business_type))}
            </h2>
            {/*
              org_branches REQ-4 — `workTypes` để chọn ca nào áp cho chi nhánh nào.
              ⚠️ Prop này có mặc định `[]` nên đứt ở đây KHÔNG làm build đỏ, khối chọn ca
              chỉ im lặng biến mất. Cùng bẫy đã đứt một lần với `workplaces` của
              `OrgDayEntries` (02/08).
            */}
            <OrgWorkplaceManager
              role={role}
              canDisplayQr={membership.can_display_qr}
              items={workplaces}
              workTypes={orgWorkTypes}
              branchLabelKey={branchLabelKey(membership.organization.business_type)}
            />
          </section>
        )}
        </>
        )}

        {/* Tab "Phụ cấp" — chỉ tồn tại khi `readAllowances` (đã lọc ở `availableTabs`). */}
        {activeTab === 'allowances' && readAllowances && (
          <section className={s.card}>
            <OrgAllowanceManager locale={locale} role={role} items={allowances} members={members} />
          </section>
        )}
      </div>
    </>
  )
}
