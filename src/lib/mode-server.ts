import { cookies } from 'next/headers'
import { cache } from 'react'
import { apiFetch } from './api'
import type { UserSetting } from './models'
import { MODE_COOKIE, parseMode, readPreferredMode, type AppMode } from './mode'

/**
 * Giải quyết chế độ **Cá nhân / Tổ chức** cho một lượt render.
 *
 * File riêng, tách khỏi `src/lib/mode.ts`: file kia là **thuần** (chỉ kiểu dữ liệu
 * + hàm không phụ thuộc môi trường) nên Client Component import được. File này
 * dùng `next/headers`, tức **chỉ chạy phía server** — gộp chung sẽ làm mọi lời
 * import từ client vỡ lúc build.
 *
 * 🔴 **`cache()` là phần bắt buộc, không phải tối ưu.**
 *
 * Hàm này được gọi ở **hai** nơi trong cùng một lượt render: `(app)/layout.tsx`
 * (để menu Tài khoản hiện đúng chế độ) và `(app)/overview/page.tsx` (để chọn bảng
 * điều khiển). Không có `cache()` thì trường hợp thiếu cookie sẽ gọi
 * `/user-settings` **hai lần** — và tệ hơn, hai lời gọi có thể trả về khác nhau nếu
 * người dùng vừa đổi, khiến khung app và nội dung nói hai điều khác nhau **trong
 * cùng một trang**.
 *
 * `cache()` chỉ dùng chung trong **một** request, không phải cache giữa các request
 * — nên không có chuyện chế độ của người này rò sang người khác.
 */
export const resolveAppMode = cache(async (): Promise<AppMode> => {
  const raw = (await cookies()).get(MODE_COOKIE)?.value

  // Có cookie là xong — đọc được ngay, không chờ mạng. Đây là đường đi của gần như
  // mọi lượt tải trang.
  if (raw !== undefined) return parseMode(raw)

  /*
   * Không có cookie: lần đầu trên thiết bị này (hoặc vừa xoá dữ liệu trình duyệt).
   * Lấy chế độ đã ghi nhớ theo **tài khoản** để "đăng nhập là vào thẳng" vẫn đúng
   * trên máy mới, không chỉ trên máy cũ.
   */
  try {
    return readPreferredMode(await apiFetch<UserSetting[]>('/user-settings'))
  } catch {
    // Không đọc được sở thích thì dùng mặc định. Đây không phải lý do để chặn app —
    // hậu quả tối đa là người dùng phải bấm công tắc một lần.
    return parseMode(undefined)
  }
})
