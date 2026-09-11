import { getTranslations } from 'next-intl/server'
import type { MemberStatus, OrgMember, OrgRole, SalaryModel } from '@/lib/org'
import { MemberIdentityEdit } from './MemberIdentityEdit'
import { formatIsoDate } from '@/lib/org-timesheet'
import s from './profile.module.css'

/**
 * **Khối định danh** của hồ sơ nhân sự — REQ-2, REQ-2.1.
 *
 * Colocate trong folder route (`CLAUDE.md` rule 4): dùng ở **đúng 1 route**.
 *
 * ## Nhãn vai trò / trạng thái / mô hình lương lấy từ namespace `org`, không khai lại
 *
 * Chúng đã tồn tại ở đó và đang được `/org`, `/activity`, `/reconcile` dùng. Khai một
 * bản thứ hai trong `orgMemberProfile` là hai bản của **cùng một nhãn** — chúng sẽ lệch
 * nhau ở lần sửa copy đầu tiên, và bản lệch là bản không ai biết là có.
 *
 * ## 🔴 Khoá viết LITERAL, không `tOrg(`role.${x}`)`
 *
 * `scripts/check-messages.mjs` dò khoá bằng regex trên mã nguồn, nên một template
 * literal là **vô hình** với nó — mất lớp kiểm duy nhất bắt được thiếu khoá, mà
 * next-intl thì lỗi **lúc chạy** chứ không lúc build. `switch` không `default` còn được
 * thêm một lợi ích: thêm giá trị vào `OrgRole` mà quên nhãn là **đỏ ngay ở đây**.
 */
export async function MemberIdentityCard({
  locale,
  member,
  role,
}: {
  locale: string
  member: OrgMember
  /** Vai của **người đang xem** — quyết định có hiện khối sửa hay không (REQ-6). */
  role: OrgRole
}) {
  const t = await getTranslations({ locale, namespace: 'orgMemberProfile' })
  const tOrg = await getTranslations({ locale, namespace: 'org' })

  const roleLabel = (role: OrgRole): string => {
    switch (role) {
      case 'OWNER':
        return tOrg('role.OWNER')
      case 'MANAGER':
        return tOrg('role.MANAGER')
      case 'ACCOUNTANT':
        return tOrg('role.ACCOUNTANT')
      case 'MEMBER':
        return tOrg('role.MEMBER')
    }
  }

  // T32 (2026-09-05): ba trạng thái — không còn gộp `RESIGNED` vào "Đã ngưng".
  const statusLabel = (status: MemberStatus): string => {
    switch (status) {
      case 'ACTIVE':
        return tOrg('status.ACTIVE')
      case 'RESIGNED':
        return tOrg('status.RESIGNED')
      default:
        return tOrg('status.INACTIVE')
    }
  }

  /*
   * `salary_model` **vắng** khi backend đang chạy chưa deploy O17 ⇒ coi như khoán, đúng
   * bằng hành vi trước O17. Đây là suy giảm đúng, không phải đoán: trước O17 mọi người
   * đều hưởng khoán.
   */
  const salaryLabel = (model: SalaryModel | undefined): string =>
    model === 'MONTHLY' ? tOrg('salaryModelMonthly') : tOrg('salaryModelPieceRate')

  /**
   * Một mốc ngày.
   *
   * `null` ⇒ **dấu gạch**, không phải ô trống: ô trống đọc như *"quên điền"*, dấu gạch
   * đọc như *"không có giá trị"*. Cùng luật với phiếu công và nhật ký.
   */
  const dateValue = (iso: string | null | undefined) =>
    iso ? (
      <dd className={s.defValue}>{formatIsoDate(iso, locale)}</dd>
    ) : (
      <dd className={`${s.defValue} ${s.defUnset}`}>{tOrg('datesUnset')}</dd>
    )

  return (
    <section className={s.section}>
      <h2 className={s.sectionTitle}>{t('identityTitle')}</h2>

      <dl className={s.defs}>
        <div className={s.def}>
          <dt className={s.defTerm}>{tOrg('fieldName')}</dt>
          <dd className={s.defValue}>{member.display_name}</dd>
        </div>

        {/*
          REQ-6b — HAI tên, hai ô, không tranh chấp: tên phụ do Chủ đặt (ở trên) và
          tên trong hồ sơ tài khoản do chính người đó sở hữu (ở đây).

          🔴 Chỉ hiện khi họ CÓ tài khoản. `account_name` chỉ có ở
          `GET /organizations/members/:id` — đường danh sách cố ý không join, nên ở
          `/org` field này luôn `undefined`.

          Vì sao hiện cả hai chứ không chỉ tên phụ: lúc đối soát hay tranh chấp,
          người đọc phải biết "Anh Tư thợ hồ" là tài khoản nào.
        */}
        {member.account_name ? (
          <div className={s.def}>
            <dt className={s.defTerm}>{t('fieldAccountName')}</dt>
            <dd className={s.defValue}>
              {member.account_name}
              {member.alias_set_by_owner ? null : (
                <span className={s.defUnset}> · {t('aliasNotSet')}</span>
              )}
            </dd>
          </div>
        ) : null}

        <div className={s.def}>
          <dt className={s.defTerm}>{tOrg('fieldPhone')}</dt>
          {member.phone_number ? (
            <dd className={s.defValue}>{member.phone_number}</dd>
          ) : (
            <dd className={`${s.defValue} ${s.defUnset}`}>{tOrg('datesUnset')}</dd>
          )}
        </div>

        <div className={s.def}>
          <dt className={s.defTerm}>{tOrg('fieldNote')}</dt>
          {member.note ? (
            <dd className={s.defValue}>{member.note}</dd>
          ) : (
            <dd className={`${s.defValue} ${s.defUnset}`}>{t('noteEmpty')}</dd>
          )}
        </div>

        <div className={s.def}>
          <dt className={s.defTerm}>{tOrg('colRole')}</dt>
          <dd className={s.defValue}>{roleLabel(member.role)}</dd>
        </div>

        <div className={s.def}>
          <dt className={s.defTerm}>{tOrg('colStatus')}</dt>
          <dd className={s.defValue}>{statusLabel(member.status)}</dd>
        </div>

        <div className={s.def}>
          <dt className={s.defTerm}>{t('fieldAccount')}</dt>
          {/*
            "Chưa có tài khoản" là thông tin quan trọng nhất về một người sau cái tên:
            họ **không tự chấm công được**, nên mọi ngày công của họ phụ thuộc việc ai đó
            nhớ chấm hộ. Nói cả hệ quả đó ra, không chỉ "không".
          */}
          {member.has_account ? (
            <dd className={s.defValue}>{tOrg('hasAccount')}</dd>
          ) : (
            <dd className={`${s.defValue} ${s.tagManaged}`}>{t('accountNone')}</dd>
          )}
        </div>

        <div className={s.def}>
          <dt className={s.defTerm}>{tOrg('salaryModelColumn')}</dt>
          <dd className={s.defValue}>{salaryLabel(member.salary_model)}</dd>
        </div>

        {/*
          ══════════════════════════════════════════════════════════════════════════
          ⚠️ REQ-2.1 — MỐC NGÀY: BA TRẠNG THÁI ĐÃ THÀNH HAI (2026-08-03)
          ══════════════════════════════════════════════════════════════════════════

          Bản đầu phân biệt **ba** trạng thái, và trạng thái thứ ba là lý do REQ-2.1 tồn
          tại:

          | Giá trị | Nghĩa | Bản đầu hiện gì |
          |---|---|---|
          | `undefined` | backend **chưa biết** khái niệm mốc (chưa deploy `v2`) | **không render cả mục** |
          | `null` | biết nhưng **chưa đặt** | render, kèm dấu gạch |
          | chuỗi ngày | đã đặt | render ngày |

          Cửa chặn cho trạng thái đầu là **cờ `orgV2Enabled()`** — cờ đó **đã bị xoá**
          (quyết định chủ dự án: backend luôn có `v2`). Nên mục này giờ **luôn render**, và
          `undefined` rơi vào cùng nhánh với `null` (dấu gạch).

          🔴 **Đây là chỗ REQ-2.1 mất hiệu lực, không phải chỗ nó được cài đúng.** Nếu
          backend đang chạy chưa có mốc ngày, ô này nói *"chưa đặt"* trong khi sự thật là
          *"phần mềm chưa hỗ trợ"* — đúng câu "nói sai" mà REQ-2.1 viết ra để chống. Đánh
          đổi đã được chấp nhận cùng lúc xoá cờ; nếu về sau cần lại, chỗ phải sửa là đây.
        */}
        <div className={s.def}>
          <dt className={s.defTerm}>{tOrg('fieldJoinedAt')}</dt>
          {dateValue(member.joined_at)}
        </div>
        <div className={s.def}>
          <dt className={s.defTerm}>{tOrg('fieldLeftAt')}</dt>
          {dateValue(member.left_at)}
        </div>
      </dl>

      {/* REQ-6 — khoi sua nam trong chinh khoi dinh danh: sua cai gi thi dung ngay
          duoi cho hien cai do. Component la Client, xem docblock cua no ve
          namespace. */}
      <MemberIdentityEdit member={member} role={role} />
    </section>
  )
}
