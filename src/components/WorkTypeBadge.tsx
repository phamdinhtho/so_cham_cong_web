import { cssColor } from '@/lib/entity-colors'
import { iconNameForCodePoint } from '@/lib/work-type-icons'
import { MaterialSymbol } from './MaterialSymbol'
import s from './WorkTypeBadge.module.css'

/**
 * Huy hiệu tròn mang màu của loại công, icon trắng ở giữa — dùng ở nơi cần
 * phân biệt loại công bằng **cả màu và icon** (danh sách loại công, dòng chấm
 * công, breakdown thống kê).
 *
 * Nhận thẳng `color_value`/`icon_code_point` như backend trả về, tự lo phần
 * đổi số → CSS color và số → tên icon (kể cả bảng codepoint sai lịch sử, xem
 * `src/lib/work-type-icons.ts`) — nơi gọi không cần biết 2 chuyện đó.
 */

interface WorkTypeBadgeProps {
  /** `work_types.color_value` — ARGB int. */
  /**
   * ARGB. `number | string` vì backend trả BIGINT thành **string** (xem
   * `entity-colors.ts`). Ở đây chỉ **render** qua `cssColor` — hàm đó tự `Number()` —
   * nên nới rộng kiểu là nói đúng sự thật, không cần ép ở nơi gọi.
   */
  colorValue: number | string
  /** `work_types.icon_code_point` — codepoint Flutter. */
  iconCodePoint: number
  /** Đường kính huy hiệu (px). */
  size?: number
  className?: string
}

export function WorkTypeBadge({
  colorValue,
  iconCodePoint,
  size = 24,
  className,
}: WorkTypeBadgeProps) {
  return (
    <span
      aria-hidden
      className={`${s.badge}${className ? ` ${className}` : ''}`}
      style={{ width: size, height: size, background: cssColor(colorValue) }}
    >
      <MaterialSymbol
        name={iconNameForCodePoint(iconCodePoint)}
        size={Math.round(size * 0.62)}
        color="#ffffff"
      />
    </span>
  )
}
