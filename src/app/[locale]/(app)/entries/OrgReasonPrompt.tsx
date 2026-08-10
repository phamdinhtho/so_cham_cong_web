'use client'

import { useTranslations } from 'next-intl'
import s from './OrgDayEntries.module.css'

/**
 * Ô **lý do** khi sửa/xoá một bản ghi công đã tồn tại — REQ-9.
 *
 * ## Vì sao là component riêng
 *
 * Nó xuất hiện ở **hai** luồng khác nhau (sửa và xoá) với **cùng** luật bắt buộc.
 * Viết hai lần là hai chỗ phải nhớ sửa khi luật đổi — và luật này đã là thứ dễ hiểu
 * sai nhất của cả spec (xem bất đối xứng dưới đây).
 *
 * ## Bất đối xứng Chủ / Quản lý — CỐ Ý, đừng "sửa cho đối xứng"
 *
 * | Vai | Lý do |
 * |---|---|
 * | **Chủ** (`OWNER`) | **bắt buộc** |
 * | **Quản lý** (`MANAGER`) | tuỳ chọn |
 *
 * Nghe ngược trực giác (người quyền cao hơn bị soi kỹ hơn), nhưng đó là quyết định
 * của `entry_audit_log` REQ-2.1, chốt trước spec này, và chủ dự án đã xác nhận lại
 * 2026-07-31. Server enforce bằng `assert_reason_when_owner_edits`.
 *
 * 🔴 **Chặn ở client là bắt buộc, không phải trang trí** (REQ-9.3): để người dùng bấm
 * Lưu rồi mới nhận 400 từ server là biến một luật có lý do thành một lỗi bí ẩn. Nên ô
 * này vừa **nói vì sao** bắt buộc, vừa để nơi gọi khoá nút Lưu.
 */
export function OrgReasonPrompt({
  value,
  onChange,
  required,
  id,
}: {
  value: string
  onChange: (next: string) => void
  /** `true` khi người thao tác là Chủ. Nơi gọi tính bằng `role === 'OWNER'`. */
  required: boolean
  id: string
}) {
  const t = useTranslations('org')

  /*
   * `trim()` trước khi kiểm rỗng: server dùng
   * `input.reason.trim().length > 0`, nên một ô toàn khoảng trắng sẽ **qua** được
   * kiểm ở client mà **bị chặn** ở server — đúng kiểu lệch làm người dùng thấy
   * "tôi đã nhập mà nó vẫn báo lỗi".
   */
  const missing = required && value.trim().length === 0

  return (
    <div className={s.reasonBlock}>
      <label className={s.reasonLabel} htmlFor={id}>
        {required ? t('attendanceReason') : t('attendanceReasonOptional')}
      </label>
      <input
        id={id}
        className={s.reasonInput}
        type="text"
        maxLength={500}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={missing}
        aria-describedby={`${id}-why`}
      />
      {/*
        Câu giải thích hiện **luôn** khi bắt buộc, không chỉ sau khi lỗi: nó trả lời
        "vì sao tôi phải viết cái này" TRƯỚC khi người dùng cảm thấy bị chặn oan.
        Đó là điểm khác giữa REQ-9.3 và một thông báo lỗi thông thường.
      */}
      <p className={s.reasonWhy} id={`${id}-why`}>
        {required ? t('attendanceReasonWhy') : t('attendanceReasonWhyOptional')}
      </p>
      {missing ? <p className={s.reasonError}>{t('attendanceReasonRequired')}</p> : null}
    </div>
  )
}

/**
 * Cùng luật, tách ra để nơi gọi khoá nút Lưu mà không nhân bản `trim()`.
 *
 * Xuất khẩu **hàm** chứ không phải hằng: nơi gọi cần tính lại mỗi lần người dùng gõ.
 */
export function reasonMissing(value: string, required: boolean): boolean {
  return required && value.trim().length === 0
}
