/**
 * Chế độ đang xem: **Cá nhân** hay **Tổ chức** (yêu cầu chủ dự án 2026-07-30).
 *
 * Vì sao cần một công tắc thay vì để hai chế độ sống lẫn nhau: cùng một tài khoản
 * có thể vừa tự chấm công cho mình, vừa là nhân sự (hoặc Chủ) của một tổ chức. Hai
 * vai đó cần **hai bảng điều khiển khác nhau** — và trong tổ chức thì bảng của
 * nhân viên còn khác bảng của Chủ nữa.
 *
 * 🔴 **Lưu ở COOKIE, không localStorage.** Đây là quyết định kiến trúc, không phải
 * sở thích:
 *
 * `localStorage` chỉ đọc được ở client, nên Server Component sẽ phải render bảng
 * mặc định trước rồi client mới sửa lại — người dùng thấy **nháy** một bảng sai,
 * và với chế độ Tổ chức thì bảng sai đó chứa số liệu của người khác. Cookie thì
 * `[locale]/(app)/layout.tsx` đọc được **trước khi** render, nên không có bước
 * hiển thị sai nào.
 *
 * ⚠️ Đây **không** phải dữ liệu bảo mật: nó chỉ chọn giao diện. Quyền vẫn do
 * backend quyết định ở từng endpoint — đổi cookie này bằng tay chỉ đổi được cái
 * dashboard mình thấy, không mở thêm được dữ liệu nào.
 */

export type AppMode = 'personal' | 'org'

/**
 * Mặc định **`personal`**, không phải `org`.
 *
 * Dù chủ dự án nói *"đa số user trên web là ở mode Doanh nghiệp"*, mặc định vẫn
 * phải là cá nhân: một tài khoản mới **chưa thuộc tổ chức nào**, nên mở ra ở chế
 * độ Tổ chức là mở ra một màn rỗng kèm câu "bạn chưa có tổ chức". Người có tổ chức
 * chỉ cần bật một lần — cookie giữ lại sau đó.
 */
export const DEFAULT_MODE: AppMode = 'personal'

/**
 * Tên cookie. Không có tiền tố `__Host-`/`__Secure-`: dev chạy trên HTTP thuần và
 * hai tiền tố đó yêu cầu HTTPS, nên cookie sẽ **bị trình duyệt bỏ im lặng** ở local
 * — kiểu hỏng khó tìm nhất. Cookie này không mang thông tin bí mật (xem trên), nên
 * đánh đổi này không tạo rủi ro.
 */
export const MODE_COOKIE = 'scc_mode'

/**
 * Giá trị lạ → `DEFAULT_MODE`.
 *
 * Cookie do client gửi lên nên `raw` là **dữ liệu không tin được**: có thể rỗng,
 * sai chính tả, hoặc bị sửa tay. Không bao giờ đưa thẳng vào chỗ so sánh chế độ —
 * một chuỗi lạ mà rơi vào nhánh `!== 'personal'` sẽ thành "chế độ tổ chức".
 */
export function parseMode(raw: string | undefined): AppMode {
  return raw === 'personal' || raw === 'org' ? raw : DEFAULT_MODE
}

// ─────────────────────────────────────────────────────────────────────────────
// Ghi nhớ chế độ gần nhất — HAI tầng, cố ý
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Key trong `/user-settings` giữ chế độ gần nhất.
 *
 * ## Vì sao cần tầng thứ hai khi đã có cookie
 *
 * Cookie trả lời được *"đăng nhập lại thì vào thẳng chế độ cũ"* — nó sống 1 năm và
 * `POST /auth/logout` **không** xoá nó (BFF chỉ forward `Set-Cookie` của backend,
 * mà backend xoá cookie session theo tên). Nhưng cookie gắn với **trình duyệt**:
 * mở máy khác, dùng cửa sổ ẩn danh, hay xoá dữ liệu trình duyệt là mất.
 *
 * `/user-settings` gắn với **tài khoản**, nên nó theo người dùng sang mọi thiết bị.
 *
 * ## Vì sao KHÔNG bỏ cookie mà chỉ dùng `/user-settings`
 *
 * Vì nó cần một lượt gọi API **trước khi** render được bảng điều khiển. Cookie đọc
 * được ngay trong `(app)/layout.tsx` mà không chờ ai. Nên: cookie là đường nhanh và
 * là nguồn được đọc thường xuyên; `/user-settings` chỉ được đọc khi **thiếu**
 * cookie (lần đầu trên một thiết bị) — nghĩa là trường hợp thường gặp không tốn
 * thêm lượt gọi nào.
 *
 * ⚠️ **Tầng bền này có thể bị app xoá.** `PUT /user-settings` của web chỉ gửi key nó
 * sửa, nhưng lượt "Sao lưu lên máy chủ" của app ghi đè theo kiểu last-writer-wins
 * (xem `settings/period-actions.ts`), nên một key **chỉ có ở web** như key này có
 * thể bị bỏ khi app sao lưu. Hậu quả nhẹ và có giới hạn: mất tầng bền thì cookie
 * vẫn còn, mất cả hai thì về `DEFAULT_MODE` — không mất dữ liệu công nào.
 *
 * Tiền tố `web_` chính là để nói rõ key này của web, để lần sau ai nhìn danh sách
 * setting không tưởng app cũng đọc nó.
 */
export const MODE_SETTING_KEY = 'web_preferred_mode'

/** Đọc chế độ từ danh sách `/user-settings`; không có thì `DEFAULT_MODE`. */
export function readPreferredMode(settings: { key: string; value: string }[]): AppMode {
  return parseMode(settings.find((s) => s.key === MODE_SETTING_KEY)?.value)
}
