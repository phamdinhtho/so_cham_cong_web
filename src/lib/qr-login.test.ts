import { describe, expect, it } from 'vitest'

import { MAX_AUTO_REFRESHES, pickPhaseFromStatus, secondsLeft, shouldAutoRefresh } from './qr-login'

/**
 * Test cho `qr-login.ts` — luật quyết định của `LoginQrPanel`.
 *
 * ⛔ File này KHÔNG chứng minh được: component có gọi đúng các hàm này không, camera/DOM/router có chạy không.
 * Repo không có test render React — phần đó chỉ kiểm bằng mắt (`design.web.md` mục "Kiểm chứng").
 */

describe('pickPhaseFromStatus', () => {
  it('pending và scanned đều GIỮ vòng poll (scanned chưa phải trạng thái cuối)', () => {
    expect(pickPhaseFromStatus('pending')).toEqual({ phase: 'pending', keepPolling: true })
    expect(pickPhaseFromStatus('scanned')).toEqual({ phase: 'scanned', keepPolling: true })
  })

  it('denied và expired DỪNG vòng poll', () => {
    expect(pickPhaseFromStatus('denied').keepPolling).toBe(false)
    expect(pickPhaseFromStatus('expired').keepPolling).toBe(false)
  })

  it('approved dừng poll — việc kế tiếp là claim, không phải hỏi lại', () => {
    expect(pickPhaseFromStatus('approved')).toEqual({ phase: 'approved', keepPolling: false })
  })
})

describe('shouldAutoRefresh (REQ-12.1)', () => {
  const base = { phase: 'expired' as const, autoRefreshes: 0, visible: true }

  it('mã hết hạn + tab hiện + chưa chạm trần -> làm mới', () => {
    expect(shouldAutoRefresh(base)).toBe(true)
  })

  it('tab ẨN -> không làm mới (người dùng không thấy ảnh QR)', () => {
    expect(shouldAutoRefresh({ ...base, visible: false })).toBe(false)
  })

  it(`chạm trần ${MAX_AUTO_REFRESHES} lần -> dừng, chờ người dùng bấm nút`, () => {
    expect(shouldAutoRefresh({ ...base, autoRefreshes: MAX_AUTO_REFRESHES - 1 })).toBe(true)
    expect(shouldAutoRefresh({ ...base, autoRefreshes: MAX_AUTO_REFRESHES })).toBe(false)
  })

  it('chỉ phase expired mới làm mới — denied thì KHÔNG tự tạo mã mới', () => {
    for (const phase of ['creating', 'pending', 'scanned', 'approved', 'denied', 'disabled'] as const) {
      expect(shouldAutoRefresh({ ...base, phase })).toBe(false)
    }
  })
})

describe('secondsLeft', () => {
  const now = Date.parse('2026-09-28T10:00:00Z')

  it('làm tròn LÊN: còn 0,4 giây vẫn hiện 1, không hiện 0 sớm', () => {
    expect(secondsLeft('2026-09-28T10:00:00.400Z', now)).toBe(1)
  })

  it('đã quá hạn -> 0, không bao giờ âm', () => {
    expect(secondsLeft('2026-09-28T09:59:00Z', now)).toBe(0)
  })

  it('nhận cả Date lẫn chuỗi ISO', () => {
    expect(secondsLeft(new Date('2026-09-28T10:02:00Z'), now)).toBe(120)
    expect(secondsLeft('2026-09-28T10:02:00Z', now)).toBe(120)
  })

  it('chuỗi không phải ngày -> 0 (không NaN lọt ra giao diện)', () => {
    expect(secondsLeft('khong-phai-ngay', now)).toBe(0)
  })
})
