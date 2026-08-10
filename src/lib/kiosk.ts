/**
 * Client của **phiên kiosk** (O24 — `../specs/org_kiosk/`): mã thiết bị trong
 * `localStorage`, mọi lời gọi đi qua BFF `/bff/kiosk/*` (xem route handler —
 * browser không gọi backend trực tiếp).
 *
 * 🔴 401/ORG_023 ở BẤT KỲ lời gọi nào = mã đã bị đổi/thu hồi → người gọi
 * phải `clearKioskToken()` và quay về màn nhập mã — giữ mã chết trong
 * localStorage là kiosk kẹt vĩnh viễn ở màn lỗi.
 */

const STORAGE_KEY = 'scc-kiosk-token'

export interface KioskWorkType {
  id: string
  name: string
  color_value: number
}

export interface KioskMember {
  id: string
  display_name: string
  has_pin: boolean
  open_entry: { id: string; clock_in: string } | null
}

export interface KioskBoardData {
  organization: { name: string }
  work_types: KioskWorkType[]
  members: KioskMember[]
}

export class KioskError extends Error {
  constructor(
    public readonly code: string | null,
    public readonly status: number,
    public readonly reason?: string,
  ) {
    super(code ?? `HTTP ${status}`)
  }
}

export function getKioskToken(): string | null {
  if (typeof window === 'undefined') return null
  return window.localStorage.getItem(STORAGE_KEY)
}

export function setKioskToken(token: string): void {
  window.localStorage.setItem(STORAGE_KEY, token)
}

export function clearKioskToken(): void {
  window.localStorage.removeItem(STORAGE_KEY)
}

async function kioskFetch<T>(path: string, token: string, body?: unknown): Promise<T> {
  let response: Response
  try {
    response = await fetch(`/bff/kiosk/${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        'content-type': 'application/json',
        'x-kiosk-token': token,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
    })
  } catch {
    throw new KioskError('WEB_NETWORK', 0)
  }

  const json = (await response.json().catch(() => null)) as {
    data?: T
    error?: { code?: string; details?: { reason?: string } }
  } | null
  if (!response.ok || !json) {
    throw new KioskError(
      json?.error?.code ?? null,
      response.status,
      json?.error?.details?.reason,
    )
  }
  return json.data as T
}

export const fetchKioskBoard = (token: string) => kioskFetch<KioskBoardData>('board', token)

export const kioskClockIn = (
  token: string,
  input: { member_id: string; work_type_id: string; pin?: string },
) => kioskFetch<{ id: string; status: string }>('clock-in', token, input)

export const kioskClockOut = (token: string, input: { member_id: string; pin?: string }) =>
  kioskFetch<{ id: string; clock_out: string }>('clock-out', token, input)
