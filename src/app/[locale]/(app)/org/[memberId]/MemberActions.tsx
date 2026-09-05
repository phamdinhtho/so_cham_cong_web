import { getTranslations } from 'next-intl/server'
import { canManageMembers, isOwner, type OrgMember, type OrgRole } from '@/lib/org'
import { MemberActionControls } from './MemberActionControls'
import s from './profile.module.css'

/**
 * **Khối thao tác** của hồ sơ nhân sự — REQ-7, REQ-7.1.
 *
 * ## Vì sao khối này là HAI file
 *
 * Vỏ (tiêu đề + các câu giải thích) là Server Component nên dùng được namespace
 * **`orgMemberProfile`**; phần tương tác phải là Client Component, mà `orgMemberProfile`
 * **cố ý không** có trong `clientMessages` của `[locale]/layout.tsx` (chốt ở
 * `design.web.md`). Gộp một file là buộc phải nới allowlist đó — tức gửi thêm một
 * namespace sang **mọi** trang để một nút ở một trang dùng được.
 *
 * ## Vì sao không có nút "Gỡ khỏi tổ chức"
 *
 * Chốt OQ-3. `/org` đã có nút đó trên từng hàng; nhân đôi một thao tác **không hoàn tác
 * được** ra hai nơi là nhân đôi cơ hội bấm nhầm. Nói ra bằng một câu (không im lặng) để
 * người quản lý biết phải đi đâu, thay vì tưởng tính năng bị thiếu.
 */
export async function MemberActions({
  locale,
  member,
  role,
}: {
  locale: string
  member: OrgMember
  /** Vai của **người đang xem**. */
  role: OrgRole
}) {
  const t = await getTranslations({ locale, namespace: 'orgMemberProfile' })

  /*
   * Không có thao tác nào khả dụng ⇒ **không render cả khối**.
   *
   * Kế toán rơi vào đây: họ đọc tiền nhưng không quản lý nhân sự. Một khối "Thao tác"
   * rỗng đọc thành *"nút chưa tải xong"*; một câu *"bạn không có quyền"* thì đúng hơn
   * nhưng vẫn là một khối chỉ để nói không — nên với vai **không quản lý gì cả**, khối
   * biến mất hẳn.
   *
   * ⚠️ Khác hẳn khối tiền của Quản lý (REQ-4.1 **bắt buộc** một câu giải thích): ở đó
   * người xem *thấy* các khối khác đầy số và một khoảng trống thì đọc thành lỗi. Ở đây
   * không có gì để so sánh, vì thao tác thì hoặc có nút hoặc không.
   */
  const canDoAnything = canManageMembers(role)
  if (!canDoAnything) return null

  return (
    <section className={s.section}>
      <h2 className={s.sectionTitle}>{t('actionsTitle')}</h2>

      {/*
        T32 (2026-09-05): `key` theo trạng thái + hai mốc để component REMOUNT khi server
        trả dữ liệu mới. Không có nó, ô "Nghỉ việc" (state khởi tạo từ prop) vẫn giữ
        2026-09-05 sau khi đổi về "Đang làm" — bấm "Lưu" là đặt lại mốc cho người đang làm.
      */}
      <MemberActionControls
        key={`${member.status}|${member.joined_at ?? ''}|${member.left_at ?? ''}|${(member.weekly_rest_days ?? []).join(',')}`}
        member={member}
        role={role}
      />

      {/* Quản lý không đổi được vai trò và mốc ngày (chỉ Chủ) — nói ra để họ không đi
          tìm một cái nút không tồn tại. */}
      {isOwner(role) ? null : <p className={s.note}>{t('actionsReadOnly')}</p>}

      <p className={s.note}>{t('actionsRemoveHint')}</p>
    </section>
  )
}
