import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { apiFetch } from '@/lib/api'
import { requireSession } from '@/lib/require-session'
import { canWriteEntries, type OrgMember, type OrgMembership } from '@/lib/org'
import type { OrgWorkType } from '@/lib/org-catalog'
import {
  mondayOf,
  weekDates,
  type ShiftAssignment,
  type ShiftOpening,
} from '@/lib/org-shifts'
import { OrgShiftMatrix } from './OrgShiftMatrix'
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

  const [members, workTypes, assignments, openings] = await Promise.all([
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
  ])

  return (
    <div className={s.wrap}>
      <h1 className={s.title}>{t('title')}</h1>
      <p className={s.lead}>{t('subtitle')}</p>
      <OrgShiftMatrix
        weekStart={weekStart}
        members={members.filter((m) => m.status === 'ACTIVE')}
        workTypes={workTypes}
        assignments={assignments}
        openings={openings}
        canWrite={canWriteEntries(membership.role)}
        viewerRole={membership.role}
        myMemberId={membership.member_id ?? null}
      />
    </div>
  )
}

/** `yyyy-MM-dd` hôm nay theo giờ VN — trang nói về lịch làm việc VN. */
function todayIso(): string {
  return new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10)
}
