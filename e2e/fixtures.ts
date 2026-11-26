import path from 'node:path'
import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
import type { BrowserContext, Page } from '@playwright/test'

/**
 * Hạ tầng chung cho bộ e2e.
 *
 * ## Đăng nhập bằng cách nào — KHÔNG dùng mật khẩu
 *
 * Cùng lý lẽ đã ghi ở `scripts/smoke-org-pages.mjs`: tài khoản trên UAT là tài khoản
 * thật, đoán hay lưu mật khẩu là việc không nên làm. Và đăng nhập ở môi trường này đang
 * ở chế độ cần thiết bị thứ hai duyệt — không phải thứ bộ này muốn kiểm. Nên ta **ký một
 * access token** bằng đúng `create_access_token` của backend rồi gắn vào cookie.
 *
 * ⏱️ Token sống **15 phút**. Mỗi file spec đúc riêng một cái ở `beforeAll`; một file
 * chạy quá 15 phút sẽ bắt đầu nhận 401 giữa chừng.
 *
 * ## 🔴 Bộ này GHI vào DB thật — và phải TRẢ LẠI NGUYÊN TRẠNG
 *
 * Các ca đổi chế độ mã QR / công tắc vận hành / vai của một tổ chức đang dùng.
 * [restoreOrg] phải được gọi trong `afterAll` của **mọi** file có đổi cấu hình. Bỏ sót
 * một chỗ là để lại một tổ chức không chấm công được — im lặng, và người phát hiện sẽ
 * là người dùng thật.
 */

const API = process.env.E2E_API_BASE ?? 'http://localhost:3002/api'

function bridgePath(): string {
  let dir = process.cwd()
  for (let i = 0; i < 6; i++) {
    const candidate = path.join(dir, 'e2e', 'backend-bridge.cjs')
    if (fs.existsSync(candidate)) return candidate
    dir = path.dirname(dir)
  }
  throw new Error('Không thấy e2e/backend-bridge.cjs — chạy Playwright từ thư mục so_cham_cong_web.')
}

function bridge<T>(args: string[]): T {
  const out = execFileSync(process.execPath, [bridgePath(), ...args], {
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  })
  return JSON.parse(out) as T
}

/** Ký access token cho một tài khoản bất kỳ (cùng đường với [loadOrgFixture]). */
export function tokenFor(userId: string, tokenVersion: number): string {
  return bridge<{ token: string }>(['token', userId, String(tokenVersion)]).token
}

/** Câu SQL bất kỳ trên DB của backend — dùng cho những thứ API không đổi được (vai). */
export function sql<T = Record<string, unknown>>(text: string, params: unknown[] = []): T[] {
  return bridge<{ rows: T[] }>(['sql', text, JSON.stringify(params)]).rows
}

export interface OrgFixture {
  token: string
  organizationId: string
  organizationName: string
  ownerMemberId: string
  workplaceId: string
  workplaceName: string
  /** Toạ độ của điểm chấm công — ca geofence lái `setGeolocation` quanh nó. */
  lat: number
  lng: number
  radiusM: number
  /** Trạng thái 5 cờ lúc bắt đầu, để trả lại ở `afterAll`. */
  initial: {
    qr_mode: string
    self_clock_enabled: boolean
    proxy_clock_enabled: boolean
    onsite_clock_enabled: boolean
    /** `org_operating_mode` REQ-16/17 (đợt 3) — cột thứ tư, độc lập với ba cờ trên. */
    owner_self_clock_enabled: boolean
  }
}

export async function api(
  token: string,
  method: string,
  pathname: string,
  body?: unknown,
): Promise<{ status: number; json: Record<string, unknown> | null }> {
  const res = await fetch(`${API}${pathname}`, {
    method,
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
  let json: Record<string, unknown> | null = null
  try {
    json = (await res.json()) as Record<string, unknown>
  } catch {
    /* body rỗng — status là đủ */
  }
  return { status: res.status, json }
}

/**
 * Tìm một tổ chức **có điểm chấm công đã khai toạ độ** — ca geofence cần nó.
 *
 * ⚠️ Không có tổ chức nào như vậy thì ném lỗi nói rõ phải làm gì, thay vì để test đỏ với
 * một thông báo không ai hiểu. Cùng lý do đã ghi ở `global-setup.ts`.
 */
/** Một hàng của câu truy vấn trong [loadOrgFixture] — `pg` trả về nguyên dạng cột. */
interface FixtureRow {
  org_id: string
  org_name: string
  qr_mode: string | null
  self_clock_enabled: boolean | null
  proxy_clock_enabled: boolean | null
  onsite_clock_enabled: boolean | null
  owner_self_clock_enabled: boolean | null
  member_id: string
  user_id: string
  tv: number
  wp_id: string
  wp_name: string
  latitude: string | number
  longitude: string | number
  radius_m: string | number
}

export function loadOrgFixture(): OrgFixture {
  const rows = sql<FixtureRow>(
    `SELECT o.id AS org_id, o.name AS org_name, o.qr_mode,
            o.self_clock_enabled, o.proxy_clock_enabled, o.onsite_clock_enabled,
            o.owner_self_clock_enabled,
            m.id AS member_id, u.id AS user_id, u.token_version AS tv,
            w.id AS wp_id, w.name AS wp_name, w.latitude, w.longitude, w.radius_m
       FROM organizations o
       JOIN organization_members m
         ON m.organization_id = o.id AND m.role = 'OWNER' AND m.deleted_at IS NULL
       JOIN users u ON u.id = m.user_id
       JOIN workplaces w ON w.organization_id = o.id AND w.is_delete = false
      WHERE o.deleted_at IS NULL
        AND w.latitude IS NOT NULL AND w.longitude IS NOT NULL AND w.radius_m IS NOT NULL
      ORDER BY o.created_at DESC
      LIMIT 1`,
  )

  const row = rows[0]
  if (!row) {
    throw new Error(
      '⛔ Không có tổ chức nào có điểm chấm công ĐÃ KHAI TOẠ ĐỘ.\n' +
        '   Ca geofence không chạy được nếu thiếu nó. Khai toạ độ + bán kính cho một\n' +
        '   điểm chấm công (web → Thiết lập → danh mục điểm chấm công) rồi chạy lại.',
    )
  }

  const { token } = bridge<{ token: string }>(['token', row.user_id, String(row.tv)])

  return {
    token,
    organizationId: row.org_id,
    organizationName: row.org_name,
    ownerMemberId: row.member_id,
    workplaceId: row.wp_id,
    workplaceName: row.wp_name,
    lat: Number(row.latitude),
    lng: Number(row.longitude),
    radiusM: Number(row.radius_m),
    initial: {
      qr_mode: row.qr_mode ?? 'rotating',
      self_clock_enabled: row.self_clock_enabled !== false,
      proxy_clock_enabled: row.proxy_clock_enabled !== false,
      onsite_clock_enabled: row.onsite_clock_enabled === true,
      owner_self_clock_enabled: row.owner_self_clock_enabled === true,
    },
  }
}

/** 🧹 Trả 4 cờ về đúng giá trị lúc bắt đầu. Gọi trong `afterAll`, luôn luôn. */
export async function restoreOrg(fx: OrgFixture): Promise<void> {
  /*
   * Đi thẳng SQL chứ không qua `PATCH /organizations`: endpoint đó có guard REQ-13
   * (không được tắt cả ba) — trả lại một trạng thái hợp lệ thì không sao, nhưng nếu ca
   * kiểm đã đẩy tổ chức vào một trạng thái lạ thì việc DỌN không được phép thất bại vì
   * một luật nghiệp vụ. Dọn dẹp phải luôn chạy được.
   */
  sql(
    `UPDATE organizations
        SET qr_mode = $2, self_clock_enabled = $3, proxy_clock_enabled = $4,
            onsite_clock_enabled = $5, owner_self_clock_enabled = $6
      WHERE id = $1`,
    [
      fx.organizationId,
      fx.initial.qr_mode,
      fx.initial.self_clock_enabled,
      fx.initial.proxy_clock_enabled,
      fx.initial.onsite_clock_enabled,
      fx.initial.owner_self_clock_enabled,
    ],
  )
  sql(`UPDATE workplaces SET qr_mode = NULL WHERE organization_id = $1`, [fx.organizationId])
}

/** Đặt chế độ mã QR ở cấp **tổ chức** (chi nhánh để `NULL` = kế thừa). */
export function setOrgQrMode(fx: OrgFixture, mode: 'rotating' | 'static'): void {
  sql(`UPDATE organizations SET qr_mode = $2 WHERE id = $1`, [fx.organizationId, mode])
}

/** Bật/tắt bốn công tắc vận hành thẳng ở DB (bỏ qua guard — xem [restoreOrg]). */
export function setSwitches(
  fx: OrgFixture,
  flags: Partial<Record<'self' | 'proxy' | 'onsite' | 'ownerSelf', boolean>>,
): void {
  const map = {
    self: 'self_clock_enabled',
    proxy: 'proxy_clock_enabled',
    onsite: 'onsite_clock_enabled',
    // org_operating_mode REQ-16/17 (đợt 3) — cột thứ tư, độc lập với ba cột trên.
    ownerSelf: 'owner_self_clock_enabled',
  } as const
  for (const [key, column] of Object.entries(map)) {
    const value = flags[key as keyof typeof flags]
    if (value == null) continue
    sql(`UPDATE organizations SET ${column} = $2 WHERE id = $1`, [fx.organizationId, value])
  }
}

/**
 * Gắn phiên đã đăng nhập + ép chế độ Tổ chức vào context của trình duyệt.
 *
 * `scc_mode=org` là cách rẽ nhánh chế độ mà không phải đụng cài đặt tài khoản — cùng
 * mẹo `smoke-org-pages.mjs` dùng.
 */
export async function signIn(context: BrowserContext, fx: OrgFixture): Promise<void> {
  const url = new URL(process.env.E2E_WEB_BASE ?? 'http://localhost:3000')
  await context.addCookies([
    { name: 'access_token', value: fx.token, domain: url.hostname, path: '/' },
    { name: 'scc_mode', value: 'org', domain: url.hostname, path: '/' },
  ])
}

/**
 * Đếm số lần trang **gọi ngược về server** kể từ lúc gắn.
 *
 * 🔴 Đây là cách duy nhất kiểm được *"chế độ mã cố định KHÔNG poll lại"* (REQ-10) và
 * *"từ chối quyền vị trí KHÔNG poll lại"* (REQ-9). Cả hai từng là lỗi thật: màn hình gọi
 * server mỗi 5 giây **vĩnh viễn** trên một tablet cắm ở quầy. Không có gì trên màn hình
 * cho thấy điều đó — chỉ có pin tụt.
 *
 * Server Action của Next.js là một `POST` về chính URL của trang, nên đếm POST là đếm
 * đúng số lượt gọi `getQrToken`.
 */
export function countServerActions(page: Page): () => number {
  let count = 0
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().includes('/org/qr/')) count++
  })
  return () => count
}
