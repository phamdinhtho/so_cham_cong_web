import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { apiFetch } from '@/lib/api'
import { requireSession } from '@/lib/require-session'
import {
  canManageMoney,
  canWriteEntries,
  orgOvertimeConfig,
  type OrgMember,
  type OrgMembership,
} from '@/lib/org'
import type { OrgWorkType } from '@/lib/org-catalog'
import type { OrgWorkplaceRate } from '@/lib/org-rates'
import { projectedShiftCost, shiftOtWarnings } from '@/lib/org-shift-cost'
import {
  activeSwaps,
  mondayOf,
  weekDates,
  type ShiftAssignment,
  type ShiftOpening,
  type ShiftSwap,
} from '@/lib/org-shifts'
import { OrgShiftMatrix } from './OrgShiftMatrix'
import { OrgShiftSwapPanel } from './OrgShiftSwapPanel'
import s from './shifts.module.css'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'orgShifts' })
  return { title: t('metaTitle') }
}

/**
 * **Bảng xếp ca tuần** — nhân sự × 7 ngày (O7,
 * `../../../../../../specs/org_shift_schedule/` REQ-1, REQ-2).
 *
 * Web vẽ ma trận tuần vì có chỗ; mobile cùng feature xếp theo NGÀY. Đọc =
 * mọi vai (Nhân sự bị server siết còn dòng mình — REQ-3.1, nên bảng của họ
 * tự ít dòng đi ở phần chip, KHÔNG cần logic riêng); ghi = Chủ + Quản lý.
 *
 * `?week=YYYY-MM-DD` — luôn chuẩn hoá về thứ Hai; link phát ra từ trang
 * mang tham số theo (bài học `?anchor=` của `/slip`).
 *
 * Không `dynamic = 'error'` — trang đọc cookie session (ƒ Dynamic, rule 7).
 */
export default async function OrgShiftsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ week?: string }>
}) {
  const { locale } = await params
  setRequestLocale(locale)
  const t = await getTranslations({ locale, namespace: 'orgShifts' })

  const membership = await requireSession(locale, () =>
    apiFetch<OrgMembership | null>('/organizations/me'),
  )
  if (!membership) {
    return <p className={s.denied}>{t('noOrg')}</p>
  }

  const { week } = await searchParams
  // Chuẩn hoá MỌI đầu vào về thứ Hai: gõ tay `?week=` giữa tuần vẫn ra đúng
  // tuần đó thay vì một "tuần" lệch trục bắt đầu thứ Năm.
  const weekStart = mondayOf(week && /^\d{4}-\d{2}-\d{2}$/.test(week) ? week : todayIso())
  const days = weekDates(weekStart)

  // Tiền dự kiến CHỈ cho vai quản tiền (REQ-5.2 thoả bằng dữ liệu: với vai
  // khác, đơn giá riêng không fetch và các key tiền vốn không tới tay).
  const showMoney = canManageMoney(membership.role)

  const [members, workTypes, assignments, openings, swaps, memberRates] = await Promise.all([
    requireSession(locale, () => apiFetch<OrgMember[]>('/organizations/members')),
    requireSession(locale, () => apiFetch<OrgWorkType[]>(`/work-types?scope=org`)),
    requireSession(locale, () =>
      apiFetch<ShiftAssignment[]>(
        `/shift-assignments?scope=org&from=${days[0]}&to=${days[6]}`,
      ),
    ),
    // Vòng 2 (REQ-8) — suất mở, mọi vai đọc nguyên vẹn.
    requireSession(locale, () =>
      apiFetch<ShiftOpening[]>(`/shift-openings?scope=org&from=${days[0]}&to=${days[6]}`),
    ),
    // Vòng 3 — backend đang chạy có thể chưa deploy: panel vắng mặt, không sập trang.
    apiFetch<ShiftSwap[]>(`/shift-swaps?scope=org&from=${days[0]}&to=${days[6]}`).catch(
      () => [] as ShiftSwap[],
    ),
    showMoney
      ? apiFetch<OrgWorkplaceRate[]>('/workplace-rates?scope=org').catch(
          () => [] as OrgWorkplaceRate[],
        )
      : Promise.resolve([] as OrgWorkplaceRate[]),
  ])

  const active = activeSwaps(swaps)
  // Ước tính trên MỌI nhân sự có ca xếp (kể cả vừa ngưng) — tiền đi theo ca.
  const cost = showMoney
    ? projectedShiftCost({ assignments, workTypes, members, memberRates })
    : null
  const otWarnings = showMoney
    ? shiftOtWarnings(assignments, workTypes, members, orgOvertimeConfig(membership).thresholdHours)
    : []
  const membersById = new Map(members.map((m) => [m.id, m]))
  const num = new Intl.NumberFormat(locale === 'vi' ? 'vi-VN' : 'en-US')
  const otList = otWarnings
    .map(
      (w) =>
        `${membersById.get(w.memberId)?.display_name ?? '?'} (${w.date.slice(8, 10)}/${w.date.slice(5, 7)}: ${num.format(w.plannedHours)}h)`,
    )
    .join(', ')

  return (
    <div className={s.wrap}>
      <h1 className={s.title}>{t('title')}</h1>
      <p className={s.lead}>{t('subtitle')}</p>
      {cost && (
        <p className={s.costLine}>
          {t('costLine', { amount: num.format(Math.round(cost.total)) })}{' '}
          <span className={s.costNote}>{t('costNote')}</span>
          {cost.uncomputable > 0 && (
            <span className={s.costNote}>
              {' '}
              · {t('costUncomputable', { count: cost.uncomputable })}
            </span>
          )}
        </p>
      )}
      {otWarnings.length > 0 && <p className={s.otWarning}>{t('otWarning', { list: otList })}</p>}
      <OrgShiftMatrix
        weekStart={weekStart}
        members={members.filter((m) => m.status === 'ACTIVE')}
        workTypes={workTypes}
        assignments={assignments}
        openings={openings}
        swaps={active}
        today={todayIso()}
        canWrite={canWriteEntries(membership.role)}
        viewerRole={membership.role}
        myMemberId={membership.member_id ?? null}
      />
      <OrgShiftSwapPanel
        swaps={active}
        workTypes={workTypes}
        myMemberId={membership.member_id ?? null}
        canWrite={canWriteEntries(membership.role)}
      />
    </div>
  )
}

/** `yyyy-MM-dd` hôm nay theo giờ VN — trang nói về lịch làm việc VN. */
function todayIso(): string {
  return new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10)
}
