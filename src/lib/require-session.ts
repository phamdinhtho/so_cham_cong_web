import { redirect } from '@/i18n/navigation'
import { ApiError } from './api-types'

/**
 * Chạy các lời gọi API của một trang `(app)`; nếu session đã hết thì **chuyển về
 * `/login`** thay vì để lỗi thô nổ ra.
 *
 * ## Vì sao cần, dù `(app)/layout.tsx` đã có cổng gác
 *
 * Layout đã gọi `/auth/me` và `redirect('/login')` khi thất bại. Nhưng App Router
 * render **layout và page SONG SONG** — page không chờ layout xong. Nên khi session
 * hết hạn, `apiFetch` của page ném `ApiError` **trước khi** redirect của layout kịp
 * có hiệu lực, và người dùng thấy:
 *
 * > Runtime ApiError: Authentication token missing
 *
 * Đây là lỗi **có sẵn** (log backend cho thấy nó đã xảy ra ở `/work-types`,
 * `/allowances` từ trước), không phải do một thay đổi nào mới. Nó chỉ ít lộ vì phải
 * đúng lúc session hết hạn giữa lúc đang dùng.
 *
 * ## Vì sao không đặt logic này vào `apiFetch`
 *
 * `apiFetch` còn được **Route Handler `/bff/*`** dùng. Ở đó `redirect()` là sai:
 * client gọi BFF bằng `fetch` và mong một JSON response, không phải một lượt điều
 * hướng trang — trả về HTML của `/login` sẽ làm chỗ gọi vỡ theo cách khó hiểu hơn
 * lỗi gốc.
 *
 * ⚠️ Nhận biết theo **HTTP 401**, không theo mã lỗi: backend trả nhiều mã cho cùng
 * tình huống (thiếu token, token sai, token hết hạn, `tokenVersion` lệch sau khi
 * đổi vai trò). Bắt theo danh sách mã là chắc chắn bỏ sót một mã nào đó, và bỏ sót
 * nghĩa là lỗi thô lại nổ ra.
 */
export async function requireSession<T>(locale: string, work: () => Promise<T>): Promise<T> {
  try {
    return await work()
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      /*
       * `redirect()` hoạt động bằng cách **throw** một error đặc biệt cho Next bắt.
       * Gọi nó ở đây là đúng: nó thoát ra ngoài `catch` này (không tự bị bắt lại).
       * Nhưng cũng vì thế, nơi gọi **không được** bọc `requireSession` trong một
       * `try/catch` rộng khác — khối đó sẽ nuốt mất lượt điều hướng và trang treo.
       */
      redirect({ href: '/login', locale })
    }
    /*
     * `ORG_037` = tổ chức đã hết ân hạn 30 ngày và bị xóa thật (O29 REQ-1.6) —
     * một TRẠNG THÁI mới, không phải sự cố. Người dùng cần về màn onboarding tổ
     * chức (`/org` với membership `null` render `OrgOnboarding`), không phải một
     * trang lỗi đỏ trên đống dữ liệu không còn đọc được.
     *
     * Đặt ở đây thay vì `(app)/layout.tsx` như tasks.md kê — cùng lý do file này
     * tồn tại: page render SONG SONG với layout, lỗi từ `apiFetch` của page
     * không đi qua layout. Mọi page `(app)` đều đã bọc lời gọi trong
     * `requireSession`, nên đây mới là chốt chặn thật.
     *
     * Không lo lặp vô hạn: trên `/org`, `GET /organizations/me` trả `data: null`
     * (ngoại lệ cố ý của T5 api) chứ không 403, nên không có gì ném `ORG_037`
     * trước khi `OrgOnboarding` kịp render.
     */
    if (error instanceof ApiError && error.code === 'ORG_037') {
      redirect({ href: '/org', locale })
    }
    // Mọi lỗi khác (backend chết, 500, body sai shape) ném tiếp: chúng KHÔNG phải
    // "hết đăng nhập", và đẩy người dùng ra trang login sẽ che mất lỗi thật.
    throw error
  }
}
