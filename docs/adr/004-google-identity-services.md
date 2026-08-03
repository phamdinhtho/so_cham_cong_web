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

---

## 🔴 Cập nhật 2026-08-03 — ràng buộc 3 bị chính code vi phạm, và FedCM đã làm nó hỏng thật

**Trạng thái: quyết định gốc vẫn đúng, phần implement thì lệch.** Chủ dự án báo lỗi console
`[GSI_LOGGER]: FedCM get() rejects with AbortError: signal is aborted without reason`, và
**nút Google đứng vĩnh viễn ở "Đang đăng nhập…"**, phải tải lại trang.

Đây là **lần đầu có người bấm nút Google thật** — `specs/social_login/tasks.md` lượt 4b ghi
đúng: *"chưa có ai đăng nhập Google thành công một lần nào"*.

### Chỗ lệch

| Ràng buộc 3 của ADR này | Code thật |
|---|---|
| *"**Không dùng One Tap** / auto-select. Chỉ khởi tạo khi người dùng **bấm nút**."* | `src/lib/social-login.ts` gọi **`google.accounts.id.prompt()`** — đó **chính là** API One Tap |

Nửa sau của ràng buộc ("chỉ khi bấm nút") thì code **giữ đúng**: `initialize()` + `prompt()`
chỉ chạy trong `onClick`, không chạy lúc tải trang. Nên hệ quả riêng tư mà ADR này lo — *"gửi
tín hiệu tới Google cho **mọi** người mở trang đăng nhập"* — **không** xảy ra.

Nhưng nửa đầu bị vi phạm, và từ Chrome 117 nó có hậu quả kỹ thuật: **One Tap chạy trên
FedCM**, tức `prompt()` gọi `navigator.credentials.get()` của trình duyệt.

### Vì sao nút treo — cơ chế chính xác

`getGoogleIdToken()` trả về một `Promise` chỉ có **ba** đường thoát, cả ba nằm trong listener
của `prompt()`: `isNotDisplayed()` · `isSkippedMoment()` · `isDismissedMoment()`.

Theo [FedCM migration guide](https://developers.google.com/identity/gsi/web/guides/fedcm-migration)
của Google (đọc 2026-08-03):

| Hàm | Dưới FedCM |
|---|---|
| `isNotDisplayed()` | ⛔ **ngừng hoạt động** |
| `getNotDisplayedReason()` | ⛔ ngừng hoạt động |
| `getSkippedReason()` | ⛔ ngừng hoạt động |
| `isSkippedMoment()` | ✅ còn gọi, nhưng **không còn lý do** |
| `isDismissedMoment()` | ✅ không đổi |

Guide nói thẳng: *"the callback no longer returns any display moment notification"*, và
**không đưa ra hàm thay thế** — chỉ yêu cầu *"remove any code that depends on the display
moment related methods"*.

🔴 **`isNotDisplayed()` là đường thoát DUY NHẤT của ca "hộp thoại không bao giờ hiện".** Khi
FedCM `get()` bị abort/lỗi (chưa đăng nhập Google trong trình duyệt, người dùng tắt quyền
third-party sign-in, origin chưa khai, hoặc request bị abort vì `initialize()` gọi lần hai),
hộp thoại **không hiện** và Google **không gọi callback nào cả**. Promise không settle ⇒
`finally { setPending(null) }` trong `QuickLogin` **không bao giờ chạy** ⇒ nút khoá vĩnh viễn.

⚠️ Chính vì vậy đừng dựa vào docstring hiện có của `getGoogleIdToken()`: nó viết *"Hàm này
resolve khi Google gọi callback hoặc khi Google báo hộp thoại bị đóng/không hiện được"* —
mệnh đề cuối **không còn đúng** kể từ khi FedCM thành bắt buộc.

### Bằng chứng đo được

Tái hiện trên Chromium thật (Playwright, `localhost:3000`, 2026-08-03) — Google tự cảnh báo
đúng hai hàm mà code này dùng:

```
[GSI_LOGGER]: Your client application uses one of the Google One Tap prompt UI status
methods that may stop functioning when FedCM becomes mandatory. … #display_moment and
#skipped_moment
Not signed in with the identity provider.
[GSI_LOGGER]: FedCM get() rejects with NetworkError: Error retrieving a token.
```

⚠️ **Lượt tái hiện đó nút KHÔNG treo** (trở về Idle) vì trình duyệt test **chưa đăng nhập
Google** nên rơi vào `NetworkError` và `isSkippedMoment()` — hàm **còn sống** — vẫn bắn.
Máy chủ dự án thì ra `AbortError`, và ca đó **không** có moment nào bắn.

📌 Ghi lại điều này để lần sau không ai "không tái hiện được" rồi đóng bug: **triệu chứng
phụ thuộc vào FedCM reject bằng lỗi gì**, mà cái đó phụ thuộc trạng thái đăng nhập Google
của trình duyệt. Muốn tái hiện đúng thì phải **đã đăng nhập Google** trong trình duyệt test.

### Hai hướng sửa — ✅ **ĐÃ CHỌN HƯỚNG A** (chủ dự án, 2026-08-03)

| Hướng | Được | Mất |
|---|---|---|
| **A. `google.accounts.id.renderButton()`** — luồng popup, Google officially support | Đúng ràng buộc 3 của ADR này (không phải One Tap) · **không bị ảnh hưởng bởi FedCM** — guide ghi migration cho Button flow là *"optional"* · kết quả tất định, có callback | Google **tự render** nút trong iframe ⇒ nút Google **không còn giống** 2 chip tròn Zalo/Facebook. Đây là đổi giao diện **thấy được** ở `/login`, không phải refactor nội bộ |
| **B. Giữ One Tap, bỏ phụ thuộc 3 hàm deprecated** | Giữ nguyên giao diện | Vẫn ngược ràng buộc 3 · và **Google không cung cấp** hàm thay thế cho display moment, nên "hộp thoại không hiện" **về nguyên tắc không phát hiện được** — chốt an toàn duy nhất là timeout, mà chính ADR/docstring này đã cấm (*"Không đặt timeout rồi báo lỗi"*) |

⚪ **Không xét luồng OAuth code/access-token**: backend đòi **ID token** thật
(`social_identity.verifier.ts` gọi `verifyIdToken({ idToken, audience })`), nên mọi hướng
phải vẫn sinh ID token. Điều này loại `initCodeClient`/`initTokenClient`.

### ✅ Đã làm — hướng A, 2026-08-03 (T20)

Chốt **A**, biến thể **icon vuông 32px** (`type: 'icon'`, `shape: 'square'`, `size: 'medium'`,
`theme: 'outline'`) — giữ hàng 3 ô bằng nhau ở `/login`, thay vì nút chữ nhật *"Sign in with
Google"* vốn phải xếp lại cả bố cục.

`getGoogleIdToken()` **đã xoá**, thay bằng `mountGoogleButton(parent, onCredential, locale)`.
`QuickLogin` giờ dành một `<div>` cho Google render nút vào; hai nút Zalo/Facebook không đổi.

🔴 **Chỗ dễ hiểu sai nhất của bản sửa này — đọc trước khi "cải tiến" nó.** Cái chữa được bug
**không phải** là tìm được một tín hiệu huỷ tốt hơn. Không có tín hiệu nào cả:

- `error_callback` **không có** trong bảng `IdConfiguration` của tài liệu chính thức
  (kiểm 2026-08-03) — nên **không** dựa vào nó;
- `click_listener` thì **có thật** trong `GsiButtonConfiguration`, và **chính nó là cái bẫy**:
  dùng nó để bật "đang đăng nhập…" lúc bấm sẽ dựng lại **nguyên vẹn** cái bug này.

Cái chữa được bug là **bỏ hẳn nhu cầu có tín hiệu đó**: cú bấm giờ thuộc về nút của Google,
nên **không có cờ nào được bật lúc bấm** ⇒ người dùng đóng popup thì không có gì phải tắt.
`QuickLogin` chỉ bật cờ **sau khi ID token đã về**, lúc đó mọi đường ra đều tất định
(thành công / lỗi HTTP). Đổi lại: trong lúc popup mở, giao diện đứng ở Idle — cố ý, vì popup
của Google **chính là** phản hồi thị giác và nó nằm đè lên trang.

📌 Ràng buộc 3 của ADR này giờ được **type ép**, không chỉ là lời văn: `prompt()` đã bị bỏ
khỏi `interface GoogleIdentityApi`, nên quay lại One Tap thì phải sửa type trước.

⚪ `use_fedcm_for_button` **không đặt** — để mặc định của Google. Bản sửa này đúng dù cờ đó
bật hay tắt, vì nó không chờ tín hiệu nào từ phía Google khi người dùng huỷ.

⛔ **Chưa verify được bằng mắt, và sẽ không verify được trên máy này.**
`NEXT_PUBLIC_GOOGLE_CLIENT_ID` đang rỗng ⇒ `googleReady` = false ⇒ `renderButton` **không hề
chạy**, ô Google vẫn là nút "sắp ra mắt" cũ. `typecheck`/`build`/`lint`/`test` xanh **không**
nói gì về việc nút Google trông ra sao. Ca đó nằm ở `specs/social_login/` **T17**.

### Cập nhật 2026-08-04 — overlay trong suốt: trả lại giao diện chip, giữ nguyên tính chất chống treo

Đánh đổi *"nút Google không còn giống 2 chip"* của Hướng A **đã được giải**, sau khi chủ dự
án dùng thật và báo hai điều: nút Google do Google vẽ **hơi xấu** so với 2 chip, và **vùng
bấm chỉ là hình vuông ~32px giữa ô** trong khi 2 ô kia bấm được cả ô 48px.

Cách giải — **overlay**: lớp nhìn là chip + `GoogleMark` SVG của ta (y hệt Zalo/Facebook),
còn nút thật của Google render qua `renderButton` như cũ nhưng bị phóng to `scale(6)` và đặt
`opacity: 0.001` phủ kín cả ô (`.googleHit` trong `QuickLogin.module.css`). Bấm bất kỳ đâu
trong ô = bấm vào nút thật trong iframe của Google.

**Vì sao điều này KHÔNG mở lại bug T20**: tính chất chống treo của Hướng A chưa bao giờ nằm
ở việc nút *trông* như của Google — nó nằm ở chỗ **cú bấm xảy ra bên trong iframe của
Google**, nên không có cờ nào của ta được bật lúc bấm. Overlay giữ nguyên điều đó: ta chỉ
đổi *ai vẽ pixel*, không đổi *ai nhận cú bấm*. `prompt()` vẫn bị type chặn.

Ba chi tiết giữ cho nó không thành bẫy mới:

- **Sự kiện trong iframe không nổi bọt ra ngoài** — nên `onClick` trên ô cha *chỉ* chạy khi
  nút thật vắng mặt (script bị chặn, origin chưa khai...). `QuickLogin` dùng đúng tính chất
  đó làm lưới đỡ: ô-trông-bấm-được-mà-chết sẽ hiện thông báo thay vì im lặng.
- **`:focus-within` trên ô** thay focus ring cho nút vô hình — không có nó, Tab dừng ở một
  control không thấy được.
- **`size: 'large'` (40px) là đầu vào của `scale(6)`** — đổi size phải tính lại hệ số,
  đừng đổi một mình.

⚪ Ghi chú "chưa verify được bằng mắt" ở trên **hết hiệu lực từ 2026-08-04**:
`NEXT_PUBLIC_GOOGLE_CLIENT_ID` đã đặt, origin đã khai đủ ở Google Cloud Console (bài học
kèm theo: với localhost phải khai **cả hai** `http://localhost` VÀ `http://localhost:3000`
— thiếu bản không-port là `gsi/button` trả 403 "origin not allowed" dù danh sách trông đủ),
và nút đã hiện + đăng nhập được trên máy chủ dự án.
