import { getTranslations } from 'next-intl/server'
import type { MemberStatus, OrgMember, OrgRole, SalaryModel } from '@/lib/org'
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
  /**
   * Backend **đang chạy** đã có nhóm endpoint `v2` chưa — `orgV2Enabled()`.
   *
   * 🔴 Cờ này quyết định **có render mục mốc ngày hay không**. Xem khối 🔴 ở dưới:
   * đọc cờ, **không** đọc giá trị.
   */
  v2,
}: {
  locale: string
  member: OrgMember
  v2: boolean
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

  const statusLabel = (status: MemberStatus): string =>
    status === 'ACTIVE' ? tOrg('status.ACTIVE') : tOrg('status.INACTIVE')

  /*
   * `salary_model` **vắng** khi backend đang chạy chưa deploy O17 ⇒ coi như khoán, đúng
   * bằng hành vi trước O17. Đây là suy giảm đúng, không phải đoán: trước O17 mọi người
   * đều hưởng khoán.
   */
  const salaryLabel = (model: SalaryModel | undefined): string =>
    model === 'MONTHLY' ? tOrg('salaryModelMonthly') : tOrg('salaryModelPieceRate')

  /**
   * Một mốc ngày — chỉ gọi khi `v2` đã bật (xem khối 🔴 dưới).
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
          🔴 REQ-2.1 — MỐC NGÀY CÓ **BA** TRẠNG THÁI, KHÔNG PHẢI HAI
          ══════════════════════════════════════════════════════════════════════════

          | Giá trị | Nghĩa | Hiện gì |
          |---|---|---|
          | `undefined` | backend **chưa biết** khái niệm mốc (chưa deploy `v2`) | **không render cả mục** |
          | `null` | biết nhưng **chưa đặt** | render, kèm dấu gạch |
          | chuỗi ngày | đã đặt | render ngày |

          Phân biệt trạng thái đầu bằng **cờ `v2`**, ⛔ **không** bằng
          `member.joined_at === undefined` — đúng như `OrgMember` đã ghi: *"UI đọc cờ,
          không đọc giá trị"*.

          Vì sao không gộp `undefined` với `null`: gộp lại là **nói sai**. Nó bảo *"tổ
          chức không quản lý mốc ngày"* trong khi sự thật là *"phần mềm chưa hỗ trợ"* —
          và người đọc sẽ đi hỏi kế toán vì sao chưa điền, thay vì chờ bản cập nhật.
        */}
        {v2 ? (
          <>
            <div className={s.def}>
              <dt className={s.defTerm}>{tOrg('fieldJoinedAt')}</dt>
              {dateValue(member.joined_at)}
            </div>
            <div className={s.def}>
              <dt className={s.defTerm}>{tOrg('fieldLeftAt')}</dt>
              {dateValue(member.left_at)}
            </div>
          </>
        ) : null}
      </dl>
    </section>
  )
}
