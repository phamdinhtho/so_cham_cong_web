# ADR 004 — Nạp Google Identity Services trên trang đăng nhập

- **Ngày**: 2026-07-29
- **Trạng thái**: Đã chấp nhận
- **Liên quan**: [`../../../specs/social_login/`](../../../specs/social_login/) REQ-10,
  Open Question 6 · [001-tech-stack.md](001-tech-stack.md)

## Bối cảnh

`specs/social_login/` REQ-10 yêu cầu web lấy **ID token Google phía client** rồi gửi lên
`POST /auth/google` (backend tự xác minh chữ ký/`iss`/`exp`/`aud`).

Cách chuẩn duy nhất để lấy ID token trong browser là **Google Identity Services** — một
script Google host tại `https://accounts.google.com/gsi/client`.

Việc này va vào hai nguyên tắc đang có của repo:

1. [001-tech-stack.md](001-tech-stack.md) chốt **không thêm component library / icon
   package**, tinh thần chung là giữ phụ thuộc bên ngoài ở mức tối thiểu.
2. Web hiện **không nạp script bên thứ ba nào**. Đây sẽ là script đầu tiên, và nó nằm trên
   **trang đăng nhập** — trang nhạy cảm nhất.

## Quyết định

**Chấp nhận nạp Google Identity Services, chỉ trên `/login`.**

Kèm 3 ràng buộc:

1. **Nạp lười (lazy), không nạp ở `layout.tsx`.** Script chèn khi `QuickLogin` mount, không
   phải mọi trang. Trang chủ / 3 trang pháp lý / 2 trang kết quả newsletter **không** nạp gì
   của Google.
2. **Idempotent.** `QuickLogin` mount lại (đổi ngôn ngữ, back/forward) **không** được chèn
   thẻ `<script>` thứ hai.
3. **Không dùng One Tap / auto-select.** Chỉ khởi tạo khi người dùng **bấm nút**. One Tap
   hiện hộp thoại Google ngay khi tải trang — đó là gửi tín hiệu tới Google cho **mọi** người
   mở trang đăng nhập, kể cả người chỉ định đăng nhập bằng mật khẩu.

## Vì sao không có phương án khác

| Phương án                                        | Vì sao loại                                                                                                                                                                                   |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tự implement OAuth2 + PKCE bằng `fetch`          | Lấy **ID token** (không phải access token) đúng cách đòi xử lý `nonce`, `state`, và endpoint riêng của Google; tự viết là tự nhận rủi ro ở đúng chỗ không nên tự nhận. Và vẫn phải rời trang. |
| Chỉ cho đăng nhập Google trên app, web thì không | Web đã có 3 nút "sắp ra mắt" nằm trên production. Bỏ hẳn nghĩa là để chúng mờ vô thời hạn.                                                                                                    |
| Redirect-based OAuth như Zalo                    | Làm được, nhưng bắt người dùng rời trang cho một việc mà Google có popup; và vẫn cần client ID public y như vậy — không đổi được đánh đổi nào.                                                |

## Hệ quả phải chấp nhận

### 1. Google nhận request từ người dùng khi họ ở `/login`

Đây là hệ quả không tránh được của việc nạp script từ domain của Google. Do đó:

- Trang **Quyền riêng tư phải nêu việc này** (task `T9` của
  `specs/social_login/tasks.md`) — **trước** khi bật tính năng cho người dùng thật.
- Ràng buộc "nạp lười" ở trên tồn tại để giới hạn phạm vi: chỉ người **mở trang đăng nhập**
  bị ảnh hưởng, không phải mọi người ghé trang chủ.

### 2. `NEXT_PUBLIC_GOOGLE_CLIENT_ID` — biến `NEXT_PUBLIC_` đầu tiên của repo

⚠️ **Đừng suy diễn thành "web được phép public env".** Cụ thể:

| Biến                           | Public?          | Vì sao                                                                                                                                                                                                         |
| ------------------------------ | ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | ✅               | Client ID OAuth **vốn là thông tin công khai** — nó nằm trong mọi request tới Google và Google thiết kế nó để lộ. Bảo mật của luồng này không dựa vào việc giữ kín nó, mà dựa vào backend kiểm `aud` + chữ ký. |
| `API_BASE_URL`                 | ❌               | Cố ý không public (xem [`docs/api-integration.md`](../api-integration.md)): browser không bao giờ gọi backend trực tiếp, mọi thứ qua BFF.                                                                      |
| `ZALO_APP_SECRET`              | ❌ **tuyệt đối** | Là secret thật. Nó **không tồn tại** trong repo web — nằm ở backend, và đó là lý do `specs/social_login/` thêm `POST /auth/zalo/callback` thay vì để web tự đổi `code`.                                        |

⚠️ Client ID _Web_ này phải **khớp** giá trị trong `GOOGLE_OAUTH_CLIENT_IDS` của backend
(backend dùng nó làm `aud`). Lệch nhau thì token bị từ chối với **401 chung**, không phải
lỗi nói rõ "sai client ID" — rất khó đoán ra nguyên nhân.

### 3. CSP (nếu sau này thêm)

`next.config.ts` hiện có header bảo mật nhưng **chưa** có `Content-Security-Policy`. Nếu
thêm CSP sau này, phải cho phép `https://accounts.google.com` trong `script-src` và
`frame-src`, nếu không nút Google im lặng không hoạt động — và triệu chứng sẽ là "bấm không
có gì xảy ra", rất khó lần ra CSP.
