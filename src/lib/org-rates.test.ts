import { describe, expect, it } from 'vitest'

import type { OrgRole } from './org'
import { canSeeMoney } from './org'
import type { OrgWorkplaceRate } from './org-rates'
import {
  canReadOrgRates,
  canWriteOrgRates,
  indexOrgRates,
  orgRateKey,
  parseOrgRateKey,
  parseRateInput,
} from './org-rates'

const ALL_ROLES: OrgRole[] = ['OWNER', 'MANAGER', 'ACCOUNTANT', 'MEMBER']

/**
 * Test cho `org-rates.ts` — **ô nhập đơn giá riêng theo người** (O2).
 *
 * 🔴 `parseRateInput` mang **đúng cái bẫy** mà `resolveUnitRate` (đã test ở
 * `stats.test.ts`) mang ở tầng tính toán, chỉ khác là ở tầng nhập liệu: nhầm `0`
 * thành "chưa khai" là **tính tiền sai**, và nó **không có dấu hiệu nào trên giao
 * diện**.
 */

const rate = (over: Partial<OrgWorkplaceRate> = {}): OrgWorkplaceRate => ({
  id: 'r-1',
  workplace_id: null,
  work_type_id: 'wt-1',
  member_id: 'm-1',
  unit_rate: 420_000,
  ...over,
})

describe('parseRateInput', () => {
  it('ô trống → `null` = bỏ khai, quay về đơn giá chung', () => {
    expect(parseRateInput('')).toEqual({ ok: true, value: null })
    expect(parseRateInput('   ')).toEqual({ ok: true, value: null })
  })

  it('🔴 `0` là giá trị HỢP LỆ và KHÁC ô trống (REQ-4.1)', () => {
    /*
     * ⛔ `Number(raw) || null` trả `null` cho "0" — âm thầm biến "làm không lương"
     * thành "chưa khai", và người đó **được trả theo đơn giá chung**. Lỗi tính tiền,
     * không phải lỗi hiển thị.
     */
    expect(parseRateInput('0')).toEqual({ ok: true, value: 0 })
    expect(parseRateInput('0')).not.toEqual({ ok: true, value: null })
  })

  it('số hợp lệ đi qua, có trim', () => {
    expect(parseRateInput('420000')).toEqual({ ok: true, value: 420_000 })
    expect(parseRateInput('  350000  ')).toEqual({ ok: true, value: 350_000 })
    expect(parseRateInput('1500.5')).toEqual({ ok: true, value: 1500.5 })
  })

  it('không phải số / âm / vô hạn → `ok: false`, KHÔNG âm thầm về 0', () => {
    for (const raw of ['abc', '-1', '-0.5', 'Infinity', '12abc', 'NaN']) {
      expect(parseRateInput(raw), raw).toEqual({ ok: false })
    }
  })
})

describe('orgRateKey / parseOrgRateKey', () => {
  it('đi và về nguyên vẹn', () => {
    const key = orgRateKey('m-1', 'wt-9')
    expect(key).toBe('m-1|wt-9')
    expect(parseOrgRateKey(key)).toEqual({ memberId: 'm-1', workTypeId: 'wt-9' })
  })

  it('trục là (nhân sự, loại công) — KHÔNG phải (nơi làm việc, loại công)', () => {
    // Ma trận Cá nhân (`RateMatrix`) dùng trục kia. Cùng bài toán, đổi trục — đảo
    // nhầm thứ tự đối số là đọc đơn giá của một cặp không tồn tại, im lặng.
    expect(parseOrgRateKey(orgRateKey('m-1', 'wt-1')).memberId).toBe('m-1')
  })
})

describe('indexOrgRates', () => {
  it('tra được theo cặp (nhân sự, loại công)', () => {
    const map = indexOrgRates([
      rate({ id: 'r-1', member_id: 'm-1', work_type_id: 'wt-1', unit_rate: 420_000 }),
      rate({ id: 'r-2', member_id: 'm-2', work_type_id: 'wt-1', unit_rate: 0 }),
    ])
    expect(map.get(orgRateKey('m-1', 'wt-1'))?.unit_rate).toBe(420_000)
    // 🔴 Đơn giá 0 phải tra ra được — nó là một hàng thật, không phải "chưa có".
    expect(map.get(orgRateKey('m-2', 'wt-1'))?.unit_rate).toBe(0)
    expect(map.get(orgRateKey('m-9', 'wt-1'))).toBeUndefined()
  })

  it('mảng rỗng → Map rỗng', () => {
    expect(indexOrgRates([]).size).toBe(0)
  })
})

describe('quyền đọc/ghi ma trận đơn giá', () => {
  it('đọc: mọi vai TRỪ Quản lý (đơn giá là tiền)', () => {
    expect(canReadOrgRates('MANAGER')).toBe(false)
    for (const role of ['OWNER', 'ACCOUNTANT', 'MEMBER'] as OrgRole[]) {
      expect(canReadOrgRates(role), role).toBe(true)
    }
  })

  it('ghi: CHỈ Chủ — Kế toán thấy đủ tiền nhưng không sửa (REQ-2.2)', () => {
    expect(canWriteOrgRates('OWNER')).toBe(true)
    for (const role of ['MANAGER', 'ACCOUNTANT', 'MEMBER'] as OrgRole[]) {
      expect(canWriteOrgRates(role), role).toBe(false)
    }
  })

  it('⚠️ trùng `canSeeMoney` hôm nay là TÌNH CỜ — đừng gộp hai hàm', () => {
    /*
     * `canSeeMoney` là **allowlist** ("ai được thấy tiền"); backend ở đây là
     * **denylist** (`assert_can_read_org_rates` chỉ hỏi `role === MANAGER`). Hôm nay
     * hai tập bằng nhau — ca này ghi lại đúng sự trùng đó, và ghi luôn lý do **không**
     * được refactor thành một: thêm vai trò thứ 5 thì allowlist sẽ **ẩn oan** khối
     * này trong khi backend vẫn cho đọc.
     */
    for (const role of ALL_ROLES) {
      expect(canReadOrgRates(role), role).toBe(canSeeMoney(role))
    }
  })
})
