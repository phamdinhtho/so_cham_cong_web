# Feature Status — **của web** (Next.js)

**Bản đồ code theo mã tính năng** — trả lời đúng 2 câu hỏi: _"tính năng Px/Ox/Sx này xong
chưa **trên web**"_ và _"code của nó nằm ở file nào"_.

Mã Px/Ox/Sx theo [`../../docs/business_specs/CLAUDE.md`](../../docs/business_specs/CLAUDE.md).

> ## 🔴 Vì sao mỗi repo một file, KHÔNG gộp một file dùng chung ở root
>
> Chủ dự án hỏi trực tiếp (2026-07-31): _"có nên quy hoạch ra ngoài dùng chung không?"_
> Trả lời: **không** — và lý do dựa trên bằng chứng của chính repo này, không phải sở thích.
>
> | Kiểu theo dõi trạng thái                             | Có mục không                                                                                     |
> | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
> | **Cạnh code** (file này, và bản của app)             | `so_cham_cong_app/docs/feature-status.md` **vẫn mục** ở O2/O11 — mà nó chỉ theo dõi **một** repo |
> | **Xa code** (gộp ở root)                             | `../../docs/workspace.md` mục **hai lần trong một ngày** 2026-07-31, phải sửa cả hai             |
> | **Tính động** (`/spec-status` từ `specs/*/tasks.md`) | không bao giờ lệch                                                                               |
>
> Một file gộp theo dõi **3 repo** sẽ mục **nhanh hơn** file hiện tại, không chậm hơn.
> Thêm nữa: giá trị của bản đồ này là _"code ở **file** nào"_, mà đường dẫn file bản chất
> là **cục bộ theo repo** — gộp lại thì mỗi ô phải mang tiền tố repo và bảng thành 3 lần
> rộng.
>
> **Phân vai:**
>
> | Cần biết gì                            | Xem ở đâu                                                                                      |
> | -------------------------------------- | ---------------------------------------------------------------------------------------------- |
> | Tính năng **là gì, cho ai**            | [`../../docs/business_specs/`](../../docs/business_specs/) — nguồn duy nhất, dùng chung 4 repo |
> | Xong chưa + code ở đâu, **trên web**   | **file này**                                                                                   |
> | Xong chưa + code ở đâu, **trên app**   | `so_cham_cong_app/docs/feature-status.md`                                                      |
> | **Epic nào ở repo nào** (mục lục mỏng) | [`../../docs/workspace.md`](../../docs/workspace.md)                                           |
> | Còn bao nhiêu task                     | `specs/<feature>/tasks.md` — nguồn động                                                        |
>
> Web **không** có file `roadmap_version.md` tương đương, và đó là **cố ý**: web không có
> phiên bản. Nó deploy liên tục qua Vercel, không qua review, không mang migration DB.
> Xem `../../docs/workspace.md` mục _"so_cham_cong_web has no v1/v2 split"_.

## Chế độ Cá nhân (P)

| Mã               | Tên                            | Trạng thái        | Code chính                                                                                  |
| ---------------- | ------------------------------ | ----------------- | ------------------------------------------------------------------------------------------- |
| **P1**           | Chấm công cơ bản               | ✅                | `(app)/entries/`, `TimesheetPanel.tsx`, `EntryForm.tsx`                                     |
| **P2**           | Loại công nâng cao             | ✅                | `(app)/settings/`, `WorkTypeManager.tsx`, `WorkTypeForm.tsx`, `work-type-icons.ts`          |
| **P2** (phụ cấp) | Phụ cấp định kỳ                | ✅                | `AllowanceManager.tsx`, `(app)/allowances/actions.ts`                                       |
| **P3**           | Thống kê                       | ✅                | `(app)/reconcile/`, `ReconcilePanel.tsx`, **`lib/stats.ts`**                                |
| **P4**           | Dữ liệu & lưu trữ              | ➖ không áp       | Web không có bản sao local — đọc/ghi trực tiếp qua API                                      |
| **P5**           | Giao diện & trải nghiệm        | ✅                | `AppShell.tsx`, `prefs.ts` (theme), `LangToggle.tsx`                                        |
| **P6**           | Nhắc nhở / widget              | 📋 **chưa**       | Web Push tồn tại nhưng đắt và giá trị thấp trên web — **không** phải chặn vĩnh viễn         |
| **P7**           | Ngày nghỉ & ngày lễ            | ✅                | đánh dấu **inline trên cùng dòng ngày** ở `TimesheetPanel.tsx`; `(app)/day-offs/actions.ts` |
| **P8**           | Tạm ứng, khoản trừ & thực nhận | ✅                | `AdvanceDeductionManager.tsx`, `AdvanceDeductionForm.tsx`                                   |
| **P9**           | Nơi làm việc / chủ thuê        | ✅                | `WorkplaceManager.tsx`, **`RateMatrix.tsx`** (ma trận nơi × loại công)                      |
| **P10**          | Kỳ công tuỳ chỉnh              | ✅ đọc **và ghi** | `PeriodSettingsForm.tsx`, `(app)/settings/period-actions.ts`                                |
| **P11**          | Phiếu công chia sẻ được        | ✅                | `(app)/slip/`, `WorkSlip.tsx` + `@media print`                                              |

## Chế độ Doanh nghiệp (O)

| Mã                       | Tên                                          | Trạng thái                   | Code chính                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ------------------------ | -------------------------------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **O1**                   | Tổ chức & thành viên                         | ✅                           | `(app)/org/`, `OrgPanel.tsx`, `OrgOnboarding.tsx`, `lib/org.ts`                                                                                                                                                                                                                                                                                                                                                                                              |
| **O2**                   | Loại công & phụ cấp cấp tổ chức              | ✅                           | `(app)/settings/` nhánh org · `OrgWorkTypeManager` · `OrgRateMatrix` · `OrgAllowanceManager` · `lib/org-{catalog,rates,allowances}.ts`                                                                                                                                                                                                                                                                                                                       |
| **O11**                  | Nhật ký & vòng đời bản ghi công              | ✅ **sinh + đọc xong**       | **Sinh**: `create_org`/`update_org`/`delete_org` gọi `record()` trong cùng transaction (`../specs/org_attendance_entry/` REQ-7). **Đọc (2026-07-31)**: `(app)/activity/` — `page.tsx` · `ActivityFilters.tsx` · `components/ActivityLogList.tsx` · `entries/OrgEntryHistory.tsx` · `lib/org-activity.ts` · `bff/export/activity-csv/` (`../specs/org_activity_log/`, api 5/5 + web 9/10). 🔴 **Nhân sự cũng đọc được**, phạm vi tự siết còn dòng về chính họ |
| **O15**                  | Nhập nhân sự hàng loạt                       | ✅ **phần "dán nhiều dòng"** | `OrgBulkImport.tsx` · `lib/org-import.ts` · `bulkAddManagedMembers` trong `(app)/org/actions.ts`. Phần "nhập từ CSV" của spec **chưa làm** (spec ghi là giai đoạn sau)                                                                                                                                                                                                                                                                                       |
| **O16**                  | Web dashboard cho Owner/Manager              | ⚠️ **phần khung**            | `OrgOverview.tsx` — 2 bảng theo vai trò. Số liệu công/tiền chờ O2 có bản ghi (cần O3)                                                                                                                                                                                                                                                                                                                                                                        |
| **O3**                   | Chấm công lai — **đọc + GHI**                | ✅ **Phase 1 xong**          | Đọc: `OrgTimesheetMatrix.tsx` · `OrgMyEntriesList.tsx` · `lib/org-timesheet.ts`. **Ghi (2026-07-31)**: `(app)/entries/` — `OrgDayEntries.tsx` · `OrgEntryRowForm.tsx` · `OrgReasonPrompt.tsx` · `org-entry-actions.ts` (`../specs/org_attendance_entry/`, api 9/9 + web 8/9). **Chưa có**: duyệt công theo lô (Phase 2) · tick cả đội một lượt                                                                                                               |
| **O9**                   | Tạm ứng & khoản trừ cấp tổ chức              | ✅                           | `(app)/reconcile/` — `OrgReconcile.tsx` · `OrgAdvanceForm.tsx` · `org-advance-actions.ts` · `org-advance-types.ts` · `OrgReconcile.module.css` · `netIncomeFrom()` trong `lib/stats.ts` (**nguồn duy nhất** của phép thực nhận, dùng chung với `/slip`) (`../specs/org_advance_deduction/`, api 11/11 + web 10/11). Ghi tiền: **Chủ + Kế toán**; Quản lý không thấy tiền ở bất kỳ trạng thái nào                                                              |
| **O13**                  | Kỳ lương tổ chức                             | ✅                           | `lib/org.ts` (`orgPayPeriodEndDay`) · `components/OrgPeriodNav.tsx` · `OrgPeriodSettingsForm.tsx` · `settings/org-period-actions.ts` · 3 màn dùng kỳ tổ chức (`/overview`, `/reconcile`, `/slip`) + nút chuyển kỳ · `dayHeadLabel` trong `lib/org-timesheet.ts` (`../specs/org_pay_period/`, api 6/6 + web 11/12). ⚠️ Ghi đi qua `PATCH /organizations` — tới 2026-08-03 nằm sau cờ `orgV2Enabled()` (cờ đã xoá); đọc thì chưa bao giờ gác — vắng field ⇒ suy giảm về tháng dương lịch |
| **O17**                  | Mô hình lương tháng cố định                  | ✅                           | `lib/stats.ts` (**`monthlySalaryIncome()`** — nguồn duy nhất) · `lib/org-absences.ts` · `components/OrgSalaryModelPanel.tsx` · `entries/OrgAbsenceRow.tsx` + `org-absence-actions.ts` · `settings/org-salary-actions.ts` · biến thể lương tháng của `WorkSlip` · `/reconcile` cộng hai nhóm · matrix hiện `—` (`../specs/org_monthly_salary/`, api 8/8 + web 14/15). ⚠️ 4 endpoint mới từng **nằm sau cờ** `orgV2Enabled()` — cờ đã xoá 2026-08-03, giờ gọi thẳng |
| **O12**                  | Công trình / địa điểm cấp tổ chức            | ✅                           | `lib/org-workplaces.ts` (+ `.test.ts`) · `components/OrgWorkplaceManager.tsx` (**dùng lại** `OrgWorkTypeManager.module.css`) · `settings/org-workplace-actions.ts` · ô chọn ở `entries/OrgEntryRowForm.tsx` (dữ liệu từ `entries/page.tsx` → `OrgDayEntries.tsx`) · bộ lọc ở `/overview` (`../specs/org_workplaces/`, api 8/8 + web 10/11). 🔴 Từng **nằm sau cờ** `orgV2Enabled()` ở **cả hai** màn; cờ đã xoá 2026-08-03 nên **không còn gì đứng giữa** — chưa deploy A5 thì `?scope=org` trả **công trình CÁ NHÂN** kèm `200 OK`, hỏng im lặng. ⚪ Vai trò: đọc = **mọi vai kể cả Quản lý** (không phải trường tiền), ghi = **chỉ Chủ** |
| **O5** (một nửa) | Thống kê, bảng công & khoá sổ | 🔶 **O5a xong, O5b chưa** | **O5a — xuất bảng công ma trận (2026-08-03)**: `bff/export/timesheet-csv/route.ts` · `dayColumnTotals()` + `excludeFromTotalsMemberIds` ở `lib/org-timesheet.ts` · nút ở `OrgTimesheetMatrix` (`../specs/org_timesheet_export/`, web 9/9). 🔴 Route **tự kiểm `canExport`** và trả **403** — khác `activity-csv`, ở đây **không có endpoint backend nào enforce hộ**. **O5b — khoá sổ**: spec đủ 3 gate, chưa implement (`../specs/org_period_lock/`, 0/24). **US-5.1 tổng quan toàn đội** vẫn chưa có (đi cùng O16) |
| **O4, O6–O8, O10, O14, O15** | Đồng bộ offline → Nhập nhân sự | 📋                           | Phần lớn chặn ở backend — **nhưng không phải tất cả**, xem 3 mục dưới. **O14 XONG 2026-08-03** (`../specs/org_signable_timesheet/`, web **10/10**) — chi tiết ở mục riêng dưới bảng |
| **O19**                  | Phiếu công cho nhân sự không tài khoản       | ✅                           | `(app)/slip/page.tsx` nhánh `OrgSlipSection` + `OrgSlipMemberPicker` · `slip.module.css` · dùng lại `components/WorkSlip.tsx` (nới kiểu `WorkSlipTotals`/`WorkSlipRow`). **Không API mới**. ✅ `đã tạm ứng`/`thực nhận` **đã có từ 2026-08-01** (O9). Còn thiếu: ngày nghỉ cấp tổ chức (P7 chưa có bản tổ chức)                                                                                                                                                |
| **O18, O20–O27**         | Nhập file máy chấm công → Chi phí công trình | 📋                           | Đề xuất 2026-07-31, chưa duyệt. Xem [`business_specs`](../../docs/business_specs/organization_mode.spec.md)                                                                                                                                                                                                                                                                                                                                                  |

✅ ~~🔴 **Ma trận bảng công tổ chức chưa có**~~ → **ĐÃ CÓ 2026-07-31** (`org_entries`).
Khối này từng nói _"chặn ở đúng một chỗ: chưa có nguồn sinh bản ghi"_ — nguồn đó giờ tồn
tại: `?scope=org` chạy trên cả 4 endpoint `/entries`, smoke thật **43 pass / 0 fail** trên
UAT.

⚠️ **Ba điều dễ sai khi sờ vào bảng công** (chi tiết ở `../specs/org_entries/design.web.md`):

1. ✅ ~~**Kỳ = tháng dương lịch**~~ → **O13 xong 2026-08-01**: kỳ theo
   `organization.pay_period_end_day`, đọc qua `orgPayPeriodEndDay(membership)`.
   Vế cấm vẫn nguyên: **đừng** dùng `pay_period_end_day` của P10 (cài đặt _của từng
   người dùng_) cho màn tổ chức — hai Quản lý cùng tổ chức sẽ thấy hai bảng khác nhau.
2. **Ba** lời gọi API, không phải hai — thiếu `/workplace-rates?scope=org` (đơn giá riêng
   theo người) là **sai số tiền**.
3. **Đừng `?? 0` cho trường tiền** — với Quản lý key **biến mất khỏi object**, và `0` là
   **đơn giá hợp lệ**. Dùng `canSeeMoney(role)`.

✅ ~~**Còn 1 task chưa xong**: `org_entries` **W6**~~ → **ĐÓNG 2026-08-03**. Cùng lượt đó
đóng **7 task verify** (`org_entries` W6 · `org_attendance_entry` W9 · `org_activity_log`
W10 · `org_activity_targets` W8 · `org_pay_period` W12 · `org_monthly_salary` W15 ·
`org_timesheet_export` W9) ⇒ **7 spec xanh hoàn toàn**.

🔴 **Câu *"web không có test runner nên chỉ chủ dự án làm được"* ĐÚNG MỘT NỬA, và nửa sai
đã tồn đọng 7 task.** `scripts/smoke-org-pages.mjs` **tải HTML thật** nên nó phủ được **con
số sai · chữ sai · nút hiện sai vai · lỗi 500** — đúng nhóm lỗi đắt nhất. Đã mở rộng
**67 → 90 assertion** và nó lập tức bắt được một lỗi đã ship (xem O11 dưới).

⚠️ Ba thứ smoke **không bao giờ** phủ được, luôn phải kê riêng khi tick: **bố cục/tràn
chữ** · **sáng/tối** · **`@media print` + Excel mở file thật**. Mỗi task đã đóng đều ghi rõ
phần chưa kiểm trong Session Log của `tasks.md` — dấu tick không nói dối.

📌 **`@media print` giờ có đường kiểm tự động** (chứng minh 2026-08-03): **Chrome headless**
(`--headless=new` + đường dẫn Windows tuyệt đối) render ra PDF ⇒ đếm được số trang. Repo
cũng đã khai **Playwright MCP** ở `.mcp.json` gốc workspace.

📌 **Còn 3 task verify**: `org_advance_deduction` W11 (chỉ `@media print` — cần mắt người
hoặc Chrome headless) · `org_workplaces` W11 (cần chạy với cờ **tắt**, mà Next 16 từ chối
instance dev thứ hai) · `personal_web_app` T20 (**3/8 ca** đã pass).

### 🔴 Hai việc làm được NGAY trên web — backend đã xong, web chưa gọi

Khảo sát 2026-07-31 bằng cách đối chiếu endpoint backend với lời gọi thật trong
`src/`. Dòng _"chặn ở backend"_ ở bảng trên **đúng với phần lớn, nhưng sai với các mục
này** — chúng không chặn ở đâu cả, chỉ là chưa ai làm:

| Thiếu trên web                   | Endpoint đã có                   | Bằng chứng                                                                                                                    |
| -------------------------------- | -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| ~~Nhật ký hoạt động (O11)~~      | —                                | ✅ **XONG 2026-07-31** — `(app)/activity/` + `OrgEntryHistory`. Danh sách này từng có **3** mục, giờ còn **1**                |
| ~~Trang hồ sơ nhân sự (O1)~~      | —                                | ✅ **XONG 2026-08-03** — `(app)/org/[memberId]/` (8 file). Danh sách này từng có **3** mục, giờ còn **0**                     |
| ~~Nhập nhân sự hàng loạt (O15)~~ | —                                | ✅ **XONG 2026-07-31** — `OrgBulkImport.tsx` + `lib/org-import.ts` + `bulkAddManagedMembers`. Danh sách này từng có **3** mục |

✅ **Mục O1 đã XONG 2026-08-03** — `(app)/org/[memberId]/` (8 file) + link trên **tên**
nhân sự ở `/org` (`../specs/org_member_profile/`, web 9/10; W10 = verify thủ công của chủ
dự án). Nên bảng trên giờ **không còn mục nào**.

🔴 **Cờ `ORG_V2_ENDPOINTS` đã bị XOÁ HẲN 2026-08-03** (quyết định chủ dự án). Bản trước
của mục này nói rằng làm các mục đó bây giờ nghĩa là _ship ra vô hình cho tới khi backend
đang chạy có 6 endpoint `v2`_ — câu đó **hết đúng**. Thứ quyết định giờ không còn là một
biến env mà là **backend đang chạy đã deploy chưa**; chưa deploy thì người dùng gặp **404
thô** thay vì một câu giải thích (mã `WEB_ORG_V2_REQUIRED` đã xoá cùng cờ). Bảng hệ quả
theo từng endpoint: `CLAUDE.md`, mục Giai đoạn 3.

🔴 **Chế độ hỏng nguy hiểm nhất — web gọi một endpoint mà backend đang chạy chưa có** (gặp
thật 2026-08-02, tốn phần lớn một buổi để tìm ra). Hồi đó nó cần cờ **bật sai**; từ
2026-08-03 cờ không còn, nên trạng thái này là **mặc định** mỗi khi backend chưa deploy:
web gọi `?scope=org` cho một endpoint chưa hiểu tham số đó. Kết quả **không phải 400/404**
mà là `200 OK` + danh sách **cá nhân** của người gọi — với `/workplaces` là 0 hàng, nên
màn Thiết lập nói _"Chưa có công trình nào"_ trong khi DB có.

Hai điều rút ra, cả hai đều khó thấy:

1. **Đọc `API_BASE_URL` của tiến trình, đừng đọc `.env.local`.** Hôm đó `.env.local` ghi
   `:3002` còn tiến trình dùng `:3012` — hai backend khác nhau, cùng một DB, lệch nhau
   **một commit**. Không có gì trên màn hình nói ra điều đó.
2. **`typecheck` + `lint` + `test` đều xanh** với dữ liệu rỗng giả. Lớp duy nhất bắt được
   là **tải HTML thật** (`scripts/smoke-org-pages.mjs`) — xem [testing.md](testing.md).

📌 Lý do đang ghi cho O11 (_"nhật ký sẽ rỗng tới khi O3 gọi `record()`"_) **đúng một
nửa**: nhật ký _công_ thì rỗng thật, nhưng **thao tác nhân sự** (đổi vai trò, gỡ
người, chuyển quyền Owner) đang xảy ra **ngay bây giờ** qua `/org` mà không có chỗ
nào tra lại được.

### 🔴 `/entries` và `/reconcile` không biết chế độ Tổ chức tồn tại

Grep `mode|org|scope` trong hai page đó → **0 dòng**. [`APP_NAV`](../src/lib/nav.ts) là
mảng hằng, [`AppShell`](../src/components/AppShell.tsx) render thẳng, không lọc theo
chế độ. Hệ quả cho người đang ở chế độ Tổ chức:

| Mục nav                         | Hiển thị                                                            |
| ------------------------------- | ------------------------------------------------------------------- |
| Tổng quan · Tổ chức · Thiết lập | dữ liệu **tổ chức** ✅                                              |
| **Chấm công · Đối soát**        | dữ liệu **cá nhân** ⚠️ — và **không có gì báo cho người dùng biết** |

Đây **không** phải "chưa làm O3" mà là hai màn hình đang nói sai ngữ cảnh. Backend
cũng chưa đỡ được: [`entry.controller.ts`](../../so_cham_cong_backend/src/modules/attendance/entry/controllers/entry.controller.ts)
**không có `@QueryParam` nào** (khác `work-types`/`allowances`/`workplace-rates` đã
nhận `?scope=org`), và `entry.service.ts` hard-code `organization_id: null` ở **mọi**
truy vấn.

✅ **ĐÃ SỬA THẬT — miếng vá đã bị GỠ BỎ 2026-07-31.**

Lịch sử ngắn, giữ lại vì nó là một ví dụ hiếm về việc miếng vá **thực sự** biến mất:

1. Bản vá là `PersonalScopeNotice` — một dải băng cảnh báo _"đang xem dữ liệu cá nhân"_,
   hiện ở `/entries` + `/reconcile`. Nó **không sửa** gì, chỉ thôi nói sai.
2. Chính khối này đã viết: _"khi O3 xong, dải băng phải được **thay bằng dữ liệu tổ
   chức** — đừng để nó ở lại thành lời giải thích vĩnh viễn"_.
3. Cả hai route giờ **có bản tổ chức thật**: `/entries` (`org_attendance_entry`) và
   `/reconcile` (`org_advance_deduction`).
4. Nên component **đã bị xoá khỏi repo** — file, CSS, lời gọi, và dòng trong
   `components.md`. Không còn route nào dùng nó.

⚪ Giữ một component cảnh báo về tình huống **không còn xảy ra** là để một lời nói dối
nằm trong repo, chờ ai đó dùng lại.

## Dùng chung (S)

| Mã              | Tên                                      | Trạng thái                           | Code chính                                                                                               |
| --------------- | ---------------------------------------- | ------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| **S1**          | Xác thực                                 | ✅                                   | `(auth)/`, `LoginForm`, `RegisterForm`, `ForgotPasswordForm`, `VerifyDeviceForm`, `bff/auth/*` (7 route) |
| **S1** (social) | Google / Zalo                            | 🔴 **đã test 03/08 — Google TREO**, xem ghi chú dưới bảng | `QuickLogin.tsx`, `lib/social-login.ts`, `bff/auth/{google,zalo}`                                        |
| **S2**          | Chuyển đổi chế độ Cá nhân ⇄ Doanh nghiệp | ✅                                   | `AccountMenu.tsx` (công tắc), `lib/mode.ts`, `lib/mode-server.ts`, `(app)/mode-actions.ts`               |
| **S3**          | Yêu cầu xoá tài khoản                    | ✅                                   | `(app)/account/`, `AccountPanel.tsx`, `/delete-account` (công khai)                                      |
| **S4**          | Migration tiền đề Doanh nghiệp           | ➖ không áp                          | Web không có DB                                                                                          |
| **S5**          | Đa ngôn ngữ vi/en                        | ✅                                   | next-intl, `src/messages/{vi,en}.json`, **`scripts/check-messages.mjs`** (5 kiểm tra)                    |
| **S6**          | Khoá ứng dụng                            | ➖ không áp                          | Không có khái niệm khoá app trên web                                                                     |
| **S7**          | Thông tin cá nhân                        | ✅                                   | `AccountPanel.tsx`                                                                                       |

🔴 **S1 (social) — nút Google treo vĩnh viễn ở "Đang đăng nhập…", báo 2026-08-03.** Dòng
trên trước đây ghi *"chưa test máy thật"*; giờ **đã test**, và nó hỏng. Nguyên nhân gốc là
FedCM tắt `isNotDisplayed()` — đường thoát **duy nhất** của ca "hộp thoại không hiện" trong
`getGoogleIdToken()`. Chẩn đoán đầy đủ, bằng chứng, 2 hướng sửa (chưa chọn — hướng A đổi
giao diện `/login`): [`docs/adr/004-google-identity-services.md`](adr/004-google-identity-services.md)
§ "Cập nhật 2026-08-03". Việc: `../../specs/social_login/tasks.md` **T20**.
Zalo **không** bị ảnh hưởng (luồng redirect, không dùng GSI).

🔴 **O14 — Bảng công ký được: XONG 2026-08-03** (web 10/10, **0 endpoint mới**).

Route `/overview/print` → [`OrgTimesheetDoc.tsx`](../src/app/[locale]/(app)/overview/print/OrgTimesheetDoc.tsx)
+ `.module.css` (**giữ toàn bộ `@media print`** của tài liệu) + `PrintOptionsBar.tsx`; lối vào
là link ở `OrgTimesheetMatrix`, cạnh nút "Xuất bảng công". Hàm thuần `chunkMatrixDays` ở
[`lib/org-timesheet.ts`](../src/lib/org-timesheet.ts) (16 ca test).

⚠️ **Quản lý IN ĐƯỢC, nhưng công tắc khoá ở trạng thái "ẩn tiền"** — điều kiện render lối vào
là `role !== 'MEMBER'`, **không** `canExport(role)` như nút xuất CSV ngay cạnh nó. Chép điều
kiện của nút CSV sang là **ẩn oan** bản in khỏi đúng người dùng nó nhiều nhất, và backend vẫn
trả 200 nên không có gì kêu.

🔴 **`withMoney: showMoney`, KHÔNG `canSeeMoney(role)`.** Ẩn ở tầng render mà vẫn tính thì số
tiền **còn nguyên trong HTML**, và bản gửi chủ đầu tư rò đúng thứ công tắc này tồn tại để che.
Có ca smoke giữ: bản `?money=off` **không còn chuỗi số tiền nào** trong HTML.

📌 **Hai lớp kiểm mới**: `npm run smoke:org-pages` (123 ca) và **`npm run check:print`**
(Chrome headless → PDF, 18 ca). Cái thứ hai kiểm `@media print` + ngắt trang — thứ smoke
**không** thấy được vì chúng không nằm trong HTML.

🔶 **Còn cần mắt người**: khoảng trắng chỗ ký có đủ để ký tay không, và bản in **đen trắng** có
đọc được không. PDF để xem: `so_cham_cong_web/.print-check/` (đã gitignore).

## Chỉ có ở web (không có mã Px/Ox/Sx)

| Tính năng                   | Code                                                                                |
| --------------------------- | ----------------------------------------------------------------------------------- |
| Trang chủ + 4 trang pháp lý | `[locale]/page.tsx`, `/privacy`, `/terms`, `/delete-account`, `Hero`, `PhoneMockup` |
| Form liên hệ                | `ContactForm.tsx`, `bff/contact`                                                    |
| Đăng ký nhận tin            | `NewsletterForm.tsx`, `bff/newsletter/*`                                            |
| Xuất CSV                    | `bff/export/entries-csv` — **BOM UTF-8 bắt buộc**, thiếu là Excel hỏng tiếng Việt   |
| Tổng quan sau đăng nhập     | `(app)/overview/`, `OverviewPanel.tsx`                                              |

## Cập nhật khi nào

Ngay khi tick task **cuối cùng** của một feature trong `../../specs/<feature>/tasks.md`.
Đừng để dồn — file này là **thực tế**, `tasks.md` là _tiến độ_, và `business_specs` là
_luật_.

⚠️ **Ba thứ không được để lệch nhau, và không compiler nào bắt được:** trạng thái ở đây ·
bảng ở `so_cham_cong_app/docs/feature-status.md` · mục lục ở `../../docs/workspace.md`.
Khi sửa một chỗ, mở hai chỗ kia.

## ✅ Bug đã sửa 2026-08-03 — trang chủ hiện nút "Đăng nhập" khi đã đăng nhập

Chủ dự án báo **2026-08-03**: chưa đăng xuất, bấm logo về trang chủ thì vẫn thấy nút
**Đăng nhập** — sai. **Đã sửa cùng ngày**, code ở
[`src/components/HomeAuthCta.tsx`](../src/components/HomeAuthCta.tsx). Phần chẩn đoán bên
dưới giữ nguyên vì nó là thứ dễ tái phạm: bất kỳ trang SSG nào thêm nút phụ thuộc phiên
đăng nhập sẽ rơi vào **đúng** cái bẫy này.

**Nguyên nhân gốc — không phải sơ suất, là hệ quả kiến trúc:**

| Bằng chứng | |
|---|---|
| `src/app/[locale]/page.tsx:60` | `export const dynamic = 'error'` ⇒ trang chủ **SSG hoàn toàn** |
| `src/app/[locale]/page.tsx:170` | `<Link href="/login">` render **vô điều kiện** |

Trang chủ prerender **một lần lúc build**, không đọc cookie, nên **không thể biết** có
session hay không. Nút "Đăng nhập" là chuỗi tĩnh nằm trong HTML. Đây là đánh đổi có chủ
đích (*"trang chủ + 3 trang pháp lý — hoàn toàn prerender, không gọi backend"*) nhưng
**chưa lường** ca người đã đăng nhập bấm logo quay về.

**Cách sửa đã chọn (B)** — Client Component nhỏ gọi **`/bff/auth/me`** (route **đã tồn
tại**) sau hydrate, rồi đổi 2 nút thành *"Vào ứng dụng"* + menu tài khoản. Giữ nguyên SSG
của trang marketing. Tiền lệ: `AccountMenu.tsx` đã là Client Component xử lý phiên.
Không endpoint mới ⇒ **code thẳng được, không cần spec** (`CLAUDE.md`).

Hai cách bị loại: **(A)** bỏ `dynamic = 'error'` ⇒ mất SSG của trang quan trọng nhất về
tốc độ tải. **(C)** middleware redirect `/` → `/overview` ⇒ quá tay, người đã đăng nhập
**vẫn có quyền** xem trang chủ (đọc điều khoản, giới thiệu cho người khác).

🔴 **Một chi tiết phải làm đúng, nếu không sẽ thành bug thứ hai**: trong lúc chờ
`/bff/auth/me` trả lời, **đừng render "Đăng nhập" rồi đổi** — người đã đăng nhập sẽ thấy
nút nhấp nháy sai. Render **trạng thái trung tính** (ẩn hẳn cụm nút) tới khi biết đáp án.

### Bản đã ship khác kế hoạch ba chỗ — đọc trước khi sửa tiếp

| Kế hoạch | Đã ship | Lý do |
|---|---|---|
| "1 chỗ sửa" | **2 chỗ** — cụm ở topbar **và** cụm ở hero | `cta` của TopBar **tự ẩn ở ≤720px** (bug overflow đã đo, xem `TopBar.tsx`). Sửa riêng topbar là sửa bug **chỉ trên desktop** — trên điện thoại cụm hero là cụm duy nhất thấy được |
| "đổi 2 nút thành *Vào ứng dụng* **+ menu tài khoản**" | Chỉ **"Vào ứng dụng"** → `/entries` | `AccountMenu` đòi `userName`/`email`/`avatar`/`mode`/`orgName` ⇒ thêm `/user-settings` + `/organizations/me` cho **mọi** lượt xem trang marketing. `/entries` đã **rẽ theo chế độ** nên một nút phục vụ đúng cả Cá nhân lẫn Tổ chức |
| "ẩn hẳn cụm nút" lúc chờ | Ẩn bằng **`visibility: hidden` + `display: contents`**, vẫn chiếm chỗ | Ẩn hẳn thì hero **co lại rồi giãn ra** khi câu trả lời về — đổi một bug thấy được thành một cú nhảy layout ở khối quan trọng nhất trang. `contents` giữ 2 nút là 2 flex item y như lúc thật nên chỗ chiếm **khớp từng pixel** |

**Còn 3 link `/register` + 1 link `/login` cố ý KHÔNG đổi**: link Đăng nhập/Tạo tài khoản ở
**chân trang** (cột Liên hệ), CTA của khối Doanh nghiệp, và nút "Dùng trên web" ở khối cài
đặt. Chúng là **mục lục + lời mời của trang bán sản phẩm**, không phải nút hành động ở
đầu trang — chân trang liệt kê link đăng nhập là chuyện bình thường ngay cả khi đang đăng
nhập. Kỹ thuật cũng chặn: `<span>` của trạng thái chờ nằm thẳng trong `<ul>` của chân
trang là **HTML không hợp lệ**.

**Đã verify** (2026-08-03, Chromium thật qua Playwright MCP, `next start` bản build
production):

- Chưa đăng nhập ⇒ topbar + hero hiện **Đăng nhập + Tạo tài khoản**, `visibility: visible`
- Có cookie `access_token` hợp lệ ⇒ **cả hai** chỗ thành **"Vào ứng dụng"** → `/entries`;
  không còn link `/login` nào ngoài chân trang
- Trang chủ **vẫn `● SSG`** cả `/vi` và `/en` sau `npm run build` — đây là điều kiện của
  cách (B), mất nó là đã vô tình làm cách (A)
- HTML prerender chứa cụm nút bọc trong `.pending` (`visibility: hidden`) ⇒ **không có
  nhịp nào** hiện "Đăng nhập" trước khi biết đáp án
- `typecheck` · `build` · `lint` · `check:messages` · `npm test` (169 ca) sạch

⚠️ **Chưa kiểm được**: nút nhìn thế nào khi `/bff/auth/me` trả lời **chậm** (mạng 3G, backend
cold start) — cụm nút vô hình suốt khoảng chờ, và với người **chưa** đăng nhập (phần lớn
lượt xem) thì đó là CTA chính của trang bán sản phẩm. Đo bằng máy thật/throttle trước khi
kết luận khoảng chờ đó có chấp nhận được. Nếu không, chốt an toàn rẻ nhất là **hết ~400ms
thì hiện cụm nút gốc** — đổi lại chấp nhận nhấp nháy đúng ở nhóm người đã đăng nhập mà
mạng chậm.
