import s from './Spinner.module.css'

/**
 * Vòng quay "đang chạy" đặt bên trong nút.
 *
 * Không tự mang nhãn: nút chứa nó phải mang `aria-busy`, nên vòng quay chỉ là
 * tín hiệu cho mắt — `aria-hidden` để trình đọc màn hình không đọc trùng.
 *
 * Cỡ theo `1em` và màu theo `currentColor` để dùng được cả trên nút chính (nền
 * đậm) và nút phụ (nền nhạt) mà không cần biến thể riêng.
 */
export function Spinner({ className }: { className?: string }) {
  return <span aria-hidden className={className ? `${s.spinner} ${className}` : s.spinner} />
}

/**
 * Vòng quay đã canh sẵn để nhồi vào trước nhãn của một nút.
 *
 * Có riêng component này để **không phải thêm class vào ~30 file CSS module**:
 * cỡ và khoảng cách nằm gọn ở đây.
 *
 * Dùng: `{pending ? <ButtonSpinner /> : null}` ngay trước nhãn, kèm
 * `aria-busy={pending}` trên nút.
 */
export function ButtonSpinner() {
  return <Spinner className={s.inButton} />
}
