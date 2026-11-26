import { ApiError, WEB_ERROR_CODE } from './api-types'

/**
 * Đổi lỗi từ backend thành 1 key trong namespace `errors` của
 * `src/messages/{vi,en}.json`.
 *
 * Dùng được ở CẢ server và client (không import `next/headers`) vì cùng 1
 * lỗi có thể tới từ 2 đường khác nhau:
 * - Server Component/Action → `ApiError` do `src/lib/api.ts` ném ra.
 * - Client Component → `AxiosError` từ `src/lib/http.ts`, body lỗi nằm ở
 *   `error.response.data` dạng `ApiFailure`.
 *
 * KHÔNG hiển thị `error.message`/`display_message` của backend cho người
 * dùng: chúng là text kỹ thuật, chỉ có 1 ngôn ngữ, và một số message tiết lộ
 * chi tiết nội bộ. Luôn đi qua hàm này rồi `t(key)`.
 */

/**
 * Mọi code có copy riêng trong `messages.errors`. Code không nằm ở đây →
 * `unknown` (vẫn hiện được gì đó cho người dùng, thay vì key rỗng).
 *
 * Nguồn: `so_cham_cong_backend/src/shared/exceptions/error_codes.ts` (nhóm
 * Auth/User/OTP/Validation/Generic **+ ORG_\*** **+ 2 mã `WORKPLACE_*` của ma trận
 * đơn giá** — còn bỏ các nhóm web chưa gọi tới: ACC_DEL_*, PAYMENT_*, AGENT_*,
 * PRODUCT_*) + các code `WEB_*` do `src/lib/api.ts` và Server Action tự sinh.
 *
 * 📌 Câu "bỏ nhóm `WORKPLACE_*`" đúng cho tới 2026-07-31. O2 là feature **đầu tiên**
 * web chạm nhóm đó — nên nếu bạn đang thêm mã và thấy một nhóm bị liệt là "chưa gọi
 * tới", hãy kiểm lại thay vì tin: danh sách này mục theo đúng nhịp feature mới.
 *
 * 📌 `ORG_*` vào đây ngày 2026-07-30 cùng màn `/org`. Trước đó chúng bị xếp là
 * "ngoài phạm vi MVP" — không còn đúng: chế độ Doanh nghiệp là phần **quan trọng
 * nhất** của bản web (chủ dự án), nên 8 mã đó là lỗi người dùng gặp thường xuyên
 * nhất ở đây, không phải lỗi hiếm.
 */
const KNOWN_ERROR_CODES: ReadonlySet<string> = new Set([
  // Auth
  'AUTH_001', // sai định danh hoặc mật khẩu (KHÔNG nói rõ cái nào — xem auth CLAUDE.md rule 4)
  'AUTH_002', // token không hợp lệ
  'AUTH_003', // token hết hạn
  'AUTH_004', // tài khoản bị khoá
  'AUTH_005', // chưa đăng nhập
  'AUTH_006', // không đủ quyền
  'AUTH_007', // rate limit
  /*
   * Duyệt đăng nhập qua app — `../../../specs/login_approval_via_app/design.api.md`.
   *
   * 🔴 Sáu mã này phải có ở **cả hai** nơi: Set này **và** `errors.<MÃ>` ở
   * `messages/{vi,en}.json`. `npm run check:messages` **không bắt được** cái thiếu:
   * kiểm 5 chỉ soát khoá `t('...')` dạng hằng, còn lớp lỗi gọi
   * `tErrors(apiErrorMessageKey(error))` — khoá **động**.
   *
   * Bằng chứng đang sống trong repo: `WEB_ORG_REASON_REQUIRED` **có** copy ở
   * `vi.json` và **được 3 Server Action trả về**, nhưng **không** có trong Set này ⇒
   * người dùng thấy câu chung chung `errors.unknown` thay vì câu đã viết sẵn.
   * Lệnh kiểm tay ở mục "Kiểm chứng" của `design.web.md`.
   */
  'AUTH_010', // yêu cầu duyệt không còn / không phải của mình (404)
  'AUTH_011', // hết hạn (409) — đường gỡ là TẠO LẠI, khác hẳn AUTH_002/003
  'AUTH_012', // chủ tài khoản bấm "Không phải tôi" (409)
  'AUTH_013', // claim khi còn pending (409)
  'AUTH_014', // đã dùng để cấp phiên rồi (409)
  'AUTH_015', // cooldown gửi lại mã email (429) — KHÔNG gộp với AUTH_007
  // Đăng nhập bằng quét mã QR (`specs/login_approval_via_app/` đợt QR)
  'AUTH_016', // mã QR không tồn tại / sai poll_secret / không phải của người quét (404)
  'AUTH_017', // mã QR hết hạn (409)
  'AUTH_018', // chủ tài khoản bấm "Không phải tôi" (409) — KHÔNG gộp với AUTH_017
  'AUTH_019', // claim khi mã chưa được xác nhận (409)
  'AUTH_020', // mã đã dùng, hoặc tài khoản khác đã quét trước (409)
  'AUTH_021', // công tắc khẩn cấp QR_LOGIN_MODE=off (403)
  // User
  'USER_001', // không tìm thấy tài khoản (dùng ở forgot-password)
  'USER_002', // trùng số điện thoại
  'USER_003', // trùng email
  'USER_004', // trùng tên đăng nhập
  'USER_005', // tài khoản bị khoá
  'USER_006', // mật khẩu không khớp
  // OTP
  'OTP_001', // OTP sai
  'OTP_002', // OTP hết hạn
  // Contact (specs/contact — form liên hệ công khai)
  // ⚠️ `CONTACT_001` (hết hạn mức theo email) có copy riêng ở đây để dùng được
  // từ mọi chỗ, NHƯNG `ContactForm` vẫn xử lý cả nó và `AUTH_007` TẠI CHỖ với
  // copy của namespace `contact`: `AUTH_007` là mã rate-limit dùng chung và copy
  // của nó trong `errors` mang nghĩa "đăng nhập sai quá nhiều lần" — hiển thị câu
  // đó cho người vừa gửi form liên hệ là sai hoàn toàn ngữ cảnh.
  'CONTACT_001',
  'CONTACT_002',
  // Newsletter (specs/newsletter — đăng ký nhận tin công khai)
  // ⚠️ 2 trang kết quả vẫn xử lý 2 mã này TẠI CHỖ với copy của namespace
  // `newsletter`: câu ở `errors` là câu chung ("không tìm thấy"), không nói được
  // "link xác nhận đã dùng rồi, đăng ký lại ở đây" — mà đó mới là thứ người dùng
  // cần. Copy ở đây là đường lùi cho chỗ nào khác gặp 2 mã này.
  'NEWSLETTER_001',
  'NEWSLETTER_002',
  // Social login (specs/social_login) — nhà cung cấp chưa được cấu hình ở backend.
  // ⚠️ `QuickLogin` xử lý 2 mã này TẠI CHỖ và **không** hiển thị copy như một lỗi: chúng
  // nghĩa là "chưa bật", nên nút chuyển về trạng thái "sắp ra mắt" (REQ-12.1). Copy ở đây
  // là đường lùi cho chỗ nào khác gọi 2 endpoint đó mà chưa xử lý riêng.
  'SOCIAL_001',
  'SOCIAL_002',
  // Validation
  'VALIDATION_001',
  'VALIDATION_002',
  // Generic
  'COMMON_001', // không tìm thấy
  'COMMON_002', // trùng dữ liệu
  'COMMON_003', // lỗi máy chủ
  // Web-side (src/lib/api.ts)
  WEB_ERROR_CODE.NETWORK,
  WEB_ERROR_CODE.MALFORMED,
  WEB_ERROR_CODE.MISCONFIGURED,
  // Do Server Action tự kiểm (P10) — phải đăng ký ở đây, nếu không
  // `errorMessageKeyForCode` sẽ trả `unknown` và người dùng thấy "lỗi không rõ"
  // cho một lỗi hoàn toàn rõ.
  WEB_ERROR_CODE.INVALID_PAY_PERIOD,
  WEB_ERROR_CODE.INVALID_GOAL,
  // Tổ chức (O1 + specs/organization_foundation) — 8 mã của backend.
  // ⚠️ `ORG_004`/`ORG_005` là 403 phân quyền, KHÔNG phải lỗi người dùng gõ sai:
  // copy của chúng phải nói "cần quyền Chủ tổ chức", không phải "thử lại".
  'ORG_001', // tài khoản đã thuộc một tổ chức
  'ORG_002', // mã mời không hợp lệ
  'ORG_003', // mời đang bị tắt
  'ORG_004', // không phải Chủ tổ chức
  'ORG_005', // không phải Quản lý trở lên
  'ORG_006', // không tìm thấy nhân sự / lời mời
  'ORG_007', // không được sửa Chủ tổ chức
  'ORG_008', // lời mời hết hạn
  // 🔴 ORG_009 KHÁC HẲN ORG_004: "vai trò này không bao giờ được xem tiền", không phải
  // "bạn thiếu quyền Owner". Dùng chung một mã sẽ bảo Quản lý đi xin một quyền mà theo
  // thiết kế họ sẽ không bao giờ được cấp (chốt 2026-07-30). Agent Track C3 chỉ ra.
  'ORG_009',
  /*
   * 🆕 O5b — khoá sổ (`specs/org_period_lock/` W2). **Loại thứ BA**, sau `ORG_004`/
   * `ORG_005` (403 phân quyền) và `ORG_009` (vai trò không bao giờ thấy tiền).
   *
   * 🔴 `ORG_010` phải ra một câu **hoàn toàn khác** hai loại kia: chúng nói *"bạn không
   * có quyền"*, còn đây là *"kỳ đã chốt sổ"* — và **cùng người đó, cùng vai đó sẽ ghi
   * được sau khi mở khoá**. Dùng chung câu chữ là chỉ người dùng đi xin một quyền họ đã
   * có, trong khi việc cần làm là mở khoá kỳ.
   *
   * 📌 Cả hai là **409** (xung đột trạng thái), không phải 403 — nên đừng xếp chúng vào
   * nhánh xử lý 403 nào ở tầng gọi.
   */
  'ORG_010', // ghi vào kỳ đã chốt sổ
  'ORG_011', // chốt sổ một kỳ đã chốt rồi
  /*
   * 🆕 O23 — chấm giờ vào–ra (`specs/clock_in_out/` W2). Ba mã 409 đầu là xung
   * đột TRẠNG THÁI (cùng loại `ORG_010`, không phải thiếu quyền).
   *
   * 📌 `ORG_013` có copy generic ở đây làm LƯỚI ĐỠ; `OrgClockCard` xử lý nó
   * TẠI CHỖ với copy của namespace `orgClock` để in được khung giờ từ
   * `details` (K7) — cùng khuôn `ContactForm` xử lý `AUTH_007` tại chỗ.
   */
  'ORG_012', // đang có ca mở — tan ca trước đã
  'ORG_013', // mốc vào ngoài khung giờ + policy chặn
  /*
   * O9 phần sau — chốt trả lương (specs/org_payroll_settlement/, 2026-09-01).
   * ORG_042 = 409 đã đánh dấu rồi (xung đột TRẠNG THÁI, cùng loại ORG_011);
   * ORG_043 = 404 dấu không còn; ORG_044 = 400 không tính được thực nhận —
   * copy phải chỉ HÀNH ĐỘNG TIẾP THEO (sửa dữ liệu công), không nói mã lỗi.
   */
  'ORG_042', // đã đánh dấu trả trong kỳ
  'ORG_043', // dấu đã trả không còn (vừa bị bỏ ở nơi khác)
  'ORG_044', // không tính được thực nhận — sửa dữ liệu công trước
  /*
   * O7 mở rộng — đổi ca (specs/org_shift_swap/, 2026-09-01). Copy nghiệp vụ,
   * không nói "swap/claim": ORG_045 = 409 partial unique (ca đang có người
   * nhường); ORG_046 = 400 đề nghị vừa đổi trạng thái (bấm chậm hơn người
   * khác — bảo xem lại danh sách); ORG_047 = 400 ngày của ca đã qua.
   */
  'ORG_045', // ca này đang có người nhường rồi
  'ORG_046', // đề nghị vừa đổi trạng thái — tải lại danh sách
  'ORG_047', // ngày của ca đã qua
  /*
   * deletion_data_lifecycle (2026-09-04) — vòng đời dữ liệu khi xoá.
   *
   * 🔴 `ACC_DEL_006` là mã `ACC_DEL_*` **đầu tiên** web chạm tới, nên câu "còn bỏ
   * nhóm ACC_DEL_*" ở docblock trên đã hết đúng — đúng như cảnh báo ngay dưới nó.
   *
   * 🔴 `ACC_DEL_002` và `ACC_DEL_006` **không được gộp**: cùng là "không xoá được
   * vì còn dính tổ chức", nhưng đường gỡ khác hẳn — Chủ phải chuyển quyền hoặc
   * xoá tổ chức (Chủ **không tự rời được**); thành viên thường chỉ cần rời. Một
   * mã chung là hiển thị sai hướng dẫn cho một trong hai.
   */
  'ACC_DEL_002', // đang là Chủ tổ chức — chuyển quyền hoặc xoá tổ chức trước
  'ACC_DEL_006', // còn là thành viên — rời tổ chức trước (details.organizations)
  'ORG_048', // nhân sự này đã nghỉ việc rồi
  'ORG_049', // liên kết tải gói xuất đã hết hạn
  'ORG_050', // nhân sự đang nghỉ — không chấm công/xếp ca được
  'ORG_051', // đổi ngày chốt khi kỳ hiện tại đã có phiếu đã trả (F-046 chính sách B)
  'ORG_052', // ngày lễ trùng một ngày đã có (org_work_calendar)
  'ORG_053', // bảng tra chưa có năm này — tự thêm tay (org_work_calendar)
  'ORG_054', // ca không thuộc doanh nghiệp / đã lưu trữ (org_branches)
  /*
   * 🔴 **ORG_056→065 có câu tiếng Việt trong `messages` nhưng KHÔNG được đăng ký ở đây**
   * cho tới 2026-09-11 — nên `errorMessageKeyForCode` trả `unknown` và người dùng đọc
   * *"Đã có lỗi xảy ra"* cho mười lỗi đã viết sẵn câu giải thích.
   *
   * Kiểu hỏng này **im lặng tuyệt đối**: `check:messages` soát chiều ngược lại (khoá có
   * được dùng không), `typecheck`/`build`/`lint` không biết gì, và câu dự phòng vẫn là
   * một câu hợp lệ. Thứ bắt được nó là một ca Playwright khẳng định **đúng câu chữ**
   * xuất hiện trên màn — `e2e/org-qr.spec.ts` ca ORG_062.
   *
   * 📌 Thêm mã mới vào `messages/{vi,en}.json` thì phải thêm **cả** vào danh sách này.
   */
  'ORG_056', // trùng tên hoặc trùng số điện thoại trong tổ chức (team_management)
  'ORG_057', // nhân sự chưa có tài khoản — mời trước rồi mới nâng vai
  'ORG_058', // còn ngày chấm công trùng chưa quyết định (gộp nhân sự)
  'ORG_059', // không gộp được hai nhân sự này
  'ORG_060', // kỳ lương liên quan đã khoá sổ / đã chốt trả
  /*
   * 🆕 org_qr_clock + org_operating_mode đợt 2. `ORG_061` là mã **duy nhất** trong nhóm
   * mà `OrgQrDisplay` tự dựng câu riêng (có số mét thật) — câu ở đây là đường lùi.
   */
  'ORG_061', // đứng ngoài bán kính điểm chấm công — chưa hiện được mã
  'ORG_062', // điểm chấm công chưa khai toạ độ
  'ORG_063', // bật mã cố định khi điểm chấm công chưa khai toạ độ
  'ORG_064', // tắt cả ba cách ghi công
  'ORG_065', // tổ chức đang tắt chấm công hộ
  'ORG_014', // ca đã mở quá 16 giờ — nhờ quản lý điền giờ ra
  'ORG_015', // không có ca đang mở
  // org_entry_approval — duyệt công. Cùng họ 409 trạng thái với ORG_010..015.
  'ORG_016', // duyệt/từ chối một bản ghi đã được xử lý rồi
  'ORG_017', // chốt sổ khi kỳ còn bản ghi chờ duyệt (details.pending_count)
  // org_qr_clock — copy của WEB nói thẳng "quét trên ứng dụng di động":
  // web không có camera flow (REQ-5), câu chung chung sẽ làm người ta đi tìm
  // một nút quét không tồn tại trên trang này.
  'ORG_018', // ca yêu cầu quét QR — thiếu hoặc sai mã
  // org_shift_schedule — xếp trùng đúng (người, ca, ngày). Cùng họ 409.
  'ORG_019',
  // org_gps_clock (O6a) — ca đòi vị trí: thiếu toạ độ / tổ chức chưa khai điểm.
  'ORG_022',
  // org_kiosk (O24) — mã thiết bị / PIN.
  'ORG_023',
  'ORG_024',
  // vòng 2 — suất ca mở: mở trùng (ca, ngày) · suất đã đủ người.
  'ORG_020',
  'ORG_021',
  // lỗi CLIENT của form số chỗ (chặn trước khi gửi) — không phải mã backend.
  'WEB_SHIFT_CAPACITY_INVALID',
  // lỗi CLIENT: chưa chọn loại công. Tách khỏi mã trên 18/09 — gộp chung thì tổ
  // chức chưa có loại công nào lại bị báo "số chỗ sai", lạc hẳn đề.
  'WEB_SHIFT_WORK_TYPE_REQUIRED',
  // O7 vòng 3 — buổi ca trùng (ca, ngày, chi nhánh) · mã QR của ca đã kết thúc ·
  // lỗi CLIENT: bật lặp mà chưa chọn thứ nào.
  'ORG_066',
  'ORG_067',
  'WEB_SHIFT_REPEAT_NO_DAY',
  // O7 vòng 4 — giờ riêng của buổi ca: Chủ đang tắt quyền của Quản lý ·
  // lỗi CLIENT: điền một trong hai ô giờ.
  'ORG_068',
  'WEB_SHIFT_HOURS_PAIR',
  // org_operating_mode REQ-20 — nền tảng tạm ngừng gắn thêm tài khoản vào tổ chức.
  'ORG_069',
  /*
   * 🆕 O21 — báo sai bản ghi công. Cùng họ **409 trạng thái** với `ORG_010`, không
   * phải thiếu quyền: `ORG_025` nghĩa là *"bạn đã báo rồi, chờ đã"* và `ORG_026`
   * nghĩa là *"người khác vừa xử xong"* — cả hai đều **không** phải lời mời đi xin
   * quyền, nên copy phải nói ra việc cần làm tiếp (chờ / tải lại).
   */
  'ORG_025', // đã có báo sai đang chờ cho cùng (người, ngày)
  'ORG_026', // xử lý một báo sai đã đóng
  /*
   * 🆕 O8 — đơn nghỉ phép. Cùng họ 409 trạng thái. `ORG_028` là mã **duy nhất**
   * trong nhóm này mà copy phải nói ra một CON SỐ (số ngày còn lại) — câu chung
   * chung ở đây buộc người dùng thử-và-sai để tìm ra họ xin được mấy ngày.
   */
  'ORG_027', // khoảng ngày trùng một đơn nghỉ khác
  'ORG_028', // vượt quỹ phép năm (details.remaining)
  'ORG_029', // duyệt/từ chối một đơn đã xử lý
  /*
   * 🆕 O29 — vòng đời tổ chức (`specs/org_lifecycle/` T29). Phân loại theo đúng
   * bảng của `design.web.md`:
   * - `ORG_030` là lỗi người dùng GÕ — `OrgPanel` hiện nó **tại chỗ dưới ô nhập**
   *   (khuôn `ContactForm`/`OrgClockCard`); copy ở đây là đường lùi.
   * - `ORG_031/032/034/035/036` là xung đột trạng thái (409/404) — máy khác vừa
   *   xử lý trước; copy phải nói việc cần làm tiếp (xem banner / tải lại).
   * - `ORG_033` là 403 nhưng câu phải nêu **2 lối ra** (chuyển quyền / xóa tổ
   *   chức) — cùng luật REQ-2.1, không phải một câu "không được" trần.
   */
  'ORG_030', // tên tổ chức gõ lại không khớp
  'ORG_031', // đã có yêu cầu xóa đang chờ
  'ORG_032', // huỷ khi không có yêu cầu xóa nào
  'ORG_033', // Owner không rời được tổ chức
  'ORG_034', // đã có lời đề nghị chuyển quyền đang chờ
  'ORG_035', // chấp nhận/từ chối/thu hồi khi không có lời đề nghị
  'ORG_036', // lời đề nghị chuyển quyền quá 7 ngày
  /*
   * 🔴 `ORG_037` (tổ chức đã hết ân hạn, bị xóa thật) KHÔNG phải lỗi — nó là một
   * trạng thái mới. Đường xử lý CHÍNH là `requireSession` bắt nó và `redirect()`
   * về `/org` (`OrgOnboarding`) — T30. Copy ở đây chỉ là đường lùi cho Server
   * Action trả `errorCode` về client (không redirect được từ `ActionResult`).
   */
  'ORG_037', // tổ chức đã bị xóa (hết ân hạn 30 ngày)
  /*
   * 🆕 rbac_tenant — một tài khoản thuộc nhiều công ty (`specs/rbac_tenant/` T16).
   * Cả hai đều nói về **ngữ cảnh công ty** của request, không phải về vai trò:
   * - `ORG_040` (400): header `X-Organization-Id` sai định dạng. 🔴 Nghĩa đã
   *   HẸP LẠI khi implement backend — KHÔNG còn là "bạn thuộc nhiều công ty, hãy
   *   chọn": trường hợp đó backend tự chọn công ty tạo sớm nhất, không báo lỗi
   *   nữa (design.api.md § Changelog 2026-08-13). Copy phải nói "ngữ cảnh không
   *   hợp lệ", đừng bảo người dùng đi chọn công ty — họ sẽ chọn và vẫn hỏng.
   * - `ORG_041` (403): công ty đang chọn không còn là của mình (vừa bị gỡ khỏi
   *   công ty đó, hoặc cookie chỉ sang công ty người khác). Copy phải chỉ ra
   *   việc cần làm: chọn lại công ty trong menu Tài khoản.
   */
  /*
   * 🆕 O12 — phạm vi nhân sự (`specs/org_teams/`). Hai mã **không** cùng loại:
   * - `ORG_038` là lỗi người dùng gặp thật (gán phạm vi cho Chủ/Kế toán). Copy phải
   *   nói **vì sao** — hai vai đó luôn xem được toàn bộ — chứ không chỉ "không hợp lệ".
   * - `ORG_039` gần như chỉ xảy ra do lỗi lập trình (client gửi công trình của tổ
   *   chức khác); copy generic là đủ.
   *
   * 🔴 `ORG_006` (đã có) là chỗ dễ làm hỏng REQ-3.1 nhất — xem `orgMemberNotFoundKey`.
   */
  'ORG_038', // gán phạm vi cho vai không phải Quản lý
  'ORG_039', // công trình không thuộc tổ chức này
  'ORG_040', // ngữ cảnh công ty không hợp lệ
  'ORG_041', // không phải thành viên công ty đang chọn
  // O2 là feature ĐẦU TIÊN web chạm nhóm WORKPLACE_* — trước đó cả nhóm bị xếp là
  // "web chưa gọi tới". Hai mã này là hai tình huống ĐUA GHI thật giữa 2 Owner sửa
  // cùng một ô của ma trận đơn giá; không đăng ký thì người dùng thấy "lỗi không rõ".
  'WORKPLACE_004', // đơn giá riêng không còn (người kia vừa xoá)
  'WORKPLACE_005', // cặp này đã có đơn giá (người kia vừa tạo)
  // 🆕 O12 — công trình cấp tổ chức (`specs/org_workplaces/` W3). Khác 2 mã trên: đây
  // KHÔNG phải đua ghi mà là hai tình huống người dùng gặp **thường xuyên**.
  'WORKPLACE_001', // công trình không tồn tại HOẶC thuộc tổ chức khác — backend cố ý
  //                  gộp một mã: tách ra là dựng lại đúng cái rò rỉ mà 404-thay-403 chặn
  'WORKPLACE_002', // trùng tên trong tổ chức (không phân biệt hoa/thường)
  // Do Server Action của `/org` tự kiểm — cùng lý do như 2 mã P10 ở trên.
  WEB_ERROR_CODE.ORG_NAME_REQUIRED,
  WEB_ERROR_CODE.ORG_CODE_TOO_SHORT,
  WEB_ERROR_CODE.ORG_USE_TRANSFER,
  WEB_ERROR_CODE.ORG_LEFT_BEFORE_JOINED,
  WEB_ERROR_CODE.ORG_PERIOD_INVALID,
  WEB_ERROR_CODE.ORG_SALARY_BASE_REQUIRED,
  WEB_ERROR_CODE.ORG_HOURLY_RATE_REQUIRED,
  WEB_ERROR_CODE.ORG_ABSENCE_REASON_REQUIRED,
  WEB_ERROR_CODE.ORG_UNLOCK_REASON_REQUIRED,
  WEB_ERROR_CODE.CLIPBOARD_BLOCKED,
])

/** Key dùng khi code không nhận diện được — phải tồn tại trong messages. */
export const UNKNOWN_ERROR_KEY = 'unknown'

/**
 * Trích `error.code` từ 1 lỗi bất kỳ. Trả `null` nếu không phải lỗi có shape
 * của backend (vd. `TypeError` do bug code, không nên hiện như lỗi nghiệp vụ).
 */
export function apiErrorCode(error: unknown): string | null {
  if (error instanceof ApiError) return error.code

  // AxiosError: body ApiFailure nằm ở response.data. Duck-type thay vì import
  // axios — file này cũng chạy phía server, không cần kéo axios vào đó.
  if (typeof error === 'object' && error !== null && 'response' in error) {
    const data = (error as { response?: { data?: unknown } }).response?.data
    if (
      typeof data === 'object' &&
      data !== null &&
      'error' in data &&
      typeof (data as { error?: unknown }).error === 'object' &&
      (data as { error: object | null }).error !== null
    ) {
      const code = (data as { error: { code?: unknown } }).error.code
      if (typeof code === 'string') return code
    }
  }

  return null
}

/**
 * Key i18n từ 1 code đã biết sẵn dạng string.
 *
 * Cần riêng hàm này vì Server Action không ném lỗi qua ranh giới server/client
 * được (xem `(app)/work-types/actions.ts`) — nó trả về `errorCode` dạng string,
 * không phải `ApiError`. Truyền `{ code }` vào `apiErrorMessageKey()` sẽ KHÔNG
 * khớp (hàm đó chỉ hiểu `ApiError` và `AxiosError`) và luôn rơi vào `unknown`.
 */
export function errorMessageKeyForCode(code: string | null | undefined): string {
  if (code && KNOWN_ERROR_CODES.has(code)) return code
  return UNKNOWN_ERROR_KEY
}

/**
 * Key i18n để hiển thị cho người dùng, từ 1 lỗi đã bắt được. Luôn trả về 1 key
 * có thật trong `messages.errors` — nơi gọi chỉ cần
 * `t(apiErrorMessageKey(err))`.
 */
export function apiErrorMessageKey(error: unknown): string {
  return errorMessageKeyForCode(apiErrorCode(error))
}

/**
 * Key copy cho **404 `ORG_006`** — O12 REQ-3.1, và đây là chỗ web dễ làm hỏng nhất.
 *
 * 🔴 Backend **cố ý** trả 404 `ORG_006` ("không tìm thấy nhân sự") thay vì 403, để
 * **không tiết lộ** rằng nhân sự đó tồn tại nhưng ngoài phạm vi. Nếu web hiện thẳng câu
 * *"không thuộc công trình bạn phụ trách"* cho mọi người xem, nó **nói lại đúng cái điều
 * backend vừa giấu** — người xem toàn tổ chức sẽ suy ra được là có người ở đó.
 *
 * Giải: câu đó chỉ hiện khi người xem **đang bị giới hạn phạm vi** (`hasLimitedScope`).
 * Lúc đó chính họ đã biết mình bị giới hạn, nên câu này không tiết lộ gì thêm.
 */
export function orgMemberNotFoundKey(viewerHasLimitedScope: boolean): string {
  return viewerHasLimitedScope ? 'ORG_006_SCOPED' : 'ORG_006'
}
