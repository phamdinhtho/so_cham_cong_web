/**
 * Bảng màu cho người dùng chọn khi tạo "thực thể có màu" — loại công (và nơi
 * làm việc, nếu web làm tới feature đó sau này).
 *
 * ⚠️ NGUỒN SỰ THẬT là `so_cham_cong_app/lib/core/theme/entity_colors.dart`
 * (`kEntityColorPalette`) — copy nguyên giá trị, đúng thứ tự. App cố tình dùng
 * MỘT palette chung cho cả 2 loại thực thể (không nhân đôi bảng màu, không
 * bắt người dùng học 2 khái niệm màu).
 *
 * Chỉ cho chọn trong bảng này, **không** dùng `<input type="color">`: màu hex
 * tự do sẽ không nằm trong bộ chọn của app, nên khi mở cùng loại công đó ra
 * sửa trên mobile sẽ không ô màu nào được highlight.
 */

/**
 * ARGB int — đúng dạng backend lưu ở `work_types.color_value`.
 * Byte đầu (`ff`) là alpha, luôn đục hoàn toàn.
 */
export const ENTITY_COLOR_PALETTE: readonly number[] = [
  0xff17a566, // xanh lá chuẩn
  0xfff08c1a, // cam tăng ca
  0xff3b82d9, // xanh dương nửa công
  0xff8b7cd8, // tím nghỉ phép
  0xffde4b52, // đỏ cảnh báo lỗi
  0xffe8a31c, // vàng cảnh báo
  0xff0e8a54, // xanh lá đậm
  0xff5b6663, // trung tính
] as const

/** Màu mặc định khi tạo mới — cùng lựa chọn với app (phần tử đầu bảng). */
export const DEFAULT_ENTITY_COLOR = ENTITY_COLOR_PALETTE[0]

/**
 * ARGB int (backend) → chuỗi CSS `#rrggbb`.
 *
 * Bỏ byte alpha vì toàn bộ palette đều đục; nếu sau này có màu trong suốt thì
 * phải đổi sang `rgba()` chứ không cắt alpha như đây.
 */
export function cssColor(argb: number): string {
  return `#${(argb & 0xffffff).toString(16).padStart(6, '0')}`
}
