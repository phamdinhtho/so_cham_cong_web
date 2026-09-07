import type { ReactNode } from 'react'
import s from './Skeleton.module.css'

/**
 * Bộ khối xám thay chỗ nội dung chưa về.
 *
 * Là Server Component có chủ đích: `loading.tsx` render nó, mà khung chờ thì
 * không được kéo thêm JS về client mới hiện được.
 *
 * ⚠️ Mọi khối ở đây là trang trí. Phần trình đọc màn hình nghe được nằm ở
 * `SkeletonPage` — nó mang `role="status"` và một nhãn duy nhất, thay vì để
 * hàng chục khối rỗng đọc thành tiếng.
 */
export function Skeleton({
  w,
  h = 14,
  radius,
  className,
}: {
  w?: number | string
  h?: number | string
  radius?: number | string
  className?: string
}) {
  return (
    <span
      aria-hidden
      className={className ? `${s.block} ${className}` : s.block}
      style={{ width: w ?? '100%', height: h, borderRadius: radius }}
    />
  )
}

/** Mấy dòng chữ giả. Dòng cuối ngắn hơn cho giống đoạn văn thật. */
export function SkeletonLines({ lines = 3 }: { lines?: number }) {
  return (
    <span className={s.lines}>
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} w={i === lines - 1 ? '55%' : '100%'} h={13} />
      ))}
    </span>
  )
}

/** Thẻ có tiêu đề + vài dòng, khuôn hay gặp nhất ở các trang trong app. */
export function SkeletonCard({ lines = 3 }: { lines?: number }) {
  return (
    <span className={s.card}>
      <Skeleton w="38%" h={18} />
      <SkeletonLines lines={lines} />
    </span>
  )
}

/** Dãy hàng có ô vuông đầu dòng — dùng cho danh sách và bảng. */
export function SkeletonRows({ rows = 5 }: { rows?: number }) {
  return (
    <span className={s.rows}>
      {Array.from({ length: rows }, (_, i) => (
        <span key={i} className={s.row}>
          <Skeleton w={34} h={34} radius={10} />
          <span className={s.rowMain}>
            <Skeleton w={`${72 - (i % 3) * 12}%`} h={13} />
          </span>
          <Skeleton w={64} h={13} />
        </span>
      ))}
    </span>
  )
}

/** Hàng ô số liệu (Thống kê, Tổng quan). */
export function SkeletonTiles({ tiles = 4 }: { tiles?: number }) {
  return (
    <span className={s.tiles}>
      {Array.from({ length: tiles }, (_, i) => (
        <Skeleton key={i} h={78} radius={14} />
      ))}
    </span>
  )
}

/**
 * Khung ngoài của mọi khung chờ.
 *
 * `role="status"` + `aria-label` là chỗ duy nhất nói ra "đang tải" — bên trong
 * để `aria-hidden` hết. `aria-busy` cho công cụ kiểm tra thấy trạng thái.
 */
export function SkeletonPage({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={s.page} role="status" aria-busy="true" aria-label={label}>
      {children}
    </div>
  )
}
