import { describe, expect, it, vi } from 'vitest'

vi.mock('./api', () => ({ apiFetch: vi.fn() }))

import { apiFetch } from './api'
import { multiAccountSunsetOf, sunsetDate } from './org'
import { fetchJoinAvailability } from './org-join-availability'

/* org_operating_mode đợt 4 — T38 (REQ-22, REQ-23). */

const SUNSET = { on: '2026-12-28', days_left: 32, other_account_count: 4 }

describe('multiAccountSunsetOf — đọc ở top-level của membership', () => {
  it('top-level ⇒ trả đúng giá trị', () => {
    expect(multiAccountSunsetOf({ multi_account_sunset: SUNSET })).toEqual(SUNSET)
  })

  it('đặt nhầm trong organization ⇒ null (bài học T13 của O29: banner câm vĩnh viễn)', () => {
    const wrong = { organization: { multi_account_sunset: SUNSET } } as unknown as Parameters<
      typeof multiAccountSunsetOf
    >[0]
    expect(multiAccountSunsetOf(wrong)).toBeNull()
  })

  it('vắng field (backend cũ) / null membership ⇒ null', () => {
    expect(multiAccountSunsetOf({})).toBeNull()
    expect(multiAccountSunsetOf(null)).toBeNull()
  })
})

describe('sunsetDate — không lệch ngày khi server render ở UTC', () => {
  it('"2026-12-28" vẫn là ngày 28 theo giờ VN', () => {
    const vn = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' })
    expect(vn.format(sunsetDate('2026-12-28'))).toBe('2026-12-28')
  })
})

describe('fetchJoinAvailability — fail-open', () => {
  it('server nói false ⇒ false', async () => {
    vi.mocked(apiFetch).mockResolvedValueOnce({ accepting_accounts: false })
    expect(await fetchJoinAvailability()).toBe(false)
  })

  it('server nói true ⇒ true', async () => {
    vi.mocked(apiFetch).mockResolvedValueOnce({ accepting_accounts: true })
    expect(await fetchJoinAvailability()).toBe(true)
  })

  it('lỗi mạng / route chưa deploy ⇒ true (server vẫn tự chặn ở join)', async () => {
    vi.mocked(apiFetch).mockRejectedValueOnce(new Error('404'))
    expect(await fetchJoinAvailability()).toBe(true)
  })
})
