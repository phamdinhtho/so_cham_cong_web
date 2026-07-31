# Feature Status — **của web** (Next.js)

**Bản đồ code theo mã tính năng** — trả lời đúng 2 câu hỏi: *"tính năng Px/Ox/Sx này xong
chưa **trên web**"* và *"code của nó nằm ở file nào"*.

Mã Px/Ox/Sx theo [`../../docs/business_specs/CLAUDE.md`](../../docs/business_specs/CLAUDE.md).

> ## 🔴 Vì sao mỗi repo một file, KHÔNG gộp một file dùng chung ở root
>
> Chủ dự án hỏi trực tiếp (2026-07-31): *"có nên quy hoạch ra ngoài dùng chung không?"*
> Trả lời: **không** — và lý do dựa trên bằng chứng của chính repo này, không phải sở thích.
>
> | Kiểu theo dõi trạng thái | Có mục không |
> |---|---|
> | **Cạnh code** (file này, và bản của app) | `so_cham_cong_app/docs/feature-status.md` **vẫn mục** ở O2/O11 — mà nó chỉ theo dõi **một** repo |
> | **Xa code** (gộp ở root) | `../../docs/workspace.md` mục **hai lần trong một ngày** 2026-07-31, phải sửa cả hai |
> | **Tính động** (`/spec-status` từ `specs/*/tasks.md`) | không bao giờ lệch |
>
> Một file gộp theo dõi **3 repo** sẽ mục **nhanh hơn** file hiện tại, không chậm hơn.
> Thêm nữa: giá trị của bản đồ này là *"code ở **file** nào"*, mà đường dẫn file bản chất
> là **cục bộ theo repo** — gộp lại thì mỗi ô phải mang tiền tố repo và bảng thành 3 lần
> rộng.
>
> **Phân vai:**
>
> | Cần biết gì | Xem ở đâu |
> |---|---|
> | Tính năng **là gì, cho ai** | [`../../docs/business_specs/`](../../docs/business_specs/) — nguồn duy nhất, dùng chung 4 repo |
> | Xong chưa + code ở đâu, **trên web** | **file này** |
> | Xong chưa + code ở đâu, **trên app** | `so_cham_cong_app/docs/feature-status.md` |
> | **Epic nào ở repo nào** (mục lục mỏng) | [`../../docs/workspace.md`](../../docs/workspace.md) |
> | Còn bao nhiêu task | `specs/<feature>/tasks.md` — nguồn động |
>
> Web **không** có file `roadmap_version.md` tương đương, và đó là **cố ý**: web không có
> phiên bản. Nó deploy liên tục qua Vercel, không qua review, không mang migration DB.
> Xem `../../docs/workspace.md` mục *"so_cham_cong_web has no v1/v2 split"*.

## Chế độ Cá nhân (P)

| Mã | Tên | Trạng thái | Code chính |
|---|---|---|---|
| **P1** | Chấm công cơ bản | ✅ | `(app)/entries/`, `TimesheetPanel.tsx`, `EntryForm.tsx` |
| **P2** | Loại công nâng cao | ✅ | `(app)/settings/`, `WorkTypeManager.tsx`, `WorkTypeForm.tsx`, `work-type-icons.ts` |
| **P2** (phụ cấp) | Phụ cấp định kỳ | ✅ | `AllowanceManager.tsx`, `(app)/allowances/actions.ts` |
| **P3** | Thống kê | ✅ | `(app)/reconcile/`, `ReconcilePanel.tsx`, **`lib/stats.ts`** |
| **P4** | Dữ liệu & lưu trữ | ➖ không áp | Web không có bản sao local — đọc/ghi trực tiếp qua API |
| **P5** | Giao diện & trải nghiệm | ✅ | `AppShell.tsx`, `prefs.ts` (theme), `LangToggle.tsx` |
| **P6** | Nhắc nhở / widget | 📋 **chưa** | Web Push tồn tại nhưng đắt và giá trị thấp trên web — **không** phải chặn vĩnh viễn |
| **P7** | Ngày nghỉ & ngày lễ | ✅ | đánh dấu **inline trên cùng dòng ngày** ở `TimesheetPanel.tsx`; `(app)/day-offs/actions.ts` |
| **P8** | Tạm ứng, khoản trừ & thực nhận | ✅ | `AdvanceDeductionManager.tsx`, `AdvanceDeductionForm.tsx` |
| **P9** | Nơi làm việc / chủ thuê | ✅ | `WorkplaceManager.tsx`, **`RateMatrix.tsx`** (ma trận nơi × loại công) |
| **P10** | Kỳ công tuỳ chỉnh | ✅ đọc **và ghi** | `PeriodSettingsForm.tsx`, `(app)/settings/period-actions.ts` |
| **P11** | Phiếu công chia sẻ được | ✅ | `(app)/slip/`, `WorkSlip.tsx` + `@media print` |

## Chế độ Doanh nghiệp (O)

| Mã | Tên | Trạng thái | Code chính |
|---|---|---|---|
| **O1** | Tổ chức & thành viên | ✅ | `(app)/org/`, `OrgPanel.tsx`, `OrgOnboarding.tsx`, `lib/org.ts` |
| **O2** | Loại công & phụ cấp cấp tổ chức | ✅ | `(app)/settings/` nhánh org · `OrgWorkTypeManager` · `OrgRateMatrix` · `OrgAllowanceManager` · `lib/org-{catalog,rates,allowances}.ts` |
| **O11** | Nhật ký & vòng đời bản ghi công — **màn đọc** | 📋 chưa làm | ~~"Nhật ký sẽ **rỗng** tới khi O3 gọi `record()`"~~ → **điều kiện đó đã đạt 2026-07-31**: đường ghi tổ chức giờ ghi nhật ký thật (xem dòng O11 thứ hai ở dưới). Giờ nó chưa làm chỉ vì **chưa ai làm**, và nó nằm sau cờ `ORG_V2_ENDPOINTS` **chưa được đặt** |
| **O15** | Nhập nhân sự hàng loạt | ✅ **phần "dán nhiều dòng"** | `OrgBulkImport.tsx` · `lib/org-import.ts` · `bulkAddManagedMembers` trong `(app)/org/actions.ts`. Phần "nhập từ CSV" của spec **chưa làm** (spec ghi là giai đoạn sau) |
| **O16** | Web dashboard cho Owner/Manager | ⚠️ **phần khung** | `OrgOverview.tsx` — 2 bảng theo vai trò. Số liệu công/tiền chờ O2 có bản ghi (cần O3) |
| **O3** | Chấm công lai — **đọc + GHI** | ✅ **Phase 1 xong** | Đọc: `OrgTimesheetMatrix.tsx` · `OrgMyEntriesList.tsx` · `lib/org-timesheet.ts`. **Ghi (2026-07-31)**: `(app)/entries/` — `OrgDayEntries.tsx` · `OrgEntryRowForm.tsx` · `OrgReasonPrompt.tsx` · `org-entry-actions.ts` (`../specs/org_attendance_entry/`, api 9/9 + web 8/9). **Chưa có**: duyệt công theo lô (Phase 2) · tick cả đội một lượt |
| **O11** | Nhật ký hoạt động — **sinh dữ liệu** | ✅ **đã nối** | Không còn rỗng: `create_org`/`update_org`/`delete_org` gọi `EntryAuditLogService.record()` **trong cùng transaction** (`org_attendance_entry` REQ-7). Ghi cả giá trị **trước–sau**. **Chưa có**: màn ĐỌC nhật ký trên web |
| **O4–O10, O12–O15, O17** | Đồng bộ offline → Lương tháng | 📋 | Phần lớn chặn ở backend — **nhưng không phải tất cả**, xem 3 mục dưới |
| **O19** | Phiếu công cho nhân sự không tài khoản | ✅ **phần in được** | `(app)/slip/page.tsx` nhánh `OrgSlipSection` + `OrgSlipMemberPicker` · `slip.module.css` · dùng lại `components/WorkSlip.tsx` (nới kiểu `WorkSlipTotals`/`WorkSlipRow`). **Không API mới** — 5 endpoint đã có. **Chưa có**: `đã tạm ứng`/`thực nhận` (chặn ở **O9**) và ngày nghỉ cấp tổ chức |
| **O18, O20–O27** | Nhập file máy chấm công → Chi phí công trình | 📋 | Đề xuất 2026-07-31, chưa duyệt. Xem [`business_specs`](../../docs/business_specs/organization_mode.spec.md) |

✅ ~~🔴 **Ma trận bảng công tổ chức chưa có**~~ → **ĐÃ CÓ 2026-07-31** (`org_entries`).
Khối này từng nói *"chặn ở đúng một chỗ: chưa có nguồn sinh bản ghi"* — nguồn đó giờ tồn
tại: `?scope=org` chạy trên cả 4 endpoint `/entries`, smoke thật **43 pass / 0 fail** trên
UAT.

⚠️ **Ba điều dễ sai khi sờ vào bảng công** (chi tiết ở `../specs/org_entries/design.web.md`):

1. **Kỳ = tháng dương lịch**, KHÔNG phải `pay_period_end_day` — cái đó là cài đặt *của
   từng người dùng*, nên hai Quản lý cùng tổ chức sẽ thấy **hai bảng khác nhau cho cùng
   một tổ chức**. Kỳ lương cấp tổ chức là **O13**.
2. **Ba** lời gọi API, không phải hai — thiếu `/workplace-rates?scope=org` (đơn giá riêng
   theo người) là **sai số tiền**.
3. **Đừng `?? 0` cho trường tiền** — với Quản lý key **biến mất khỏi object**, và `0` là
   **đơn giá hợp lệ**. Dùng `canSeeMoney(role)`.

📌 **Còn 1 task chưa xong**: `org_entries` **W6** = verify thủ công trên browser (4 vai ×
vi/en × light/dark × 3 trạng thái rỗng). Web không có test runner nên bước này **chỉ chủ
dự án làm được**.

### 🔴 Hai việc làm được NGAY trên web — backend đã xong, web chưa gọi

Khảo sát 2026-07-31 bằng cách đối chiếu endpoint backend với lời gọi thật trong
`src/`. Dòng *"chặn ở backend"* ở bảng trên **đúng với phần lớn, nhưng sai với các mục
này** — chúng không chặn ở đâu cả, chỉ là chưa ai làm:

| Thiếu trên web | Endpoint đã có | Bằng chứng |
|---|---|---|
| **Nhật ký hoạt động (O11)** | `GET /entry-audit-logs`, `/export`, `/entry/:id` | `specs/entry_audit_log/tasks.md` **9/9 task api ✅**; grep `entry-audit` trong `src/` → **0 lời gọi** |
| **Trang hồ sơ nhân sự (O1)** | `GET /organizations/members/:id` | `specs/organization_foundation/` T8 ✅; `(app)/org/actions.ts` gọi 5 route `members/:id/*` nhưng **không** gọi cái này |
| ~~Nhập nhân sự hàng loạt (O15)~~ | — | ✅ **XONG 2026-07-31** — `OrgBulkImport.tsx` + `lib/org-import.ts` + `bulkAddManagedMembers`. Danh sách này từng có **3** mục |

⚠️ **Cả hai mục còn lại nằm sau cờ `ORG_V2_ENDPOINTS`** (xem `src/lib/org.ts`), mà cờ đó
**hiện chưa được đặt** trong `.env.local`. Nên làm chúng bây giờ nghĩa là ship ra **vô
hình** cho tới khi backend đang chạy có 6 endpoint `v2` — không sai, nhưng phải biết
trước để không tưởng là mình vừa giao một tính năng người dùng thấy được.

📌 Lý do đang ghi cho O11 (*"nhật ký sẽ rỗng tới khi O3 gọi `record()`"*) **đúng một
nửa**: nhật ký *công* thì rỗng thật, nhưng **thao tác nhân sự** (đổi vai trò, gỡ
người, chuyển quyền Owner) đang xảy ra **ngay bây giờ** qua `/org` mà không có chỗ
nào tra lại được.

### 🔴 `/entries` và `/reconcile` không biết chế độ Tổ chức tồn tại

Grep `mode|org|scope` trong hai page đó → **0 dòng**. [`APP_NAV`](../src/lib/nav.ts) là
mảng hằng, [`AppShell`](../src/components/AppShell.tsx) render thẳng, không lọc theo
chế độ. Hệ quả cho người đang ở chế độ Tổ chức:

| Mục nav | Hiển thị |
|---|---|
| Tổng quan · Tổ chức · Thiết lập | dữ liệu **tổ chức** ✅ |
| **Chấm công · Đối soát** | dữ liệu **cá nhân** ⚠️ — và **không có gì báo cho người dùng biết** |

Đây **không** phải "chưa làm O3" mà là hai màn hình đang nói sai ngữ cảnh. Backend
cũng chưa đỡ được: [`entry.controller.ts`](../../so_cham_cong_backend/src/modules/attendance/entry/controllers/entry.controller.ts)
**không có `@QueryParam` nào** (khác `work-types`/`allowances`/`workplace-rates` đã
nhận `?scope=org`), và `entry.service.ts` hard-code `organization_id: null` ở **mọi**
truy vấn.

✅ **ĐÃ VÁ TẠM 2026-07-31** — [`PersonalScopeNotice.tsx`](../src/components/PersonalScopeNotice.tsx),
hiện ở `/entries` + `/reconcile` khi cookie chế độ là `org`. Người dùng không còn bị
nói sai ngữ cảnh.

⚠️ **Đây là VÁ, không phải sửa.** Nguyên nhân gốc vẫn còn nguyên: hai trang đó vẫn
chỉ đọc được dữ liệu cá nhân, vì backend chưa nhận `?scope=org` cho `/entries`. Khi
O3 xong, dải băng này phải được **thay bằng dữ liệu tổ chức** — đừng để nó ở lại
thành lời giải thích vĩnh viễn cho một thứ lẽ ra phải hoạt động.

## Dùng chung (S)

| Mã | Tên | Trạng thái | Code chính |
|---|---|---|---|
| **S1** | Xác thực | ✅ | `(auth)/`, `LoginForm`, `RegisterForm`, `ForgotPasswordForm`, `VerifyDeviceForm`, `bff/auth/*` (7 route) |
| **S1** (social) | Google / Zalo | 🟡 code xong, **chưa test máy thật** | `QuickLogin.tsx`, `lib/social-login.ts`, `bff/auth/{google,zalo}` |
| **S2** | Chuyển đổi chế độ Cá nhân ⇄ Doanh nghiệp | ✅ | `AccountMenu.tsx` (công tắc), `lib/mode.ts`, `lib/mode-server.ts`, `(app)/mode-actions.ts` |
| **S3** | Yêu cầu xoá tài khoản | ✅ | `(app)/account/`, `AccountPanel.tsx`, `/delete-account` (công khai) |
| **S4** | Migration tiền đề Doanh nghiệp | ➖ không áp | Web không có DB |
| **S5** | Đa ngôn ngữ vi/en | ✅ | next-intl, `src/messages/{vi,en}.json`, **`scripts/check-messages.mjs`** (5 kiểm tra) |
| **S6** | Khoá ứng dụng | ➖ không áp | Không có khái niệm khoá app trên web |
| **S7** | Thông tin cá nhân | ✅ | `AccountPanel.tsx` |

## Chỉ có ở web (không có mã Px/Ox/Sx)

| Tính năng | Code |
|---|---|
| Trang chủ + 4 trang pháp lý | `[locale]/page.tsx`, `/privacy`, `/terms`, `/delete-account`, `Hero`, `PhoneMockup` |
| Form liên hệ | `ContactForm.tsx`, `bff/contact` |
| Đăng ký nhận tin | `NewsletterForm.tsx`, `bff/newsletter/*` |
| Xuất CSV | `bff/export/entries-csv` — **BOM UTF-8 bắt buộc**, thiếu là Excel hỏng tiếng Việt |
| Tổng quan sau đăng nhập | `(app)/overview/`, `OverviewPanel.tsx` |

## Cập nhật khi nào

Ngay khi tick task **cuối cùng** của một feature trong `../../specs/<feature>/tasks.md`.
Đừng để dồn — file này là **thực tế**, `tasks.md` là *tiến độ*, và `business_specs` là
*luật*.

⚠️ **Ba thứ không được để lệch nhau, và không compiler nào bắt được:** trạng thái ở đây ·
bảng ở `so_cham_cong_app/docs/feature-status.md` · mục lục ở `../../docs/workspace.md`.
Khi sửa một chỗ, mở hai chỗ kia.
