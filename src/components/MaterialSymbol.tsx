import s from './MaterialSymbol.module.css'

/**
 * Icon từ font Material Symbols Rounded (font load ở `[locale]/layout.tsx`).
 *
 * Cố ý KHÔNG đặt tên `Icon`: repo đã có `src/components/icons.tsx` (icon SVG
 * stroke, dùng class `.icon` global ở `globals.css`) — 2 thứ khác nhau hoàn
 * toàn. Component này render icon bằng **ligature từ tên** (chữ
 * `check_circle` biến thành glyph), chỉ dùng cho icon loại công vì đó là bộ
 * icon phải khớp với app di động (xem `src/lib/work-type-icons.ts`). Icon UI
 * thông thường vẫn dùng `icons.tsx`.
 */

interface MaterialSymbolProps {
  /** Tên ligature, vd. `check_circle` — lấy từ `iconNameForCodePoint()`. */
  name: string
  /** Cỡ icon (px). Cũng dùng cho axis `opsz` của font, kẹp trong 20..48. */
  size?: number
  fill?: boolean
  weight?: number
  color?: string
  className?: string
}

export function MaterialSymbol({
  name,
  size = 24,
  fill = false,
  weight = 500,
  color,
  className,
}: MaterialSymbolProps) {
  return (
    <span
      aria-hidden
      className={`${s.symbol}${className ? ` ${className}` : ''}`}
      style={{
        fontSize: size,
        color,
        fontVariationSettings: `'FILL' ${fill ? 1 : 0}, 'wght' ${weight}, 'GRAD' 0, 'opsz' ${Math.min(48, Math.max(20, size))}`,
      }}
    >
      {name}
    </span>
  )
}
