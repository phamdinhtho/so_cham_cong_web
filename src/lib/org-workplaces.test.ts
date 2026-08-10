import { describe, expect, it } from 'vitest'

import type { OrgRole } from './org'
import { canSeeMoney } from './org'
import type { OrgWorkplace } from './org-workplaces'
import {
  activeOrgWorkplaces,
  canReadOrgWorkplaces,
  canWriteOrgWorkplaces,
  filterEntriesByWorkplace,
  sortOrgWorkplaces,
  workplaceFilterOptions,
} from './org-workplaces'

/**
 * Test cho `org-workplaces.ts` — **trục công trình cấp tổ chức** (O12,
 * `specs/org_workplaces/` W2).
 *
 * Theo ADR 005: mỗi chỗ docstring viết 🔴 *"đừng làm X"* phải có một ca **chứng minh X
 * sai**. Ca đáng giá nhất ở đây là `canReadOrgWorkplaces('MANAGER') === true` — hàm
 * quyền **đầu tiên** của tổ chức mà Quản lý được `true`.
 */

const ALL_ROLES: OrgRole[] = ['OWNER', 'MANAGER', 'ACCOUNTANT', 'MEMBER']

const workplace = (over: Partial<OrgWorkplace> = {}): OrgWorkplace => ({
  id: 'wp-1',
  user_id: null,
  organization_id: 'org-1',
  name: 'Công trình Nguyễn Trãi',
  color_value: 0xff0000ff,
  note: null,
  is_archived: false,
  sort_order: 0,
  ...over,
})

describe('quyền', () => {
  it('🔴 MỌI vai ĐỌC được — kể cả Quản lý', () => {
    for (const role of ALL_ROLES) {
      expect(canReadOrgWorkplaces(role), role).toBe(true)
    }
  })

  it('🔴 KHÁC `canSeeMoney` — đây là chỗ hai hàm PHẢI rẽ đôi', () => {
    /*
     * Tên công trình không phải trường tiền, và Quản lý *cần* nó để chấm công đúng ngữ
     * cảnh. Ai "dọn cho gọn" bằng `canSeeMoney` sẽ ẩn oan cả khối khỏi đúng người dùng
     * nó nhiều nhất — backend vẫn trả 200 nên không có gì kêu.
     *
     * Ca này cố ý assert sự KHÁC BIỆT, không phải giá trị: nó đỏ ngay khi ai đó thay
     * thân hàm bằng `canSeeMoney(role)`.
     */
    expect(canReadOrgWorkplaces('MANAGER')).toBe(true)
    expect(canSeeMoney('MANAGER')).toBe(false)
    expect(canReadOrgWorkplaces('MANAGER')).not.toBe(canSeeMoney('MANAGER'))
  })

  it('ghi: CHỈ Chủ — Kế toán thấy đủ tiền nhưng không sửa danh mục', () => {
    expect(canWriteOrgWorkplaces('OWNER')).toBe(true)
    for (const role of ['MANAGER', 'ACCOUNTANT', 'MEMBER'] as OrgRole[]) {
      expect(canWriteOrgWorkplaces(role), role).toBe(false)
    }
  })
})

describe('sortOrgWorkplaces', () => {
  it('đang hoạt động trước, đã lưu trữ xuống cuối; trong nhóm theo `sort_order`', () => {
    const items = [
      workplace({ id: 'c', sort_order: 1, is_archived: true }),
      workplace({ id: 'a', sort_order: 2 }),
      workplace({ id: 'b', sort_order: 0 }),
    ]
    expect(sortOrgWorkplaces(items).map((w) => w.id)).toEqual(['b', 'a', 'c'])
  })

  it('🔴 KHÔNG sửa mảng gốc', () => {
    // `Array.prototype.sort` sửa tại chỗ — sort thẳng props là sửa dữ liệu của Server
    // Component, và React sẽ không thấy thay đổi ở lần render sau.
    const items = [workplace({ id: 'a', sort_order: 2 }), workplace({ id: 'b', sort_order: 0 })]
    sortOrgWorkplaces(items)
    expect(items.map((w) => w.id)).toEqual(['a', 'b'])
  })
})

describe('activeOrgWorkplaces', () => {
  it('bỏ hàng đã lưu trữ — dùng cho ô CHỌN khi chấm công', () => {
    const items = [workplace({ id: 'a' }), workplace({ id: 'b', is_archived: true })]
    expect(activeOrgWorkplaces(items).map((w) => w.id)).toEqual(['a'])
  })
})

describe('workplaceFilterOptions', () => {
  const wps = [
    workplace({ id: 'wp-a', name: 'A', sort_order: 0 }),
    workplace({ id: 'wp-b', name: 'B', sort_order: 1 }),
  ]

  it('🔴 nhóm "chưa gán" là option RIÊNG, khoá `null`, KHÔNG phải `\'\'`', () => {
    /*
     * Với OQ-3 đã chốt (không bắt buộc chọn công trình), nhóm này là nhóm ĐÔNG NHẤT
     * trong nhiều tháng đầu — mọi bản ghi tạo trước spec này đều nằm đó. Gộp nó đi là
     * làm phần lớn dữ liệu biến mất khỏi màn hình đã lọc.
     */
    const options = workplaceFilterOptions(wps, [
      { workplace_id: 'wp-a' },
      { workplace_id: null },
      { workplace_id: null },
    ])
    const unassigned = options.find((o) => o.workplaceId === null)
    expect(unassigned).toBeDefined()
    expect(unassigned?.count).toBe(2)
    expect(unassigned?.workplace).toBeNull()
    // Chuỗi rỗng là một id hợp lệ về mặt kiểu — dùng nó làm sentinel là trộn "chưa gán"
    // với một id thật.
    expect(options.some((o) => (o.workplaceId as unknown) === '')).toBe(false)
  })

  it('KHÔNG hiện nhóm "chưa gán" khi mọi bản ghi đều đã gán', () => {
    const options = workplaceFilterOptions(wps, [{ workplace_id: 'wp-a' }])
    expect(options.some((o) => o.workplaceId === null)).toBe(false)
  })

  it('đếm đúng, và công trình chưa có bản ghi vẫn hiện với count 0', () => {
    const options = workplaceFilterOptions(wps, [
      { workplace_id: 'wp-a' },
      { workplace_id: 'wp-a' },
    ])
    expect(options.find((o) => o.workplaceId === 'wp-a')?.count).toBe(2)
    expect(options.find((o) => o.workplaceId === 'wp-b')?.count).toBe(0)
  })

  it('🔴 GIỮ công trình đã lưu trữ — khác `activeOrgWorkplaces`', () => {
    // Bản ghi công cũ vẫn trỏ tới chúng, và bộ lọc là chỗ người dùng đi tìm chính
    // những thứ đã đóng.
    const withArchived = [...wps, workplace({ id: 'wp-old', is_archived: true, sort_order: 9 })]
    const options = workplaceFilterOptions(withArchived, [{ workplace_id: 'wp-old' }])
    expect(options.some((o) => o.workplaceId === 'wp-old')).toBe(true)
  })

  it('`undefined` (field vắng) gom về cùng nhóm với `null`', () => {
    const options = workplaceFilterOptions(wps, [
      { workplace_id: null },
      { workplace_id: undefined as unknown as null },
    ])
    expect(options.find((o) => o.workplaceId === null)?.count).toBe(2)
  })

  it('tổ chức chưa có công trình nào → mảng rỗng (REQ-4: không render bộ lọc)', () => {
    expect(workplaceFilterOptions([], [])).toEqual([])
  })
})

describe('filterEntriesByWorkplace', () => {
  const entries = [
    { id: 'e1', workplace_id: 'wp-a' },
    { id: 'e2', workplace_id: null },
    { id: 'e3', workplace_id: 'wp-b' },
  ]

  it('🔴 BA trạng thái: `undefined` = tất cả, `null` = chưa gán, id = công trình đó', () => {
    // Gộp "tất cả" với "chưa gán" thì chọn nhóm chưa gán sẽ hiện TOÀN BỘ bảng — sai một
    // cách trông rất giống đúng.
    expect(filterEntriesByWorkplace(entries, undefined)).toHaveLength(3)
    expect(filterEntriesByWorkplace(entries, null).map((e) => e.id)).toEqual(['e2'])
    expect(filterEntriesByWorkplace(entries, 'wp-a').map((e) => e.id)).toEqual(['e1'])
  })

  it('không sửa mảng gốc khi trả "tất cả"', () => {
    const out = filterEntriesByWorkplace(entries, undefined)
    expect(out).not.toBe(entries)
  })
})
