import { apiFetch } from './api'

/**
 * `org_operating_mode` REQ-23 — nền tảng còn nhận gắn tài khoản vào tổ chức không.
 * Dùng để ẨN lối vào mời; `join` phía server vẫn tự chặn.
 *
 * Lỗi (mạng, backend chưa deploy route) ⇒ `true`: ẩn nhầm nút vì một lỗi mạng là chặn
 * oan người dùng, còn hiện nhầm thì server vẫn trả `ORG_069`.
 *
 * Tách khỏi `lib/org.ts` vì `apiFetch` dùng `next/headers` — `org.ts` có Client
 * Component import.
 */
export async function fetchJoinAvailability(): Promise<boolean> {
  try {
    const res = await apiFetch<{ accepting_accounts?: boolean }>('/organizations/join-availability')
    return res?.accepting_accounts !== false
  } catch {
    return true
  }
}
