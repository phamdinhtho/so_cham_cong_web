import { describe, expect, it } from 'vitest'
import {
  approvedLeaveDays,
  leaveOnDay,
  pendingLeaves,
  type LeaveRequest,
} from './org-leave'

function make(over: Partial<LeaveRequest> & { id: string }): LeaveRequest {
  return {
    leave_type: 'annual',
    start_date: '2026-09-01',
    end_date: '2026-09-01',
    half_day: false,
    days: 1,
    reason: null,
    status: 'pending',
    decision_note: null,
    decided_at: null,
    member: { id: 'm-1', display_name: 'A' },
    ...over,
  }
}

describe('pendingLeaves', () => {
  it('chỉ giữ pending, ngày bắt đầu gần nhất lên trước', () => {
    const out = pendingLeaves([
      make({ id: 'b', start_date: '2026-09-20' }),
      make({ id: 'c', start_date: '2026-09-02', status: 'approved' }),
      make({ id: 'a', start_date: '2026-09-05' }),
    ])
    expect(out.map((l) => l.id)).toEqual(['a', 'b'])
  })

  it('không sửa mảng gốc', () => {
    const input = [make({ id: 'b', start_date: '2026-09-20' }), make({ id: 'a', start_date: '2026-09-05' })]
    pendingLeaves(input)
    expect(input.map((l) => l.id)).toEqual(['b', 'a'])
  })
})

describe('approvedLeaveDays', () => {
  it('trải mọi ngày trong khoảng, kể cả qua ranh tháng', () => {
    const map = approvedLeaveDays([
      make({ id: 'a', status: 'approved', start_date: '2026-08-30', end_date: '2026-09-01' }),
    ])
    expect(map.size).toBe(3)
    expect(leaveOnDay(map, 'm-1', '2026-08-31')).toBe('annual')
    expect(leaveOnDay(map, 'm-1', '2026-09-02')).toBeNull()
  })

  it('BỎ QUA đơn đang chờ — chưa duyệt thì chưa phải sự thật', () => {
    // Vẽ nhãn "nghỉ" cho một ngày chưa ai duyệt sẽ làm quản lý tưởng người đó
    // đã được cho nghỉ.
    const map = approvedLeaveDays([make({ id: 'a', status: 'pending' })])
    expect(map.size).toBe(0)
  })

  it('bỏ qua đơn bị từ chối và đơn đã huỷ', () => {
    const map = approvedLeaveDays([
      make({ id: 'a', status: 'rejected' }),
      make({ id: 'b', status: 'cancelled' }),
    ])
    expect(map.size).toBe(0)
  })

  it('không lẫn giữa hai người cùng ngày', () => {
    const map = approvedLeaveDays([
      make({ id: 'a', status: 'approved', leave_type: 'sick' }),
      make({
        id: 'b',
        status: 'approved',
        leave_type: 'unpaid',
        member: { id: 'm-2', display_name: 'B' },
      }),
    ])
    expect(leaveOnDay(map, 'm-1', '2026-09-01')).toBe('sick')
    expect(leaveOnDay(map, 'm-2', '2026-09-01')).toBe('unpaid')
    expect(leaveOnDay(map, 'm-3', '2026-09-01')).toBeNull()
  })
})
