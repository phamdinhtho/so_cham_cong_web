import { describe, expect, it } from 'vitest'
import { disputeForDay, pendingDisputes, type EntryDispute } from './org-disputes'

function make(over: Partial<EntryDispute> & { id: string }): EntryDispute {
  return {
    date: '2026-08-05',
    reason_code: 'missing_entry',
    note: null,
    status: 'pending',
    resolution_note: null,
    resolved_at: null,
    entry_id: null,
    member: { id: 'm-1', display_name: 'A' },
    ...over,
  }
}

describe('pendingDisputes', () => {
  it('chỉ giữ pending, ngày cũ lên trước (chờ lâu nhất xử lý trước)', () => {
    const out = pendingDisputes([
      make({ id: 'b', date: '2026-08-09' }),
      make({ id: 'c', date: '2026-08-01', status: 'resolved' }),
      make({ id: 'a', date: '2026-08-02' }),
    ])
    expect(out.map((d) => d.id)).toEqual(['a', 'b'])
  })

  it('không sửa mảng gốc', () => {
    const input = [make({ id: 'b', date: '2026-08-09' }), make({ id: 'a', date: '2026-08-02' })]
    pendingDisputes(input)
    expect(input.map((d) => d.id)).toEqual(['b', 'a'])
  })
})

describe('disputeForDay', () => {
  const rows = [
    make({ id: 'cu', status: 'resolved', resolution_note: 'da sua' }),
    make({ id: 'dang-cho', status: 'pending' }),
    make({ id: 'nguoi-khac', member: { id: 'm-2', display_name: 'B' } }),
  ]

  it('ƯU TIÊN hàng pending, không phải hàng đầu tiên', () => {
    // Cái đang chờ mới là lý do người dùng không gửi thêm được (ORG_025).
    expect(disputeForDay(rows, 'm-1', '2026-08-05')?.id).toBe('dang-cho')
  })

  it('không có pending thì lấy hàng đã xử lý để hiện kết cục', () => {
    const only = [make({ id: 'cu', status: 'rejected', resolution_note: 'kiem lai thay dung' })]
    expect(disputeForDay(only, 'm-1', '2026-08-05')?.id).toBe('cu')
  })

  it('không lẫn sang người khác, và ngày khác thì không tính', () => {
    expect(disputeForDay(rows, 'm-2', '2026-08-05')?.id).toBe('nguoi-khac')
    expect(disputeForDay(rows, 'm-1', '2026-08-06')).toBeNull()
  })

  it('memberId null (lỗ hợp đồng của OrgMembership) -> null, không nổ', () => {
    expect(disputeForDay(rows, null, '2026-08-05')).toBeNull()
  })
})
