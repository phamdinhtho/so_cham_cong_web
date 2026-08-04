import type { OrgEntry } from './org-timesheet'
import { UNKNOWN_MEMBER_ROW_ID } from './org-timesheet'

/**
 * Chấm giờ vào–ra (O23) — helper thuần, spec `../../../specs/clock_in_out/design.web.md`.
 *
 * Ở `lib/` vì đó là vùng Vitest phủ được (cùng lý do `org-timesheet.ts`).
 *
 * ⚠️ File này KHÔNG tính `is_open`/`missing_clock_out` — server là nguồn duy
 * nhất của ngưỡng 16h; web tự tính là dựng bản thứ hai của một hằng số mà
 * không compiler nào giữ cho khớp.
 *
 * Múi giờ: sản phẩm MỘT múi giờ (Asia/Ho_Chi_Minh) — hằng số, cùng quyết
 * định với `shift_window.ts` phía backend (REQ-1.3).
 */

const VN_OFFSET_MS = 7 * 3600_000

/** 45 → "45′" · 65 → "1g 05′" — cho cột muộn/sớm trên bảng công. */
export function formatShiftMinutes(n: number): string {
  if (n < 60) return `${n}′`
  const h = Math.floor(n / 60)
  const m = n % 60
  return `${h}g ${String(m).padStart(2, '0')}′`
}

/** 'HH:mm' theo giờ VN của một mốc ISO — hiển thị badge/ô giờ của form. */
export function hhmmFromIso(iso: string | null | undefined): string {
  if (!iso) return ''
  const d = new Date(new Date(iso).getTime() + VN_OFFSET_MS)
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`
}

/** Mốc ra có rơi sang ngày kế so với `date` của bản ghi không (ca đêm) — trạng thái đầu của cờ "sang ngày kế" trên form. */
export function isNextDay(entryDate: string, clockOutIso: string | null | undefined): boolean {
  if (!clockOutIso) return false
  const d = new Date(new Date(clockOutIso).getTime() + VN_OFFSET_MS)
  return d.toISOString().slice(0, 10) !== entryDate
}

/**
 * Ghép ISO datetime cho form nhập hộ (W7): ngày của bản ghi + 'HH:mm' người
 * nhập (giờ VN) → ISO UTC. `nextDay` = mốc ra sang ngày kế (ca đêm, REQ-1.4).
 *
 * Không validate 'HH:mm' ở đây — `<input type="time">` đã ép định dạng, và
 * server validate lần nữa (`@IsISO8601` + CHECK).
 */
export function combineClock(date: string, hhmm: string, nextDay = false): string {
  let day = date
  if (nextDay) {
    const d = new Date(`${date}T00:00:00Z`)
    d.setUTCDate(d.getUTCDate() + 1)
    day = d.toISOString().slice(0, 10)
  }
  return new Date(`${day}T${hhmm}:00+07:00`).toISOString()
}

export interface LateEarlyTotal {
  late: number
  early: number
}

/**
 * Tổng phút muộn / về sớm theo người trong kỳ đang xem (REQ-4.1) — input là
 * entries ĐÃ lọc theo kỳ (kỳ do `?anchor=` sẵn có quyết, cùng nguồn với ma
 * trận). Key theo `member_id`; bản ghi không rõ chủ gộp về
 * `UNKNOWN_MEMBER_ROW_ID` — cùng luật "không được biến mất khỏi tổng" của
 * `org-timesheet.ts`.
 *
 * Bản ghi ĐANG MỞ không đóng góp gì (REQ-5 — chưa tan ca thì chưa có số):
 * `late_minutes` của nó server vẫn trả, nhưng cộng nửa chừng rồi cộng lại
 * lúc đóng là đếm đôi trên hai lần tải trang khác nhau.
 */
export function lateEarlyTotals(entries: OrgEntry[]): Map<string, LateEarlyTotal> {
  const totals = new Map<string, LateEarlyTotal>()
  for (const e of entries) {
    if (e.is_open) continue
    const late = e.late_minutes ?? 0
    const early = e.early_leave_minutes ?? 0
    if (late === 0 && early === 0) continue
    const key = e.member_id ?? UNKNOWN_MEMBER_ROW_ID
    const t = totals.get(key) ?? { late: 0, early: 0 }
    t.late += late
    t.early += early
    totals.set(key, t)
  }
  return totals
}
