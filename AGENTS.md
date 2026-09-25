# Sổ Chấm Công — Web

Web front-end của "Sổ Chấm Công", repo độc lập trong workspace 4-repo (xem
`../CLAUDE.md` + `../docs/workspace.md`). Hai giai đoạn:

- **Giai đoạn 1 — xong**: trang chủ (`/`) + 3 trang pháp lý (`/privacy`,
  `/terms`, `/delete-account`) — hoàn toàn prerender (`● SSG` cả 2 locale),
  không gọi backend.
- **Giai đoạn 2 — code xong, chờ verify thủ công**: web app cá nhân (đăng
  nhập + tự chấm công, mirror "Cá nhân" của app Flutter, gọi
  `so_cham_cong_backend`). Spec: [`../specs/personal_web_app/`](../specs/personal_web_app/)
  — **19/20 task xong**, chỉ còn `T20` = verify thủ công cần chủ dự án tự
  chạy (rate limit theo IP, đăng ký tài khoản mới xem icon 5 loại công mặc
  định, light + dark, vi + en). Đã có: 7 route BFF `/bff/auth/*`, 4 trang
  auth, **4** trang `(app)` (`/entries`, `/work-types`, `/stats`,
  `/advance-deductions`).
- **Giai đoạn 2b — xong 2026-07-30**: **tạm ứng & khoản trừ + Thực nhận**
  (`../specs/advance_deduction/` nhóm `[web]`, T20-T27). Trước đó `/stats`
  chỉ hiện **thu nhập gộp** — tức web trả lời được "tôi làm bao nhiêu công"
  nhưng không trả lời được "chủ còn nợ tôi bao nhiêu", đúng cái gap mà
  v2.0.0 của app tồn tại để lấp. Backend **không đổi gì**, endpoint
  `/advance-deductions` đã có từ 27/07.
- **Giai đoạn 3 — đã bắt đầu 2026-07-30**: chế độ **Doanh nghiệp**. Chủ dự án:
  _"mode Doanh Nghiệp là phần quan trọng nhất, đa số user trên web là ở mode này
  vì mode cá nhân thì user thích bản mobile hơn."_ Nên đây **không** phải phần
  phụ thêm sau cá nhân — nó là mục đích chính của bản web.

  Đã có: **một** màn `/org` (`OrgPanel` + `OrgOnboarding`) gộp onboarding, dải số
  nhân sự, cảnh báo, bảng nhân sự với mọi thao tác ngay trên dòng, mời người, và
  cài đặt tổ chức. Backend: 12 endpoint org trên `develop` + 6 endpoint mới ở
  `../specs/organization_foundation/`.

  🔴 **CỜ `orgV2Enabled()` / `ORG_V2_ENDPOINTS` ĐÃ BỊ XOÁ HẲN — 2026-08-03**
  (quyết định chủ dự án: *"cho phép bật hoàn toàn luôn"*). Đừng đi tìm nó, và đừng
  dựng lại một cờ thứ hai cùng loại mà không hỏi.

  Trước đó **8 thứ** nằm sau cờ: vai trò Kế toán · sửa cài đặt tổ chức · chuyển quyền
  Owner · mốc vào làm/nghỉ việc · hồ sơ nhân sự · O12 công trình · O13 kỳ lương tổ
  chức · O17 lương tháng. Giờ web gọi thẳng cả 8.

  ⚠️ **Hệ quả phải biết, vì nó không có gì báo:** cờ đó không nói về nhánh của web
  (`develop` vs `main`) — nó trả lời *"**backend đang chạy** đã deploy nhóm endpoint đó
  chưa?"*. CI của backend chỉ deploy từ **`main`**. Nên từ giờ:

  | Endpoint | Backend chưa deploy ⇒ |
  |---|---|
  | `PATCH /organizations`, `transfer-ownership`, `members/:id/dates`, `members/:id/salary`, `/member-absences`, `/period-locks` | **404 thô** thay vì câu *"chưa có trên phiên bản đang chạy"* (mã `WEB_ORG_V2_REQUIRED` đã xoá cùng cờ) |
  | `GET /organizations/members/:id` | `/org/[memberId]` ra **404** thay vì một câu giải thích |
  | `GET /workplaces?scope=org` | 🔴 **`200 OK` kèm công trình CÁ NHÂN của người gọi** — hỏng **im lặng**, nguy hiểm nhất trong bảng này |
  | `members/:id/dates` chưa có | mốc ngày hiện *"Chưa đặt"* thay vì ẩn mục ⇒ `org_member_profile` REQ-2.1 **mất hiệu lực** (đánh đổi đã chấp nhận) |

  ⚠️ **Bản trước ghi "5 thứ" và "repo này KHÔNG có hai nhánh" — SAI CẢ HAI, sửa
  2026-08-03.** Chỗ sai thứ hai nặng hơn, vì nó mô tả sai **mức rủi ro** của repo này:

  | Bản cũ ghi | Thực tế (kiểm bằng git + xác nhận với chủ dự án 2026-08-03) |
  |---|---|
  | *"repo này **không** [có hai nhánh]"* | Có **`develop`** và **`main`**; HEAD làm việc ở `develop` |
  | *"mọi thứ ship ở đây là **lên production ngay**"* | **Không.** Vercel **Production Branch = `main`**; commit lên `develop` **không** ra production, phải qua một PR `develop → main` |

  🔀 **SỬA 2026-09-05 (quyết định 5.12)**: HEAD làm việc giờ ở **`main`** (`develop` sau 25
  commit, 0 đi trước) — hàng *"HEAD làm việc ở `develop`"* ở trên là lịch sử. Vì Vercel
  Production Branch = `main`: **commit** lên `main` chưa deploy gì, **push** `origin/main` mới
  deploy — push là quyết định của chủ dự án, và theo 5.13 web phải lên **trước** backend
  (trang `/org-export` phải có sẵn khi email gói xuất bắt đầu trỏ tới).

  Hệ quả: repo này **an toàn hơn** bản mô tả cũ, không phải nguy hiểm hơn. Có một cửa
  thật giữa `develop` và production. Đừng đọc câu cũ rồi tự dựng thêm rào.

  📌 **`main` hiện KHÔNG có nội dung riêng nào** (kiểm 2026-08-03): tree của `main`
  **giống byte-for-byte** commit `501da24` trên `develop`, và `develop` đi trước nó 35
  commit. Hai commit `main` "đi trước" chỉ là **bong bóng merge của PR**, không mang thay
  đổi file. Nên `git rev-list --count develop..main = 2` **không** nghĩa là có gì phải
  merge về — đã suýt merge oan một lần vì đọc con số đó mà không kiểm nội dung. Kiểm bằng
  `git diff develop..main --stat`, đừng tin bộ đếm commit.

  ⚪ Backend thì **thật sự** có 4 nhánh (`develop`, `main`, `v2`, `feat/advance-deduction-api`),
  nhưng `v2` **đã merge vào `develop`** ngày 2026-07-31 — nên "endpoint chỉ có trên `v2`"
  không còn là lý do để một endpoint vắng mặt. Lý do thật hiện nay là **đã deploy chưa**.

  ⚠️ **Bản trước ghi "6 thứ" và liệt cả "nhật ký hoạt động" vào đây — SAI, sửa
  2026-07-31.** `entry_audit_log.controller.ts` nằm trên **`develop`** (commit
  `ba0f91d`, `git branch --contains` xác nhận), và nó expose đủ **3** route đọc:
  `GET /entry-audit-logs` · `/export` · `/entry/:entry_id`.

  Hệ quả của chỗ sai này không nhỏ: nó làm màn đọc nhật ký trông như **bị chặn** bởi
  nhánh backend, trong khi thật ra nó chỉ **chưa ai làm**. Và từ 2026-07-31 nhật ký
  đã có **dữ liệu thật** (đường ghi tổ chức gọi `record()`), nên nó là việc **làm
  được ngay**.

  🔴 ~~**Chưa có**: bảng công tổ chức~~ → **ĐÃ CÓ từ 2026-07-31**
  (`../specs/org_entries/`, nhóm `[api]` 13/13 + `[web]` 5/6).

  Bản trước ghi _"`entries` còn **chưa có `organization_id`**"_ — **sai cả hai mệnh
  đề**: cột đó có từ migration `20260730000004`, và `?scope=org` giờ chạy trên cả 4
  endpoint `/entries` (smoke thật: 43 pass / 0 fail trên UAT).

  Đã có thêm: **bảng công người × ngày** ở `/overview` (`OrgTimesheetMatrix`) ·
  **danh sách công của chính nhân sự** (`OrgMyEntriesList`) · **nhập nhân sự hàng
  loạt** ở `/org` (`OrgBulkImport`, O15) · **phiếu công cấp tổ chức** ở `/slip`
  (`OrgSlipSection`, O19) · logic ma trận ở `lib/org-timesheet.ts`.

  📌 **`/slip` giờ rẽ theo chế độ**, giống `/overview` và `/settings` — không có route
  `/org-slip` riêng. Với người dùng chỉ có **một** thứ gọi là "phiếu công". Nhánh tổ
  chức dùng lại `components/WorkSlip.tsx`.

  ⚠️ **Bản trước ghi "4 con số cố ý vắng mặt" — nay chỉ còn 1.** `đã ứng`/`khoản trừ`/
  `thực nhận` **đã lên phiếu từ 2026-08-01** (O9). Chỉ `ngày nghỉ` còn vắng, vì P7 là
  khái niệm **cá nhân** và chưa có bản tổ chức. Nguyên tắc thì không đổi: vắng field →
  `WorkSlip` **không render dòng**; đừng "sửa" bằng cách truyền `0`, đó là in một con số
  sai lên chứng từ hai bên sắp ký.

  🔴 **Tạm ứng & khoản trừ cấp tổ chức (O9) — XONG 2026-08-01**
  (`../specs/org_advance_deduction/`, api 11/11 + web 10/11): `/reconcile` rẽ theo chế
  độ (`OrgReconcile` + `OrgAdvanceForm`), và `netIncomeFrom()` trong `lib/stats.ts` là
  **nguồn duy nhất** của phép thực nhận — `/reconcile` và `/slip` gọi cùng một hàm, nếu
  không thì hai màn ra hai con số cho cùng một người.

  ⚠️ **Ghi tiền: Chủ + Kế toán. Quản lý KHÔNG thấy tiền ở bất kỳ trạng thái nào** —
  `ROLES_THAT_SEE_MONEY` phía backend cố ý vắng `MANAGER`. Web phải dùng
  `canSeeMoney(role)`, **không** `?? 0`: với Quản lý key **biến mất khỏi object**, và
  `0` là một giá trị tiền hợp lệ.

  🔴 **Kỳ của `/slip` và `/reconcile` phải khớp nhau — cả hai nhận `?anchor=`.**
  Bản O19 viết `parseAnchor(undefined)` cho nhánh tổ chức của `/slip`, tức **khoá cứng
  vào tháng đang chạy**: sang mùng 1 là không in được phiếu của tháng vừa xong, đúng lúc
  cần nhất vì đối soát luôn diễn ra **sau** khi kỳ đã đóng. Sửa 2026-08-01. Thêm link
  nào phát ra từ tờ phiếu thì **phải mang `anchor` theo**, nếu không người dùng đang xem
  tháng 7 bấm một nút rồi âm thầm nhảy về tháng 8 mà không có gì báo.

  ⚠️ **Ba điều dễ sai khi sờ vào bảng công** — đọc trước khi sửa:

  1. ✅ ~~**Kỳ hiển thị là THÁNG DƯƠNG LỊCH**~~ → **ĐÃ ĐỔI 2026-08-01, O13 xong**
     (`../specs/org_pay_period/`, api 6/6 + web 11/12). Kỳ giờ theo
     **`organization.pay_period_end_day`** — `0` = tháng dương lịch, `1..28` = ngày chốt.
     Đọc qua `orgPayPeriodEndDay(membership)`, **không** viết lại hằng `0`.

     Lý do cũ vẫn đúng và vẫn phải nhớ: **đừng** dùng `pay_period_end_day` của P10 cho
     màn tổ chức — đó là cài đặt **của từng người dùng**, hai Quản lý cùng tổ chức sẽ
     thấy hai bảng khác nhau. Thứ đã đổi là giờ có một giá trị **cấp tổ chức** để dùng thay.

  2. **Ba** lời gọi API, không phải hai: `/entries?scope=org` · `/work-types?scope=org`
     · **`/workplace-rates?scope=org`** (đơn giá riêng theo người). Thiếu cái thứ ba là
     **sai số tiền**.
  3. **Đừng viết `?? 0` cho trường tiền** — với Quản lý thì key **biến mất khỏi
     object**, và `0` là **đơn giá hợp lệ** (làm không lương). Dùng `canSeeMoney(role)`.

  🔴 **`/entries` giờ RẼ THEO CHẾ ĐỘ — chấm công đội đã có (2026-07-31)**
  (`../specs/org_attendance_entry/`, api 9/9 + web 8/9). Trước đó web **chỉ đọc** được
  bản ghi công tổ chức: chủ doanh nghiệp xem được bảng công, in được phiếu công, mà
  **không nhập được công**.

  Kéo theo hai thứ:
  - `PersonalScopeNotice` **đã rút khỏi `/entries`** — dải băng đó tồn tại chỉ vì route
    này chưa có bản tổ chức. Còn dùng ở `/reconcile`.
  - **Nhật ký O11 không còn rỗng**: `create_org`/`update_org`/`delete_org` ghi nhật ký
    **trong cùng transaction**. Nhật ký lỗi ⇒ chấm công **rollback theo** — cố ý, theo
    contract của `record()` (_"nhật ký âm thầm có lỗ còn tệ hơn không ghi"_).

  ⚠️ **Chủ tổ chức sửa/xoá bản ghi công BẮT BUỘC nhập lý do**; Quản lý thì không. Bất
  đối xứng này **cố ý** (`entry_audit_log` REQ-2.1) — đừng "sửa cho đối xứng". Web phải
  chặn **trước** khi gửi, không để người dùng nhận 400.

  🔴 **Nhật ký hoạt động (O11) ĐÃ XONG cả sinh và đọc (2026-07-31)**
  (`../specs/org_activity_log/`, api 5/5 + web 9/10) — route `/activity` +
  `OrgEntryHistory` ngay tại hàng bản ghi ở `/entries` + xuất CSV.

  ⚠️ **`/activity` CỐ Ý không có trên nav** (`lib/nav.ts` giữ 5 mục): nhật ký là bề mặt
  **tra cứu khi tranh chấp**, không phải việc hằng ngày. Đường vào là link ở `/overview`.
  Nếu người dùng nói _"không biết xem ở đâu"_ thì lời giải là **link nổi hơn**, không phải
  mục nav thứ 6.

  ⚠️ **Nhân sự CŨNG đọc được nhật ký** — phạm vi tự siết còn dòng về chính họ. Đối chiếu
  đời thực: bảng chấm công dán tường cho thợ **quét mắt một cột** là thấy hết vết gạch xoá
  của mình. Nhưng **đơn giá và lý do của người khác thì không** — `reason` là chữ tự do
  nên nó **lộ nhiều hơn** tờ giấy (bảng tường chỉ có ô tick).

  🔴 **Mô hình lương tháng cố định (O17) — XONG 2026-08-02**
  (`../specs/org_monthly_salary/`, api 8/8 + web 14/15). Mỗi nhân sự chọn 1 trong 2 mô
  hình: **khoán** (mặc định, không đổi gì) hoặc **lương tháng cố định**.

  🔴 **Hai mô hình chạy NGƯỢC CHIỀU — đừng ép vào một công thức.** Với nhóm khoán, một
  ngày không có bản ghi nghĩa là _"không làm, không tiền"_. Với nhóm lương tháng, nó
  nghĩa là _"chưa ai xác nhận gì"_ — nên ngày vắng phải được **đánh dấu tường minh**
  (bảng `member_absences`), không suy ra. Suy ra thì hôm bật tính năng, mọi kế toán và
  bảo vệ **mất sạch lương**, và số `0` trông y hệt một số đã tính đúng.

  ⚠️ **Công thức chỉ tồn tại ở MỘT hàm**: `monthlySalaryIncome()` trong `lib/stats.ts`.
  Đó là **điều kiện** để giữ phép tính ở web (Open Question 3 của O17) — khi O5 cần tổng
  quỹ lương ở server, thứ phải port là _một hàm_.

  ⚠️ **Người chuyển từ khoán sang lương tháng vẫn giữ bản ghi công cũ** — `/reconcile`
  và `/slip` **loại** bản ghi của nhóm lương tháng khỏi phép tính tiền. Cộng cả hai là
  **trả lương hai lần**, và không có gì kêu vì cả hai con số đều đúng theo công thức của nó.

  📌 4 endpoint mới của O17 từng **nằm sau cờ** `orgV2Enabled()` (cờ đã xoá 2026-08-03).

  🔴 **Công trình / địa điểm cấp tổ chức (O12) — XONG 2026-08-02**
  (`../specs/org_workplaces/`, api 8/8 + web 10/11): danh mục ở `/settings`
  (`OrgWorkplaceManager`) · ô chọn khi chấm công ở `/entries` · bộ lọc bảng công ở
  `/overview`. Logic thuần ở `lib/org-workplaces.ts`.

  ⚠️ **Vai trò ở đây NGƯỢC với mọi khối tổ chức trước nó**: đọc = **mọi vai, kể cả Quản
  lý**; ghi = **chỉ Chủ**. Tên công trình **không phải trường tiền**, và Quản lý là người
  cần nó nhiều nhất khi chấm công. Đừng "dọn cho gọn" bằng `canSeeMoney(role)` — sẽ **ẩn
  oan** cả khối khỏi đúng người dùng nó, và backend vẫn trả 200 nên không có gì kêu.

  🔴 **Xoá rẽ hai nhánh do SERVER quyết, client không đoán được**: còn bản ghi công hoặc
  khoản tạm ứng trỏ tới ⇒ **lưu trữ**; không còn ⇒ **xoá hẳn**. Câu thông báo phải đọc cờ
  `archived` trong response — đoán ở đây là nói sai với người đang đối soát.

  ⚠️ **Ô chọn công trình cần dữ liệu đi qua BA tầng**: `entries/page.tsx` (lời gọi thứ
  **năm**, sau cờ) → `OrgDayEntries` → `OrgEntryRowForm`. Prop `workplaces` có default
  `[]` nên đứt tầng nào cũng **không** làm `typecheck`/`lint`/`test` đỏ — ô chọn chỉ im
  lặng biến mất. Đã đứt một lần thật, sửa 2026-08-02. Và hàng đang sửa **phải** nhận
  `workplace_id: entry.workplace_id`, thiếu nó là lần Lưu kế tiếp ghi `null` đè lên.

  📌 O12 từng đặt **4** endpoint sau cờ `orgV2Enabled()` (đã xoá) — `GET`/`POST /workplaces?scope=org`
  và `PUT`/`DELETE /workplaces/:id?scope=org`. (Backend A5 nhận `scope` trên **5** route;
  web chưa dùng `GET /workplaces/:id`.)

  🔴 **Xuất bảng công tổ chức (O5a) — XONG 2026-08-03**
  (`../specs/org_timesheet_export/`, web 9/9, **không endpoint mới**):
  `bff/export/timesheet-csv/route.ts` + nút ở `OrgTimesheetMatrix`.

  ⚠️ **Route này TỰ KIỂM QUYỀN và trả 403 — đừng chép ghi chú của `activity-csv`.** Ở đó
  backend có endpoint xuất enforce `ROLES_THAT_CAN_EXPORT` sẵn; ở đây **không có**, vì file
  được **ghép từ 6 endpoint đọc thường mà Quản lý đọc được hợp lệ**. Không tự chặn nghĩa là
  bảng công rò qua URL gõ tay. Đã có ca smoke giữ.

  🔴 **Và nó sửa một lỗi đang chạy trên `/overview`**: `<tfoot>` của ma trận in thẳng
  `matrix.totals`, tức **đã gồm nhóm lương tháng** — Σ hàng ≠ dòng tổng, và tổng thu nhập
  **cộng trùng** với `monthlySalaryIncome()`. Sửa bằng tuỳ chọn
  `excludeFromTotalsMemberIds` của `buildTimesheetMatrix`, nên màn hình và CSV **không thể
  lệch nhau**. `org-timesheet.ts` giờ có test (18 ca) — trước đó **0**.

  🔴 **Khoá sổ kỳ lương (O5b) — XONG 2026-08-03** (`../specs/org_period_lock/`, api 14/14 +
  web 9/10, còn W10 = verify thủ công của chủ dự án). Backend có **4 endpoint mới**
  `/period-locks` + guard `assert_period_not_locked` trên **11 đường ghi** của 3 module.
  Web: `lib/org-period-lock.ts` · `OrgPeriodLockPanel` + `OrgPeriodLockActions` ở
  `/overview` · Server Actions `overview/period-lock-actions.ts`.

  ⚠️ **`ORG_010` là loại lỗi THỨ BA, đừng gộp với `ORG_004`/`ORG_005`.** Hai mã kia là
  *"bạn không có quyền"*; `ORG_010` là *"kỳ đã chốt sổ"* và là **409** (xung đột trạng
  thái) — **cùng người đó, cùng vai đó sẽ ghi được sau khi mở khoá**. Dùng chung câu chữ là
  chỉ người dùng đi xin một quyền họ đã có.

  🔴 **Kỳ đã chốt ⇒ cột `Tổng công`/`Thu nhập` đọc từ ẢNH CHỤP, nhưng ô từng ngày vẫn là số
  tính lại.** Ảnh chụp chỉ có tổng theo người (chụp 31 ô × N người là nhân đôi cả bảng
  công). Nên khi đơn giá đổi sau lúc chốt thì **Σ ô ngày có thể ≠ cột tổng** trên cùng một
  bảng — đó là lý do dải cảnh báo lệch (`snapshotDrift`) là **bắt buộc**, không phải trang
  trí. Và `snapshotDrift` **so cả `null`**: `null` một bên với `0` bên kia là *"lúc chốt
  không tính được, giờ ra 0"* — đúng ca cần cảnh báo nhất.

  ⚠️ **`<tfoot>` của ma trận CỐ Ý vẫn là số tính lại** kể cả khi đã chốt: nó là tổng của
  **nhóm khoán** (loại nhóm lương tháng để không cộng trùng với `monthlySalaryIncome()`),
  còn ảnh chụp gồm **cả hai** mô hình. "Sửa cho nhất quán" sẽ lặng lẽ đổi **nghĩa** dòng tổng.

  ⚠️ **`/entries` dùng `isDateLocked`, `/reconcile` dùng `isPeriodLocked`** — không đổi chỗ.
  `/entries` xem theo **ngày** và phải đọc khoá của **kỳ chứa ngày đó**
  (`?anchor=${date}`), không phải kỳ đang chạy: mở `/entries?date=` của tháng trước là
  chuyện bình thường.

  📌 **`monthlySalaryIncome()` giờ có BẢN THỨ HAI ở backend**
  (`period_lock/period_lock.salary.ts`) — REQ-1.4 cần công thức đó ở server để chụp số, và
  nhóm lương tháng không có bản ghi công nên không suy ra được. **Không compiler nào bắt
  được chỗ lệch**; thứ duy nhất giữ chúng khớp là **cùng bộ ca test**. Sửa một bên phải sửa
  bên kia trong cùng một lượt.

  **Còn lại thật sự chưa có**: duyệt công theo lô (O3 Phase 2) · tick cả đội một lượt ·
  **bảng công ký được (O14)** — spec đủ 3 gate, 0/10 (`../specs/org_signable_timesheet/`) ·
  **hồ sơ nhân sự (O1)** — spec đủ 3 gate, 0/10 (`../specs/org_member_profile/`).

  📌 **Xuất PNG thì web sẽ KHÔNG làm** — cần thư viện canvas ⇒ đổi ADR 001. Web dùng
  `@media print` → in ra PDF bằng chính trình duyệt; gạch đầu dòng PNG của O14 được thoả
  mãn ở **bản mobile** (`work_slip_service.dart`).

Mọi thay đổi gọi API mới/đổi contract phải qua `../specs/<feature>/` ở root
(xuyên repo web+backend), không code thẳng. Xem "Specs-Driven Workflow" ở
dưới.

## Tech stack

- Next.js 16.2.12, App Router, React 19, TypeScript (biên dịch bằng
  TypeScript 6.x — Next 16 chưa hỗ trợ compiler API của TS 7, xem
  [docs/adr/001-tech-stack.md](docs/adr/001-tech-stack.md))
- Styling: **CSS Modules** + `src/app/globals.css` cho design token (biến
  CSS `--brand`, `--bg`, ... khớp `so_cham_cong_design_system`) —
  **không Tailwind, không component library**. Icon tự vẽ SVG
  (`src/components/icons.tsx`), không cài icon package.
- Song ngữ vi/en: **next-intl**, route-based nhưng locale mặc định (`vi`)
  không có prefix (`localePrefix: 'as-needed'`, `src/i18n/routing.ts`) —
  `/privacy` (vi) và `/en/privacy` (en). Nội dung ở
  `src/messages/{vi,en}.json`, đọc qua `useTranslations`/`getTranslations`
  — **không còn component `<T>`** (đã xoá, xem
  [docs/adr/003-i18n-next-intl.md](docs/adr/003-i18n-next-intl.md) cho lý
  do đảo quyết định "không route-based" ban đầu). Theme sáng/tối riêng
  biệt, không qua next-intl: `data-theme` attribute + `prefers-color-scheme`,
  lưu `localStorage`, áp dụng bằng script inline trong `<head>`
  (`src/lib/prefs.ts` → `PREFS_SCRIPT`) chạy trước paint đầu tiên.
- Redux Toolkit (`src/lib/redux/`), Axios (`src/lib/http.ts`, chỉ cho
  Client Component gọi `/bff/auth/*`), React Hook Form, TanStack Query
  (`src/lib/query-client.ts` + `src/app/providers.tsx`) — cài đặt chủ động
  trước khi có consumer thật, xem
  [docs/adr/002-redux-axios-rhf-query.md](docs/adr/002-redux-axios-rhf-query.md)
  và [docs/state.md](docs/state.md) trước khi thêm slice/query/form đầu
  tiên.
- ESLint (flat config, `eslint-config-next`) + Prettier đã cấu hình —
  `npm run lint`/`npm run format`.

## Cấu trúc thư mục

```text
src/
├── app/
│   ├── [locale]/     # App Router — 1 route = 1 folder dưới đây, page.tsx (+ layout.tsx — root layout thật, có <html lang={locale}>)
│   ├── globals.css   # design token, base style — không gắn locale
│   ├── icon.svg      # favicon, nằm ngoài [locale] (metadata file, không phải route)
│   └── providers.tsx # Redux Provider + QueryClientProvider
├── i18n/             # routing.ts (locale/prefix), navigation.ts (Link/router locale-aware), request.ts (getRequestConfig)
├── messages/         # vi.json + en.json — NGUỒN DUY NHẤT của mọi text hiển thị
├── components/       # Component dùng chung ≥2 route — file phẳng, PascalCase.tsx cạnh PascalCase.module.css
├── lib/              # Thuần TS: prefs.ts (theme), nav.ts, http.ts (axios), query-client.ts, redux/
├── styles/           # CSS Modules dùng chung ≥2 route (doc.module.css, home.module.css)
└── proxy.ts          # middleware (đổi tên từ middleware.ts theo convention Next 16) — làm mới phiên (lib/session-refresh.ts) rồi tới next-intl locale routing
public/               # Static asset phục vụ nguyên trạng qua domain root (assets/img/logo.png, robots.txt)
```

Xem [docs/architecture.md](docs/architecture.md) cho route tree + data flow,
[docs/conventions.md](docs/conventions.md) cho pattern component/CSS Module.

## Commands

```bash
npm run dev         # next dev, Turbopack, mặc định http://localhost:3000
npm run build        # next build — chạy trước khi coi 1 thay đổi là xong
npm run start         # next start, serve bản build production
npm run typecheck     # tsc --noEmit
npm run lint          # eslint .
npm test              # vitest run — hàm thuần src/lib/, ~1,5s, KHÔNG cần server (chỉ *.test.ts)
npm run test:watch    # vitest
npm run test:e2e      # playwright — 10 ca trình duyệt thật, ~60s, CẦN web :3000 + backend :3002
npm run format        # prettier --write . — ⚠️ TOÀN REPO, xem Rule 5
npm run format:check  # prettier --check . (dùng ở CI nếu có sau này)
```

**Test runner: có từ 2026-08-02** — Vitest, phạm vi **chỉ hàm thuần trong
`src/lib/`** ([docs/adr/005-vitest-unit-tests.md](docs/adr/005-vitest-unit-tests.md)).
Không test được component: phần lớn là **React Server Component**, RTL không
render được async RSC.

📌 **4 danh sách vai trò trong `src/lib/org.ts` giờ được test khoá lại**
(`org.test.ts`) — đối chiếu tay với `organization.permission.ts` của backend, khớp
100% ngày 02/08. Sửa một danh sách mà không sửa test là **đỏ ngay**, nhưng test
**không** biết backend đổi — chỗ hở đó chỉ smoke HTTP thật lấp được.

⚠️ **`npm test` KHÔNG đóng được task verify thủ công nào** (`W6`, `W9`–`W12`,
`W15`, `T20`) — chúng kiểm bố cục · tràn chữ · `@media print` · sáng/tối, cần
trình duyệt thật. **Bốn** lớp kiểm và ranh giới giữa chúng:
[docs/testing.md](docs/testing.md).

🆕 **Playwright có từ 2026-09-11** (`e2e/`, `npm run test:e2e`) — thêm vì đợt 2 của
`org_qr_clock` sinh ra nhóm hành vi sống trong `navigator.geolocation` và trong một
vòng `setTimeout`, thứ mà cả vitest lẫn `smoke-org-pages.mjs` (tải HTML nhưng **không
chạy JavaScript**) đều mù. Nó bắt được ngay 3 lỗi im lặng — xem `docs/testing.md`.

⛔ Nó **chưa** đóng được các task verify thủ công ở trên (chưa có ca screenshot), và có
một danh sách việc **chỉ máy thật** làm được (quét hai thiết bị, mã ở chế độ tối, GPS
trôi, HTTPS thật) — cũng ở `docs/testing.md`.

## Rules

1. Không thêm Tailwind/component library/icon package mà không đổi quyết
   định này ở [docs/adr/001-tech-stack.md](docs/adr/001-tech-stack.md) trước
   — xem ADR để biết lý do đã chọn CSS Modules + icon tự vẽ.
2. Text hiển thị cho người dùng lấy qua `useTranslations`/`getTranslations`
   từ `src/messages/{vi,en}.json` — không hardcode chuỗi vi/en trong JSX,
   không viết `{locale === 'vi' ? a : b}` tay. Component **async** (dùng
   `getTranslations`) không được gọi `useTranslations` (lỗi ngay lúc
   build, xem [docs/adr/003-i18n-next-intl.md](docs/adr/003-i18n-next-intl.md)).
   Link nội bộ dùng `Link`/`useRouter`/`usePathname` từ `@/i18n/navigation`,
   **không phải** `next/link`/`next/navigation` — bản `next/*` không tự
   thêm/giữ prefix locale.
3. Icon mới thêm vào `src/components/icons.tsx` theo pattern `Svg` sẵn có
   (viewBox 24x24, stroke, dùng class `.icon` global) — không import icon
   package.
4. Component dùng ≥2 route → `src/components/`; dùng ở đúng 1 route →
   colocate ngay trong `src/app/<route>/` (xem
   [docs/conventions.md](docs/conventions.md)). Không tạo file rồi để trống
   "phòng khi cần sau".
5. Trước khi coi 1 đổi là xong: `npm run typecheck && npm run build &&
npm run lint && npm test` phải sạch — Next 16 chạy typecheck riêng trong
   `next build`, không chỉ dựa vào `tsc --noEmit`.

   🔴 **Đừng chạy `npm run format` để dọn file mình vừa sửa.** Repo **chưa**
   prettier-clean — chạy một lần ngày 02/08 đã sửa **25 file không liên quan**
   (`OrgDayEntries.tsx` 117 dòng, `entries-csv/route.ts` 35 dòng…) và phải
   `git checkout` hoàn lại. Dùng `npx prettier --write <đường dẫn cụ thể>`.
   Dọn cả repo thì làm ở **một commit riêng**.

6. Header bảo mật (`X-Content-Type-Options`, `X-Frame-Options`, ...) khai
   báo ở `next.config.ts` — không xoá khi sửa config, đây là kế thừa từ
   `vercel.json` qua migrate sang Next.

   ⚠️ **Sửa 2026-08-03: `vercel.json` CHƯA bị xoá** (bản trước ghi "đã xoá"). Nó vẫn
   tồn tại ở gốc repo, nhưng giờ chỉ còn `{ "$schema", "framework": "nextjs" }` —
   **không còn khai header nào**, nên phần "kế thừa" vẫn đúng. Đừng đi tìm một file
   không tồn tại, và cũng đừng tưởng nó còn cấu hình gì.

   📌 **Env var cho bản deploy KHÔNG nằm trong `vercel.json`** — chúng ở Vercel
   dashboard. Muốn bật một cờ chỉ cho `develop` thì đặt env var **scope Preview** và
   để **Production trống**; `.env.local` chỉ ảnh hưởng máy của bạn.
7. Page/`generateMetadata` mới trong `src/app/[locale]/` phải theo đúng
   pattern đã dùng ở cả 4 trang hiện có: `async function`, nhận
   `params: Promise<{locale: string}>`, `await params`, gọi
   `setRequestLocale(locale)` trước, rồi `await getTranslations({locale,
namespace})` — không dùng `useTranslations` (hook đồng bộ) trong
   component async, không bỏ qua `setRequestLocale`. Giữ
   `export const dynamic = 'error'` ở đầu mỗi page — nếu thiếu 1 bước
   trên, build sẽ fail rõ ràng thay vì âm thầm mất static rendering. Xem
   [docs/adr/003-i18n-next-intl.md](docs/adr/003-i18n-next-intl.md).

## Specs-Driven Workflow

Repo này **không có `specs/` riêng** như `so_cham_cong_app`/
`so_cham_cong_backend` — theo `../CLAUDE.md`, root `specs/<feature>/` là nơi
duy nhất, dùng cho feature xuyên ≥2 repo. Vì mọi việc giai đoạn 2 trở đi đều
gọi `so_cham_cong_backend`, hầu hết thay đổi ở đây sẽ đi qua root:

```
/spec-new <feature>  →  /spec-design <feature> web  →  /spec-tasks <feature>  →  /spec-implement <feature>
```

chạy từ thư mục root (`so_cham_cong/`), không phải từ trong
`so_cham_cong_web/` — đọc `../docs/workspace.md` về footgun tên lệnh trùng.
Đọc `../specs/<feature>/requirements.md` + `design.web.md` +
`design.api.md` trước khi code. Thay đổi chỉ-web, không gọi API mới/khác
(sửa copy, layout tĩnh, thêm 1 trang pháp lý) thì code thẳng, không cần
spec.

## Docs

- [docs/feature-status.md](docs/feature-status.md) — **bản đồ code theo mã Px/Ox/Sx**:
  tính năng nào xong trên web và code của nó ở file nào. Mỗi repo một bản (cạnh code),
  KHÔNG gộp ở root — xem lý do trong file đó.
- [docs/architecture.md](docs/architecture.md) — route tree, rendering
  strategy, data-flow (khi có gọi API)
- [docs/conventions.md](docs/conventions.md) — pattern component/CSS
  Module, naming, khi nào colocate vs `src/components/`
- [docs/components.md](docs/components.md) — inventory component dùng
  chung hiện có
- [docs/state.md](docs/state.md) — Redux Toolkit đã cài nhưng store rỗng
  (chưa có slice), decision tree trước khi thêm slice/query/form đầu tiên
- [docs/api-integration.md](docs/api-integration.md) — shape thật của
  `so_cham_cong_backend` (`ApiResponse`, cookie session, CORS) + kiến trúc
  BFF cho giai đoạn 2
- [docs/testing.md](docs/testing.md) — **3 lớp kiểm** và lỗi nào lọt qua lớp
  nào; Vitest đã có, Playwright chưa; bẫy `npm run format`
- [docs/adr/](docs/adr/) — quyết định kiến trúc

## Sprint hiện tại

Cập nhật 2026-07-29. `typecheck` + `build` + `lint` đều sạch.

**Vừa xong**: giai đoạn 2 (`personal_web_app`) — 19/20 task. Hạ tầng
(`src/lib/api.ts`, `api-errors.ts` map 23 error code, bảng icon/màu loại
công), 7 route BFF `/bff/auth/*`, 4 trang auth, 3 trang `(app)`, helper
`stats.ts` (kỳ lương theo `pay_period_end_day`). Trước đó: trang chủ
landing + migrate 4 trang pháp lý sang Next.js + next-intl.

**Đang chờ chủ dự án**, không phải việc còn dở của Claude:

| Việc                     | Chặn ở đâu                                                                                                                                                                                                              |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `org_member_profile` W10 | Verify thủ công — 4 vai, nhân sự lương tháng, chuyển kỳ `?anchor=`, light+dark × vi+en. **Lớp kiểm duy nhất** của feature này (`npm test` phủ 0 dòng của nó)                                                            |
| `org_period_lock` W10    | Verify thủ công — quan trọng nhất là **sửa bản ghi trong kỳ đã khoá ⇒ `ORG_010` "kỳ đã chốt sổ"**, không phải "bạn không có quyền". Cùng cần một backend `v2` đang chạy như dòng trên, nên **gộp một buổi test được** |

> 🔴 **Bảng này lỗi thời rất nhanh — đọc `node ../scripts/spec-status.js web` trước khi tin nó.**
> Ngày 2026-08-03 cả **4** dòng cũ (`personal_web_app` T20, `newsletter` T11, `social_login`,
> `contact` T20) đều đã xong nhưng vẫn còn nằm đây, tức bảng nói "còn 4 việc" trong khi thực
> tế còn 2 — và 2 việc thật thì **không** có mặt. Sai theo cả hai chiều cùng lúc.
>
> Vì sao nó trôi được: bảng mô tả **trạng thái**, mà trạng thái đổi mỗi lần ship, còn
> `tasks.md` mới là nơi được cập nhật lúc đó. Script đếm thẳng từ `specs/*/tasks.md` nên nó
> **không thể** lệch; bảng này thì có.
>
> 📌 Cái đã xong, ghi lại để không ai mở lại nhầm: `newsletter` T11 (smoke 5 ca, tìm ra bug
> `one-click` trả `200` thay vì `204` — đã sửa) · `social_login` T20 (nút Google treo do
> FedCM, chuyển sang `renderButton`) · `contact` T20 (trang Quyền riêng tư đã nêu "địa chỉ
> IP" + "trình duyệt") · `personal_web_app` T20.
