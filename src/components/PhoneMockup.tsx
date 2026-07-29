import { useTranslations } from 'next-intl'
import { cssColor, ENTITY_COLOR_PALETTE } from '@/lib/entity-colors'
import { MaterialSymbol } from './MaterialSymbol'
import s from './PhoneMockup.module.css'

/**
 * Máy điện thoại minh hoạ ở khối "Cài đặt ứng dụng" của trang chủ.
 *
 * Server Component (không async) → dùng được `useTranslations` đồng bộ, và
 * không đẩy gì sang client.
 *
 * Dựng bằng CHÍNH token của hệ thống, **không phải ảnh chụp**: readme design
 * system cấm imagery, và mock dựng bằng token thì không bao giờ lệch với sản
 * phẩm khi token đổi. Màu ngày đã chấm lấy từ `ENTITY_COLOR_PALETTE` — đúng
 * bảng màu mà loại công thật dùng.
 *
 * Bản design: `so_cham_cong_design_system/ui_kits/web/landing.html` (`.phone`).
 */

/** Tháng minh hoạ — cố định, không phải `new Date()`: trang này render tĩnh
 *  (`dynamic = 'error'`), nên lịch phải là hằng số để bản build không phụ thuộc
 *  ngày build. */
const YEAR = 2026
const MONTH = 7 // tháng 7
const TODAY = 15

/** Ngày đã chấm → chỉ số màu trong `ENTITY_COLOR_PALETTE`. */
const LOGGED: Record<number, number> = {
  1: 0,
  2: 0,
  3: 1,
  4: 0,
  6: 0,
  7: 0,
  8: 2,
  9: 0,
  10: 1,
  11: 3,
  13: 0,
  14: 0,
}

/**
 * Lưới lịch bắt đầu từ Thứ Hai. Tính bằng code chứ không viết tay 35 ô: viết tay
 * là cách chắc chắn nhất để mock lệch ngày thật (đã kiểm 01/07/2026 là Thứ Tư →
 * 2 ô đệm đầu, 31 ngày, 2 ô đệm cuối = 35 ô, đúng 5 hàng).
 */
function build_grid(): { day: number; in_month: boolean }[] {
  const first = new Date(Date.UTC(YEAR, MONTH - 1, 1))
  const days_in_month = new Date(Date.UTC(YEAR, MONTH, 0)).getUTCDate()
  const lead = (first.getUTCDay() + 6) % 7 // 0 = Thứ Hai
  const prev_month_days = new Date(Date.UTC(YEAR, MONTH - 1, 0)).getUTCDate()

  const cells: { day: number; in_month: boolean }[] = []
  for (let i = lead; i > 0; i--) cells.push({ day: prev_month_days - i + 1, in_month: false })
  for (let d = 1; d <= days_in_month; d++) cells.push({ day: d, in_month: true })
  while (cells.length % 7 !== 0)
    cells.push({ day: cells.length - lead - days_in_month + 1, in_month: false })
  return cells
}

export function PhoneMockup() {
  const t = useTranslations('home.phone')
  const cells = build_grid()
  const weekdays = t('weekdays').split(',')

  // `icon`: tên ligature Material Symbols, đúng bộ icon loại công của app
  // (`src/lib/work-type-icons.ts`). Công thường dùng `check` chứ không
  // `check_circle` như bảng chọn của app: ở đây icon đã nằm TRONG một chấm
  // tròn, `check_circle` sẽ thành vòng tròn lồng vòng tròn.
  const rows = [
    { key: 'regular', label: t('regular'), color: 0, icon: 'check', value: '8,0' },
    { key: 'overtime', label: t('overtime'), color: 1, icon: 'bolt', value: '2,5' },
    { key: 'leave', label: t('leave'), color: 3, icon: 'beach_access', value: '1,0' },
  ]

  return (
    // aria-hidden: số trong đây là số minh hoạ. Đọc lên chỉ làm người dùng trình
    // đọc màn hình tưởng đó là dữ liệu của họ; nội dung thật đã ở tiêu đề khối.
    <div className={s.phone} aria-hidden>
      <div className={s.screen}>
        <div className={s.statusBar}>
          <span>16:07</span>
          <span>Sổ Chấm Công</span>
        </div>

        <div className={s.month}>{t('month')}</div>

        <div className={s.cal}>
          {weekdays.map((w, i) => (
            <span key={`h${i}`} className={s.calHead}>
              {w}
            </span>
          ))}
          {cells.map((cell, i) => {
            const logged = cell.in_month ? LOGGED[cell.day] : undefined
            const is_today = cell.in_month && cell.day === TODAY
            return (
              <span
                key={i}
                className={`${s.day} ${logged !== undefined ? s.dayOn : ''} ${is_today ? s.dayToday : ''}`}
                style={
                  logged !== undefined
                    ? { background: cssColor(ENTITY_COLOR_PALETTE[logged]) }
                    : undefined
                }
              >
                {cell.day}
              </span>
            )
          })}
        </div>

        <div className={s.tiles}>
          <div className={s.tile}>
            <span className={s.tileLabel}>{t('totalUnits')}</span>
            <b className={s.tileValue}>11,5</b>
          </div>
          <div className={s.tile}>
            <span className={s.tileLabel}>{t('totalHours')}</span>
            <b className={s.tileValue}>92</b>
          </div>
        </div>

        <div className={s.rows}>
          {rows.map((row) => (
            <div key={row.key} className={s.row}>
              <span
                className={s.dot}
                style={{ background: cssColor(ENTITY_COLOR_PALETTE[row.color]) }}
              >
                <MaterialSymbol name={row.icon} size={12} fill color="#ffffff" />
              </span>
              <span className={s.rowName}>{row.label}</span>
              <span className={s.rowNum}>{row.value}</span>
            </div>
          ))}
        </div>

        <div className={s.cta}>{t('cta')}</div>
      </div>
    </div>
  )
}
