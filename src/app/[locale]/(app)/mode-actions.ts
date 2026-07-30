'use server'

import { cookies } from 'next/headers'
import { revalidatePath } from 'next/cache'
import { apiFetch } from '@/lib/api'
import { MODE_COOKIE, MODE_SETTING_KEY, parseMode, type AppMode } from '@/lib/mode'

/**
 * Đổi chế độ **Cá nhân ⇄ Tổ chức** (yêu cầu chủ dự án 2026-07-30).
 *
 * Là Server Action chứ không phải `document.cookie` ở client vì cookie này phải
 * đọc được **phía server** khi render — xem lý do trong `src/lib/mode.ts`. Ghi từ
 * client rồi mong server thấy ngay ở cùng lượt điều hướng là một cuộc đua.
 */
export async function setAppMode(mode: AppMode): Promise<void> {
  const store = await cookies()
  const next = parseMode(mode)

  store.set(MODE_COOKIE, next, {
    // `httpOnly: false` CÓ CHỦ ĐÍCH — khác mọi cookie khác của app này.
    //
    // Đây là lựa chọn giao diện, không phải bí mật (không đổi được quyền: backend
    // quyết định ở từng endpoint). Để client đọc được nghĩa là sau này thêm một
    // tương tác chỉ-client nào cần biết chế độ thì không phải dựng thêm đường dẫn
    // dữ liệu. Nhưng cũng vì thế: **đừng bao giờ** đặt thêm gì có tính bảo mật vào
    // cookie này.
    httpOnly: false,
    sameSite: 'lax',
    // Chỉ bật `secure` khi chạy production: bật ở dev (HTTP thuần) sẽ khiến trình
    // duyệt **bỏ cookie im lặng** — công tắc bấm không có tác dụng và không có lỗi
    // nào để lần theo.
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    // 1 năm. Đây là sở thích, không phải phiên đăng nhập — hết hạn cùng session sẽ
    // khiến người dùng phải bật lại chế độ Tổ chức mỗi lần đăng nhập, mà theo chủ
    // dự án thì đó là chế độ **đa số** người dùng web ở trong.
    maxAge: 60 * 60 * 24 * 365,
  })

  /*
   * Tầng bền thứ hai: ghi vào `/user-settings` để chế độ theo **tài khoản**, không
   * chỉ theo trình duyệt — mở máy khác hay xoá cookie vẫn vào thẳng đúng chế độ.
   *
   * 🔴 `try/catch` và **cố tình bỏ qua lỗi**: cookie ở trên đã ghi xong, nên công
   * tắc đã có tác dụng. Để một lỗi mạng ở bước ghi-nhớ-lâu-dài làm cả hành động
   * "đổi chế độ" báo lỗi là biến một tiện ích thành điểm hỏng — người dùng thấy
   * "lỗi" trong khi màn hình vừa đổi đúng như họ muốn.
   *
   * Đánh đổi được ghi rõ: lỗi ở đây nghĩa là thiết bị **khác** sẽ không biết chế độ
   * mới. Thiết bị này thì vẫn đúng, và lần bấm sau sẽ thử ghi lại.
   */
  try {
    // Chỉ gửi đúng key của mình — `PUT /user-settings` gộp theo key, nên gửi kèm
    // key khác là ghi đè giá trị người dùng không hề chạm tới.
    await apiFetch('/user-settings', {
      method: 'PUT',
      body: { items: [{ key: MODE_SETTING_KEY, value: next }] },
    })
  } catch {
    // Cố ý im lặng — xem lý do ở trên.
  }

  /*
   * Revalidate cả 2 trang bị ảnh hưởng, không chỉ `/overview`:
   * - `/overview` đổi hẳn bảng điều khiển theo chế độ.
   * - `/org` không đổi nội dung, nhưng `AccountMenu` (nằm trong layout dùng chung)
   *   phải hiện đúng chế độ đang bật ở **mọi** trang.
   *
   * Dùng khuôn route `/[locale]/...` — `revalidatePath('/overview')` khớp **không**
   * route nào vì mọi trang đều nằm dưới `[locale]`, và nó thất bại **im lặng**.
   */
  revalidatePath('/[locale]/overview', 'page')
  revalidatePath('/[locale]/org', 'page')
}
