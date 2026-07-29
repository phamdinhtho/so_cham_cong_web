/**
 * Icon của "loại công": đổi `icon_code_point` (số, backend lưu) → tên icon
 * (chuỗi, để render bằng font Material Symbols Rounded trên web).
 *
 * ⚠️ NGUỒN SỰ THẬT là `so_cham_cong_app/lib/core/widgets/work_type_icon.dart`
 * (+ `so_cham_cong_app/specs/work_type_icon/design.md`). Mọi số ở file này
 * COPY từ đó, đã đối chiếu lại với Flutter SDK
 * (`/c/flutter/packages/flutter/lib/src/material/icons.dart`) ngày
 * 2026-07-29 — **đừng tự tính lại từ bảng codepoint của Material Symbols**:
 * codepoint của font web (Material Symbols) KHÁC font Flutter (MaterialIcons)
 * cho cùng tên icon. Web render theo TÊN (ligature), số chỉ dùng để đọc/ghi
 * DB cho khớp app.
 *
 * Sửa bảng nào ở đây thì phải sửa cả bên app, nếu không 2 client hiện icon
 * khác nhau cho cùng 1 loại công.
 */

export interface WorkTypeIconOption {
  /** Tên ligature Material Symbols Rounded — thứ web render ra. */
  name: string
  /** Codepoint Flutter `Icons.*` — thứ ghi vào `work_types.icon_code_point`. */
  codePoint: number
}

/**
 * 9 icon hợp lệ để CHỌN MỚI. Khớp 1-1 `kWorkTypeIconPalette` bên app và
 * `WORK_TYPE_ICONS` trong
 * `so_cham_cong_design_system/components/core/WorkTypeBadge.jsx`.
 */
export const WORK_TYPE_ICONS: readonly WorkTypeIconOption[] = [
  { name: 'check_circle', codePoint: 0xe159 }, // công thường
  { name: 'bolt', codePoint: 0xe0ee }, // tăng ca
  { name: 'contrast', codePoint: 0xf04d8 }, // nửa công
  { name: 'beach_access', codePoint: 0xe0d6 }, // nghỉ phép
  { name: 'schedule', codePoint: 0xe03a }, // chấm theo giờ (app: Icons.access_time)
  { name: 'work', codePoint: 0xe6f2 }, // công việc chung
  { name: 'nights_stay', codePoint: 0xe430 }, // ca đêm
  { name: 'home', codePoint: 0xe318 }, // làm tại nhà
  { name: 'edit_note', codePoint: 0xf04f6 }, // ghi chú / công khác
] as const

/** Dùng khi codepoint không nằm trong bảng nào (dữ liệu lạ, client version khác). */
export const WORK_TYPE_ICON_FALLBACK = 'work_outline'

/**
 * Codepoint SAI đã bị ghi vào DB trước 2026-07-27 → icon ĐÚNG theo ý định
 * ban đầu.
 *
 * ⚠️ Bug này CHƯA được sửa ở backend: `WorkTypeService.seed_defaults` vẫn
 * seed 5 giá trị sai (`0xe5ca`, `0xea0b`, `0xef19`, `0xeb3e`, `0xe80c`) cho
 * MỌI tài khoản mới tới hôm nay. Cố ý không migrate dữ liệu (đã có dữ liệu
 * thật trên server + máy tester), nên bảng này phải giữ lại **mãi mãi** — bỏ
 * nó đi là tài khoản mới thấy "Công thường" mang icon tin nhắn lỗi, "Nghỉ
 * phép" mang icon cấm ngay lần đầu vào web.
 *
 * Comment trong ngoặc là icon mà codepoint đó THỰC SỰ trỏ tới trong font
 * MaterialIcons — cho thấy vì sao không thể render thẳng theo số.
 */
export const LEGACY_ICON_CODE_POINTS: Readonly<Record<number, string>> = {
  0xe5ca: 'check_circle', // thật ra là sms_failed
  0xea0b: 'bolt', // thật ra là highlight_alt
  0xef19: 'contrast', // thật ra là call_missed
  0xeb3e: 'beach_access', // thật ra là not_interested
  0xe80c: 'schedule', // thật ra là brightness_medium
  0xe838: 'work', // thật ra là cancel
  0xe161: 'edit_note', // thật ra là child_friendly
  0xe88a: 'home', // thật ra là contact_support
}

const NAME_BY_CODE_POINT: Readonly<Record<number, string>> = Object.fromEntries(
  WORK_TYPE_ICONS.map((icon) => [icon.codePoint, icon.name]),
)

/**
 * Tên icon để render, từ codepoint đã lưu.
 *
 * Thứ tự tra PHẢI là legacy → hiện hành → fallback, giống `workTypeIcon()`
 * bên app: 2 bảng không giao nhau nên thứ tự không đổi kết quả hôm nay, nhưng
 * giữ đúng thứ tự để 2 client không lệch nếu sau này có codepoint xuất hiện ở
 * cả hai.
 */
export function iconNameForCodePoint(codePoint: number): string {
  return (
    LEGACY_ICON_CODE_POINTS[codePoint] ?? NAME_BY_CODE_POINT[codePoint] ?? WORK_TYPE_ICON_FALLBACK
  )
}
