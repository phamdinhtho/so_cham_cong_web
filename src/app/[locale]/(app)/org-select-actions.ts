'use server'

import { revalidatePath } from 'next/cache'
import { cookies } from 'next/headers'
import { ORG_COOKIE, parseOrgId } from '@/lib/org-select'

/**
 * Đổi công ty đang làm việc — `rbac_tenant` REQ-4.2.
 *
 * Là Server Action chứ không phải `document.cookie` ở client vì cookie này
 * phải đọc được **phía server** ngay ở lượt render kế tiếp (xem
 * `src/lib/org-select.ts`). Ghi từ client rồi mong server thấy ngay là một
 * cuộc đua — và ở đây thua cuộc đua nghĩa là hiện số liệu công ty cũ.
 *
 * Khác `setAppMode`: **không** ghi `/user-settings`. Đây là ngữ cảnh phiên
 * trên máy này, không phải sở thích đồng bộ theo tài khoản.
 */
export async function selectOrganization(orgId: string): Promise<void> {
  const next = parseOrgId(orgId)
  // Giá trị lạ → không làm gì. Xoá cookie ở đây thì một lời gọi hỏng sẽ âm
  // thầm đẩy người dùng về công ty khác; giữ nguyên lựa chọn cũ an toàn hơn.
  if (next === null) return

  ;(await cookies()).set(ORG_COOKIE, next, {
    // `httpOnly: false` như `scc_mode`: không phải bí mật (backend vẫn chốt
    // membership ở mọi request). ⛔ Đừng đặt thêm gì có tính bảo mật vào đây.
    httpOnly: false,
    sameSite: 'lax',
    // Bật `secure` ở dev (HTTP thuần) sẽ khiến trình duyệt bỏ cookie im lặng.
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
  })

  /*
   * Đổi công ty là đổi **toàn bộ** dữ liệu tổ chức, không riêng một trang —
   * nên revalidate cả `layout` của nhóm `(app)`, không phải từng `page`.
   * Khuôn route phải là `/[locale]/...`: mọi trang nằm dưới `[locale]` nên
   * `revalidatePath('/org')` khớp KHÔNG route nào và thất bại **im lặng**.
   */
  revalidatePath('/[locale]', 'layout')
}
