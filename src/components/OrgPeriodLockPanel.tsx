import { getTranslations } from 'next-intl/server'
import { canManageMoney, isOwner, type OrgRole } from '@/lib/org'
import { type PeriodLock } from '@/lib/org-period-lock'
import { OrgPeriodLockActions } from './OrgPeriodLockActions'
import s from './OrgPeriodLockPanel.module.css'

/**
 * Badge **"Đã chốt sổ"** + nút chốt/mở khoá — O5b
 * (spec `../../../specs/org_period_lock/design.web.md`, W4).
 *
 * Đứng **ngay trên bảng công** ở `/overview`: khoá sổ là một **trạng thái của kỳ**, không
 * phải một trang. Đặt nó cạnh số liệu là đặt đúng chỗ người ta nhìn thấy số liệu — cùng lý
 * do `/activity` cố ý không có mục nav riêng.
 *
 * ══════════════════════════════════════════════════════════════════════════════
 * Bảng trạng thái — 5 dòng, và dòng thứ 2 là dòng dễ làm sai nhất
 * ══════════════════════════════════════════════════════════════════════════════
 *
 * | Trạng thái | Hiện gì |
 * |---|---|
 * | Chưa khoá + vai khoá được | Nút **"Chốt sổ kỳ này"** |
 * | Chưa khoá + vai khác | **KHÔNG render gì cả** |
 * | Đã khoá | Badge + người chốt + thời điểm — **mọi vai** (REQ-6) |
 * | Đã khoá + là Chủ | Thêm nút **"Mở khoá"** |
 *
 * 📌 **Dải cảnh báo lệch (REQ-6.3) KHÔNG ở đây — nó ở `OrgTimesheetMatrix`** (W6). Cả
 * `design.web.md` W4 và W6 đều nhắc tới nó, nhưng đặt ở hai chỗ nghĩa là **hai dải cảnh
 * báo cho cùng một sự lệch**, ngay cạnh nhau. Ma trận là nơi có **cả** ảnh chụp **và** số
 * tính lại trong tay, và là nơi những con số bị lệch đang hiện — cảnh báo phải nằm cạnh
 * thứ nó nói về.
 *
 * 🔴 **Dòng 2 không render gì, kể cả một dòng "kỳ chưa chốt".** Với Nhân sự và Quản lý,
 * một dòng như thế là nhiễu thuần: họ không làm gì được với nó, và nó chiếm chỗ ngay trên
 * bảng công — thứ họ mở trang này để xem.
 *
 * 🔴 **Nút không có quyền thì KHÔNG RENDER, không làm mờ** (REQ-7). Làm mờ là mời gọi
 * người dùng đi tìm cách bật nó lên; không render là nói đúng sự thật — thao tác đó không
 * thuộc vai của họ.
 *
 * ⚠️ Đây là **bố cục**, chặn thật ở backend (3 allowlist của `design.api.md`).
 */
export async function OrgPeriodLockPanel({
  emptyDays = [],
  locale,
  role,
  lock,
  span,
  anchor,
}: {
  /** O25 REQ-3 — ngày làm việc đã qua mà cả đội 0 bản ghi (tính ở page). */
  emptyDays?: string[]
  locale: string
  /** Vai trò của **người đang xem**. */
  role: OrgRole
  /** `null` = kỳ chưa khoá, **hoặc** backend đang chạy chưa deploy `/period-locks`
   * (cờ `orgV2Enabled()` đã xoá 2026-08-03 — hai trạng thái này nhìn y hệt nhau). */
  lock: PeriodLock | null
  span: { start: string; end: string }
  /** Ngày neo của kỳ đang xem — gửi lên `POST /period-locks`. */
  anchor: string
}) {
  const t = await getTranslations({ locale, namespace: 'orgPeriodLock' })

  const canLock = canManageMoney(role)
  const canUnlock = isOwner(role)

  // Dòng 2 của bảng trên: chưa khoá + không có quyền chốt ⇒ không render gì.
  if (!lock && !canLock) return null

  const periodLabel = `${span.start} → ${span.end}`

  return (
    <section className={s.panel} aria-label={t('title')}>
      <div className={s.row}>
        {lock ? (
          <>
            {/* Badge hiện cho MOI vai (REQ-6) — Nhân sự cần biết số trên phiếu là số cuối. */}
            <span className={s.badge}>{t('lockedBadge')}</span>
            <span className={s.meta}>
              {t('lockedBy', {
                name: lock.locked_by_display_name,
                // Thời điểm chốt, format theo locale đang xem. `locked_at` là ISO từ server.
                at: new Date(lock.locked_at).toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US'),
              })}
            </span>
            <span className={s.period}>{periodLabel}</span>
          </>
        ) : (
          <span className={s.hint}>{t('emptyPeriodHint')}</span>
        )}

        {/*
          Nút nằm trong một Client Component vì chúng cần `useTransition` + dialog nhập lý
          do. Chuỗi truyền qua **props** — namespace `orgPeriodLock` cố ý KHÔNG nằm trong
          `clientMessages` của `[locale]/layout.tsx`, vì mọi thứ ở đó đi vào payload của
          MỌI trang. Cùng khuôn `PrintOptionsBar` và `NewsletterForm`.
        */}
        <OrgPeriodLockActions
          anchor={anchor}
          lockId={lock?.id ?? null}
          canLock={canLock}
          canUnlock={canUnlock}
          labels={{
            lockAction: t('lockAction'),
            unlockAction: t('unlockAction'),
            lockConfirmTitle: t('lockConfirmTitle', { period: periodLabel }),
            lockConfirmBody: t('lockConfirmBody'),
            /* O25 REQ-3 — cảnh báo, không chặn: ngày nghỉ chung cả đội là hợp lệ. */
            lockWarnEmptyDays:
              emptyDays.length > 0
                ? t('lockWarnEmptyDays', {
                    count: emptyDays.length,
                    days: emptyDays
                      .slice(0, 5)
                      .map((d) => d.slice(8, 10) + '/' + d.slice(5, 7))
                      .join(', '),
                  })
                : undefined,
            unlockConfirmTitle: t('unlockConfirmTitle', { period: periodLabel }),
            unlockConfirmBody: t('unlockConfirmBody'),
            unlockReasonLabel: t('unlockReasonLabel'),
            unlockReasonRequired: t('unlockReasonRequired'),
          }}
        />
      </div>

      {lock && <p className={s.note}>{t('snapshotNote')}</p>}
    </section>
  )
}
