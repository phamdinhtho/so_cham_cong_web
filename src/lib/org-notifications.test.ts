import { describe, expect, it } from 'vitest'
import {
  notificationHref,
  notificationKey,
  renderable,
  unreadOf,
  type AppNotification,
} from './org-notifications'

function make(over: Partial<AppNotification> & { id: string }): AppNotification {
  return {
    type: 'entry_approved',
    group_key: 'approval',
    params: {},
    target_type: 'entry',
    target_id: 'e-1',
    read_at: null,
    created_at: '2026-08-07T10:00:00.000Z',
    ...over,
  }
}

describe('notificationKey', () => {
  it('loại đã biết → khoá i18n', () => {
    expect(notificationKey('leave_rejected')).toBe('notif.leave_rejected')
  })

  it('🔴 loại LẠ → null, không phải chuỗi khoá thô', () => {
    // Server mới hơn web là chuyện bình thường (web deploy sau backend). Một
    // loại lạ phải biến mất êm, không hiện "notif.shift_reminder" cho người dùng.
    expect(notificationKey('shift_reminder')).toBeNull()
    expect(notificationKey('')).toBeNull()
  })
})

describe('renderable', () => {
  it('lọc sạch loại web chưa biết dựng câu', () => {
    const out = renderable([
      make({ id: 'a' }),
      make({ id: 'b', type: 'shift_reminder' }),
      make({ id: 'c', type: 'member_joined' }),
    ])
    expect(out.map((n) => n.id)).toEqual(['a', 'c'])
  })
})

describe('unreadOf', () => {
  it('chỉ giữ hàng chưa đọc', () => {
    const out = unreadOf([
      make({ id: 'a' }),
      make({ id: 'b', read_at: '2026-08-07T11:00:00.000Z' }),
    ])
    expect(out.map((n) => n.id)).toEqual(['a'])
  })
})

describe('notificationHref', () => {
  it('entry/dispute → /entries kèm đúng ngày', () => {
    expect(notificationHref(make({ id: 'a', params: { date: '2026-08-05' } }))).toBe(
      '/entries?date=2026-08-05',
    )
    expect(
      notificationHref(
        make({ id: 'b', target_type: 'dispute', params: { date: '2026-08-05' } }),
      ),
    ).toBe('/entries?date=2026-08-05')
  })

  it('thiếu `date` → KHÔNG đoán, về /entries trống', () => {
    // Mở nhầm một ngày khác còn tệ hơn mở trang mặc định.
    expect(notificationHref(make({ id: 'a', params: {} }))).toBe('/entries')
  })

  it('member → /org', () => {
    expect(notificationHref(make({ id: 'a', target_type: 'member' }))).toBe('/org')
  })

  it('target_type lạ hoặc vắng → null (chỉ đánh dấu đã đọc)', () => {
    expect(notificationHref(make({ id: 'a', target_type: null }))).toBeNull()
    expect(notificationHref(make({ id: 'b', target_type: 'shift' }))).toBeNull()
  })
})
