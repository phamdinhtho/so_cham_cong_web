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
 *
 * 🔴 **Nhận `number | string` vì backend thật sự trả cả hai** (sửa 2026-07-31).
 *
 * `work_types.color_value` / `workplaces.color_value` là **`BIGINT`** ở Postgres, và
 * driver `pg` trả BIGINT thành **string** để không mất chính xác ở số > 2^53. Màu ARGB
 * của Flutter luôn có alpha đầy (`0xFF......`) nên luôn > 2^31 — đó là lý do cột phải
 * là BIGINT chứ không INTEGER.
 *
 * Đã xác minh bằng truy vấn thật, không suy từ kiểu:
 * ```
 * DB type: bigint
 * pg tra ve: "4279739750"   typeof = string
 * ```
 *
 * ⚠️ **Vì sao lỗi này ẩn được suốt** — và vì sao vẫn phải sửa: `argb & 0xffffff` hoạt
 * động **đúng** với chuỗi số, vì toán tử `&` của JavaScript tự ép sang số trước khi
 * tính. Nhưng nó chỉ đúng với `&`. Người sau viết `color_value + 1` sẽ nhận
 * `"42797397501"` (nối chuỗi), so sánh `color_value > x` sẽ so theo thứ tự chữ, và
 * `.toString(16)` trên string thì không tồn tại. Khai `number` rồi nhận `string` là để
 * một cái bẫy nằm chờ đúng những chỗ đó.
 *
 * `Number()` ngay dòng đầu: chuẩn hoá **một chỗ**, để mọi nơi gọi khỏi phải nhớ.
 *
 * 📌 Đường **tổ chức** của backend (O2) đã trả `number` đúng kiểu; đường **cá nhân** thì
 * **không đổi** — nó là hợp đồng đang chạy với app v1.x trên máy người dùng thật, đổi
 * kiểu JSON của một field phải đi cùng một bản app.
 */
export function cssColor(argb: number | string): string {
  return `#${(Number(argb) & 0xffffff).toString(16).padStart(6, '0')}`
}
