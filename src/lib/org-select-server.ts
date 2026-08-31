import { cookies } from 'next/headers'
import { cache } from 'react'
import { apiFetch } from './api'
import type { OrgMembershipSummary } from './org'
import { ORG_COOKIE, parseOrgId } from './org-select'

/**
 * Công ty đang chọn cho một lượt render — `rbac_tenant` REQ-4.2.
 *
 * File riêng tách khỏi `src/lib/org-select.ts` vì file kia **thuần** (Client
 * Component import được); file này dùng `next/headers` nên chỉ chạy phía
 * server — gộp chung sẽ làm mọi lời import từ client vỡ lúc build. Cùng khuôn
 * `mode.ts` / `mode-server.ts`.
 *
 * ⛔ **Cố ý KHÔNG gọi API khi thiếu cookie** — khác `resolveAppMode()`. Backend
 * đã có bảng luật resolve riêng (không header + nhiều công ty → công ty tạo
 * sớm nhất), nên gọi thêm ở đây là dựng **bản resolve thứ hai** ở client, và
 * hai bản sẽ có ngày lệch nhau.
 *
 * `cache()` để layout và page trong cùng request thấy cùng một câu trả lời.
 */
export const resolveSelectedOrgId = cache(async (): Promise<string | null> => {
  return parseOrgId((await cookies()).get(ORG_COOKIE)?.value)
})

/**
 * Danh sách công ty của tài khoản — rbac_tenant REQ-4.1.
 *
 * 🔴 `cache()` không phải tối ưu cho vui: `(app)/layout.tsx` cần nó cho bộ
 * chọn công ty, và `/overview` cần nó để phân biệt "chưa có công ty nào" với
 * "cookie trỏ công ty lạ". App Router render layout và page **song song**, nên
 * không có `cache()` là **hai** lượt HTTP mỗi lần tải trang — và hai câu trả
 * lời có thể khác nhau (khuôn `resolveAppMode`/`getMe`).
 *
 * Lỗi ⇒ mảng rỗng, không ném: đây là dữ liệu cho một tiện ích, hỏng thì ẩn
 * tiện ích chứ không làm vỡ khung app.
 */
export const resolveMemberships = cache(async (): Promise<OrgMembershipSummary[]> => {
  try {
    return await apiFetch<OrgMembershipSummary[]>('/organizations/memberships')
  } catch {
    return []
  }
})
