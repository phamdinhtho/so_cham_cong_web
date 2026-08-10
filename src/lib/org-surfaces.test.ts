import { readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ORG_SURFACE_ROUTES } from './org-surfaces'

/**
 * Test này **không** kiểm một hàm — nó kiểm rằng `ORG_SURFACE_ROUTES` còn khớp với **thư
 * mục thật**. Đó là loại test hiếm khi đáng viết, và đây là ca đáng: danh sách route
 * trong `design.web.md` của O29 đã **lệch ngay lúc viết** (kê 2 route không tồn tại, bỏ
 * sót 4 route thật), và **không có gì bắt được** vì `revalidatePath` im lặng khi đường
 * dẫn không khớp route nào.
 *
 * ⚠️ Đọc `page.tsx` bằng `node:fs` chứ không hard-code danh sách thứ hai — hai danh sách
 * hard-code cạnh nhau chỉ dịch chuyển chỗ lệch, không loại bỏ nó.
 */
const APP_GROUP = 'src/app/[locale]/(app)'

function routesOnDisk(): string[] {
  return readdirSync(APP_GROUP, { recursive: true, encoding: 'utf8' })
    .map((entry) => entry.replaceAll('\\', '/'))
    .filter((entry) => entry.endsWith('/page.tsx'))
    .map((entry) => entry.slice(0, -'/page.tsx'.length))
    .sort()
}

describe('ORG_SURFACE_ROUTES', () => {
  it('khớp chính xác mọi route dưới (app) — không thiếu, không có route ma', () => {
    expect([...ORG_SURFACE_ROUTES].sort()).toEqual(routesOnDisk())
  })

  it('tự nó tìm được ít nhất một route (nếu không, phép so trên vô nghĩa)', () => {
    // Ca bắt được: `(app)` vẫn tồn tại nhưng cấu trúc bị đổi tới mức không còn `page.tsx`
    // nào — lúc đó test đầu vẫn đỏ, nhưng lời báo lỗi là *"nhận [] "* nghe như danh sách
    // sai, không như phép đo sai.
    //
    // 📌 `APP_GROUP` **gõ sai đường dẫn** thì không rơi vào đây: `readdirSync` **ném**
    // ENOENT, và bản thân ENOENT đã nói đúng nguyên nhân rồi. Đã kiểm bằng đột biến
    // 2026-08-10 (đổi `(app)` → `(sai)`).
    expect(routesOnDisk().length).toBeGreaterThan(5)
  })

  it('không chứa segment `[locale]` — tiền tố do chỗ gọi thêm', () => {
    // `revalidatePath('/[locale]/org')` là đúng, nhưng `[locale]` thuộc về khuôn ở chỗ
    // gọi. Nhồi nó vào đây một lần nữa sinh ra `/[locale]/[locale]/org`, khớp 0 route và
    // **thất bại im lặng** — đúng cái bẫy danh sách này tồn tại để tránh.
    for (const route of ORG_SURFACE_ROUTES) {
      expect(route).not.toContain('[locale]')
      expect(route.startsWith('/')).toBe(false)
    }
  })
})
