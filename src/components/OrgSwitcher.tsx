'use client'

import { useTranslations } from 'next-intl'
import { useState, useTransition } from 'react'
import { selectOrganization } from '@/app/[locale]/(app)/org-select-actions'
import { ButtonSpinner } from '@/components/Spinner'
import { useRouter } from '@/i18n/navigation'
import type { OrgMembershipSummary } from '@/lib/org'
import s from './OrgSwitcher.module.css'

/**
 * Bộ chọn **công ty đang làm việc** — `rbac_tenant` REQ-4.1.
 *
 * Từ 2026-08-13 một tài khoản thuộc được nhiều công ty. Không có bộ chọn thì
 * người đó bị khoá cứng vào công ty tạo sớm nhất (luật fallback của backend).
 *
 * Sống **bên trong** menu Tài khoản, ngay dưới công tắc Cá nhân/Tổ chức: cả
 * hai đều trả lời câu "đang làm việc với tư cách gì" — tách ra thành nút riêng
 * trên header là chia một quyết định thành hai chỗ. Vì nằm trong menu có sẵn
 * nên component này KHÔNG tự lo trigger / click-outside / Esc.
 *
 * Chỉ render khi **≥2** membership (nơi gọi lo) — người một công ty không thấy
 * gì lạ.
 */
export function OrgSwitcher({
  memberships,
  selectedOrgId,
  onSwitched,
}: {
  /** Từ `GET /organizations/memberships`, đã sắp `created_at ASC`. */
  memberships: OrgMembershipSummary[]
  /** Cookie `scc_org_id`; `null` = chưa chọn bao giờ. */
  selectedOrgId: string | null
  /** Đóng menu Tài khoản sau khi đổi xong. */
  onSwitched: () => void
}) {
  const tAccount = useTranslations('account')
  const tOrg = useTranslations('org')
  const router = useRouter()
  const [switching, startSwitching] = useTransition()
  /** Công ty nào đang được đổi sang — một cờ `switching` cho cả danh sách nút. */
  const [busyKey, setBusyKey] = useState<string | null>(null)

  /*
   * Chưa có cookie thì công ty đang dùng là bản **tạo sớm nhất** — đúng luật
   * fallback của backend, và danh sách này đã sắp theo `created_at ASC`.
   * Bỏ dòng này thì người chưa từng chọn sẽ thấy không mục nào được tick,
   * trong khi họ vẫn đang xem dữ liệu của một công ty cụ thể.
   */
  const activeOrgId = selectedOrgId ?? memberships[0]?.organization.id ?? null

  function switchOrg(orgId: string) {
    if (orgId === activeOrgId) {
      onSwitched()
      return
    }
    setBusyKey(orgId)
    startSwitching(async () => {
      await selectOrganization(orgId)
      // `revalidatePath` của Server Action mới chỉ đánh dấu cache; cây đang
      // hiển thị vẫn là cây cũ tới khi có refresh — thiếu dòng này thì đổi
      // công ty xong màn hình vẫn là số liệu công ty cũ (khuôn `setAppMode`).
      router.refresh()
      onSwitched()
    })
  }

  return (
    <>
      <li className={s.sectionLabel} role="presentation">
        {tAccount('orgSwitchLabel')}
      </li>
      {memberships.map((m) => {
        const on = m.organization.id === activeOrgId
        return (
          <li key={m.organization.id} role="none">
            {/*
              `menuitemradio` + `aria-checked`: chọn MỘT trong nhiều mục loại
              trừ nhau, giống công tắc chế độ ngay trên. Nhiều `<button>` trơn
              sẽ được đọc thành nhiều hành động rời rạc.
            */}
            <button
              type="button"
              role="menuitemradio"
              aria-checked={on}
              className={on ? s.orgItemOn : s.orgItem}
              disabled={switching}
              aria-busy={switching && busyKey === m.organization.id}
              onClick={() => switchOrg(m.organization.id)}
            >
              {/* Vòng quay NẰM TRONG dòng tên: `.orgItem` xếp dọc, để ngoài là nó chiếm
                  riêng một dòng và đẩy mọi mục dưới nó xuống. */}
              <span className={s.orgName}>
                {switching && busyKey === m.organization.id ? <ButtonSpinner /> : null}
                {m.organization.name}
              </span>
              <span className={s.orgHint}>{tOrg(`role.${m.role}`)}</span>
            </button>
          </li>
        )
      })}
    </>
  )
}
