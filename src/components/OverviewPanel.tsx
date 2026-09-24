'use client'

import { useTranslations } from 'next-intl'
import { useState, useSyncExternalStore, useTransition } from 'react'
import { ButtonSpinner } from '@/components/Spinner'
import { createEntry, type ActionResult } from '@/app/[locale]/(app)/entries/actions'
import { saveDayOff } from '@/app/[locale]/(app)/day-offs/actions'
import { Link } from '@/i18n/navigation'
import { errorMessageKeyForCode } from '@/lib/api-errors'
import type { DayOff, DayOffReason, Entry, WorkType } from '@/lib/models'
import {
  IconAlertTriangle,
  IconCalendarCheck,
  IconClose,
  IconClock,
  IconCompass,
  IconPayments,
  IconSettings,
} from './icons'
import s from './OverviewPanel.module.css'

const REASONS: readonly DayOffReason[] = ['normal', 'sick', 'leave', 'holiday', 'other']

/** Cờ ẩn khối "Bắt đầu từ đâu" — tiện ích riêng trình duyệt, không phải state
 *  quan trọng, nên chỉ sống trong `localStorage` (không đồng bộ máy chủ). */
const QUICK_GUIDE_DISMISS_KEY = 'scc_overview_guide_dismissed'

/*
 * `localStorage` là một external store, nên đọc/ghi nó qua `useSyncExternalStore`
 * thay vì `useState` + `useEffect`: gọi `setState` bên trong `useEffect` bị chính
 * `eslint-plugin-react-hooks` của repo cấm (cascading render), và đây đúng là
 * trường hợp hook đó sinh ra để xử lý — đồng bộ với một nguồn dữ liệu NGOÀI React,
 * không phải tính lại state từ props.
 */
const guideDismissListeners = new Set<() => void>()

function subscribeGuideDismissed(onChange: () => void) {
  guideDismissListeners.add(onChange)
  return () => guideDismissListeners.delete(onChange)
}

function getGuideDismissedSnapshot() {
  try {
    return localStorage.getItem(QUICK_GUIDE_DISMISS_KEY) === '1'
  } catch {
    return false
  }
}

// Server không có `localStorage` — coi như chưa từng ẩn, khớp bản HTML gửi về client.
function getGuideDismissedServerSnapshot() {
  return false
}

function persistGuideDismissed() {
  try {
    localStorage.setItem(QUICK_GUIDE_DISMISS_KEY, '1')
  } catch {
    // Không lưu được (private mode, site data bị chặn) — lần sau khối lại hiện,
    // chấp nhận được, không chặn thao tác nào khác.
  }
  guideDismissListeners.forEach((onChange) => onChange())
}

export interface OverviewAlert {
  key: string
  /** Chỗ để bấm sang, nếu cảnh báo đó có việc cần làm. */
  href?: string
  /** Tham số cho chuỗi l10n (ví dụ số ngày trống). */
  values?: Record<string, string | number>
}

/**
 * Màn **Tổng quan** — trang đích sau đăng nhập.
 *
 * Trả lời **"giờ tôi cần làm gì"**. Không phải "kỳ này tôi được nhận bao nhiêu" —
 * đó là `/reconcile`, và ranh giới đó là lý do màn này được phép tồn tại.
 *
 * ⚠️ **Không có bộ chuyển kỳ.** "Giờ tôi cần làm gì" không có thời quá khứ; thêm
 * `‹ ›` là biến đây thành màn thống kê thứ ba. Neo cứng vào **hôm nay**.
 *
 * ⚠️ Tên: **không** gọi là "Dashboard". Chữ đó đã thuộc **O16 — Web dashboard cho
 * Owner/Manager** (chế độ Doanh nghiệp, v2.x). Hai thứ cùng tên là mở đường cho
 * nhầm lẫn kéo dài.
 */
export function OverviewPanel({
  locale,
  todayIso,
  todayEntries,
  todayDayOff,
  defaultWorkType,
  goal,
  workUnits,
  netIncome,
  daysElapsed,
  daysTotal,
  emptyDayCount,
  alerts,
}: {
  locale: string
  todayIso: string
  todayEntries: Entry[]
  todayDayOff: DayOff | null
  /** Loại công dùng cho nút 1 chạm — `null` khi người dùng chưa có loại công nào. */
  defaultWorkType: WorkType | null
  goal: number
  workUnits: number
  netIncome: number
  daysElapsed: number
  daysTotal: number
  emptyDayCount: number
  alerts: OverviewAlert[]
}) {
  const t = useTranslations('overview')
  const tDayOffs = useTranslations('dayOffs')
  const tErrors = useTranslations('errors')

  const [error, setError] = useState<string | null>(null)
  const [dayOffOpen, setDayOffOpen] = useState(false)
  const [reason, setReason] = useState<DayOffReason>('normal')
  /** Nút vừa bấm — để vòng quay chỉ hiện ở đúng nút đó, không hiện trên cả hai nút. */
  const [busyKey, setBusyKey] = useState<'checkIn' | 'dayOff' | null>(null)
  const [pending, startTransition] = useTransition()

  const guideDismissed = useSyncExternalStore(
    subscribeGuideDismissed,
    getGuideDismissedSnapshot,
    getGuideDismissedServerSnapshot,
  )

  const money = new Intl.NumberFormat(locale)
  const decimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 })

  function handle(result: ActionResult) {
    setError(result.ok ? null : tErrors(errorMessageKeyForCode(result.errorCode)))
    if (result.ok) setDayOffOpen(false)
  }

  /**
   * Chấm công hôm nay — 1 chạm.
   *
   * `hours` gửi `standard_hours` của loại công, **không** hardcode 8. Đây là lệch
   * **có chủ đích** với nút 1-chạm của app (`app_providers.dart` hardcode 8 kể cả
   * khi loại công có `standardHours = 12`) — nhưng khớp với sheet chi tiết ngày
   * của app, và là con số đúng. Ghi ra đây để lần sau không ai "sửa cho giống app"
   * mà không biết app tự nó đã không nhất quán.
   */
  function checkInToday() {
    if (!defaultWorkType) return
    setBusyKey('checkIn')
    startTransition(async () => {
      handle(
        await createEntry({
          date: todayIso,
          work_type_id: defaultWorkType.id,
          hours: defaultWorkType.standard_hours,
        }),
      )
    })
  }

  function markTodayOff() {
    setBusyKey('dayOff')
    startTransition(async () => {
      handle(await saveDayOff({ date: todayIso, reason }))
    })
  }

  const goalPercent = goal > 0 ? Math.min(100, Math.round((workUnits / goal) * 100)) : 0
  const hasCheckedInToday = todayEntries.length > 0

  return (
    <div className={s.wrap}>
      {error ? (
        <p className={s.error} role="alert">
          {error}
        </p>
      ) : null}

      {/* ── B1: HÔM NAY — lý do chính màn này tồn tại ─────────────────── */}
      <section className={s.today}>
        <div className={s.todayHead}>
          <h2 className={s.todayTitle}>
            <IconCalendarCheck />
            {t('todayTitle')}
          </h2>
          <span className={s.todayDate}>{todayIso}</span>
        </div>

        <p className={s.todayStatus}>
          {hasCheckedInToday
            ? t('todayLogged', { count: todayEntries.length })
            : todayDayOff
              ? t('todayIsDayOff', { reason: tDayOffs(`reason.${todayDayOff.reason}`) })
              : t('todayNotLogged')}
        </p>

        <div className={s.todayActions}>
          {/*
            Đã chấm rồi thì KHÔNG hiện nút chấm nữa — đổi thành link sang Chấm công.
            Cố ý không làm toggle như app: `toggle()` của app XOÁ bản ghi khi chạm
            lần hai, và một hành động xoá 1-chạm trên trang đích là quá dễ bấm nhầm.
          */}
          {hasCheckedInToday || !defaultWorkType ? (
            <Link className={s.primaryBtn} href="/entries">
              {t('goToTimesheet')}
            </Link>
          ) : (
            <button
              className={s.primaryBtn}
              type="button"
              onClick={checkInToday}
              disabled={pending}
              aria-busy={pending && busyKey === 'checkIn'}
            >
              {/* Nhãn nói RÕ loại công: lựa chọn "loại công đầu tiên" không bao giờ
                  được là phỏng đoán im lặng. */}
              {pending && busyKey === 'checkIn' ? <ButtonSpinner /> : null}
              {t('checkInToday', { workType: defaultWorkType.name })}
            </button>
          )}

          {!todayDayOff ? (
            <button
              className={s.ghostBtn}
              type="button"
              onClick={() => setDayOffOpen((v) => !v)}
              disabled={pending}
            >
              {t('markTodayOff')}
            </button>
          ) : null}
        </div>

        {dayOffOpen ? (
          <div className={s.dayOffEditor}>
            {/* `reason` là field BẮT BUỘC của backend nên đây là 2 chạm, không phải
                1 — nói thật thay vì chọn ngầm giúp người dùng. */}
            <select
              className={s.select}
              value={reason}
              onChange={(e) => setReason(e.target.value as DayOffReason)}
              aria-label={tDayOffs('fieldReason')}
            >
              {REASONS.map((r) => (
                <option key={r} value={r}>
                  {tDayOffs(`reason.${r}`)}
                </option>
              ))}
            </select>
            <button
              className={s.submit}
              type="button"
              onClick={markTodayOff}
              disabled={pending}
              aria-busy={pending && busyKey === 'dayOff'}
            >
              {pending && busyKey === 'dayOff' ? <ButtonSpinner /> : null}
              {tDayOffs('save')}
            </button>
            <button
              className={s.ghostBtn}
              type="button"
              onClick={() => setDayOffOpen(false)}
              disabled={pending}
            >
              {tDayOffs('cancel')}
            </button>
          </div>
        ) : null}
      </section>

      {/* ── Định hướng ngắn cho người mới — không phải wizard, chỉ 3 dòng ── */}
      {!guideDismissed && (
        <section className={s.guide}>
          <div className={s.guideHead}>
            <h2 className={s.guideTitle}>{t('quickGuideTitle')}</h2>
            <button
              className={s.guideDismiss}
              type="button"
              onClick={persistGuideDismissed}
              aria-label={t('quickGuideDismiss')}
            >
              <IconClose />
            </button>
          </div>
          <ul className={s.guideList}>
            <li>
              <IconCalendarCheck />
              {t('quickGuideStep1')}
            </li>
            <li>
              <IconPayments />
              {t('quickGuideStep2')}
            </li>
            <li>
              <IconSettings />
              {t('quickGuideStep3')}
            </li>
          </ul>
        </section>
      )}

      <div className={s.grid}>
        {/* ── B2: mục tiêu kỳ — con số DUY NHẤT không lấy được từ /reconcile ── */}
        <section className={s.card}>
          <h2 className={s.cardTitle}>
            <IconCompass />
            {t('goalTitle')}
          </h2>
          <div className={s.goalRow}>
            <div
              className={s.ring}
              style={{ '--pct': `${goalPercent}` } as React.CSSProperties}
              role="img"
              aria-label={t('goalAria', { percent: goalPercent })}
            >
              <span className={s.ringText}>{goalPercent}%</span>
            </div>
            <div className={s.goalNumbers}>
              <span className={s.goalMain}>
                {decimal.format(workUnits)} / {decimal.format(goal)}
              </span>
              <span className={s.goalHint}>{t('goalUnit')}</span>
              {/* Mục tiêu PHẲNG cho cả kỳ, không chia tỷ lệ ngày — khớp app. */}
              <span className={s.goalHint}>{t('goalFlatNote')}</span>
            </div>
          </div>
        </section>

        {/* ── B4: nhịp kỳ ───────────────────────────────────────────────── */}
        <section className={s.card}>
          <h2 className={s.cardTitle}>
            <IconClock />
            {t('paceTitle')}
          </h2>
          <ul className={s.paceList}>
            <li>
              <span>{t('paceElapsed')}</span>
              <strong>
                {daysElapsed}/{daysTotal}
              </strong>
            </li>
            <li>
              <span>{t('paceRemaining')}</span>
              <strong>{Math.max(0, daysTotal - daysElapsed)}</strong>
            </li>
            <li>
              <span>{t('paceEmpty')}</span>
              <strong className={emptyDayCount > 0 ? s.warnNumber : undefined}>
                {emptyDayCount}
              </strong>
            </li>
          </ul>
        </section>

        {/* ── B5: MỘT dòng tiền + link, cố ý không phải cả sổ ───────────── */}
        <section className={s.card}>
          <h2 className={s.cardTitle}>
            <IconPayments />
            {t('moneyTitle')}
          </h2>
          <p className={netIncome < 0 ? s.moneyNegative : s.money}>
            {money.format(Math.round(netIncome))}
          </p>
          {/* Nói rõ là TẠM TÍNH: phụ cấp phân bổ cho cả kỳ kể cả ngày chưa tới, nên
              giữa kỳ con số này cao hơn thực tế. `/reconcile` cũng vậy nên 2 màn
              khớp nhau — đừng "sửa" riêng ở đây, đó là tạo lệch. */}
          <p className={s.moneyNote}>{t('moneyEstimate')}</p>
          <Link className={s.cardLink} href="/reconcile">
            {t('goToReconcile')}
          </Link>
        </section>
      </div>

      {/* ── B3: việc cần xử lý ────────────────────────────────────────── */}
      {alerts.length > 0 ? (
        <section className={s.card}>
          <h2 className={s.cardTitle}>
            <IconAlertTriangle />
            {t('alertsTitle')}
          </h2>
          <ul className={s.alertList}>
            {alerts.map((alert) => (
              <li key={alert.key} className={s.alertRow}>
                <span>{t(`alert.${alert.key}`, alert.values ?? {})}</span>
                {alert.href ? (
                  <Link className={s.alertLink} href={alert.href}>
                    {t('alertAction')}
                  </Link>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  )
}
