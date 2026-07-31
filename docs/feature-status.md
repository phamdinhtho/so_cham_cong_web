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
| **O11** | Nhật ký & vòng đời bản ghi công | 📋 **cố ý chưa làm** | Nhật ký sẽ **rỗng** tới khi O3 gọi `record()` — một màn trống làm người dùng tưởng hệ thống không ghi gì |
| **O16** | Web dashboard cho Owner/Manager | ⚠️ **phần khung** | `OrgOverview.tsx` — 2 bảng theo vai trò. Số liệu công/tiền chờ O2 có bản ghi (cần O3) |
| **O3–O10, O12–O15, O17** | Chấm công lai → Lương tháng | 📋 | Chặn ở backend, không phải ở web |

🔴 **Ma trận bảng công tổ chức (người × ngày) — thứ Owner thực sự muốn nhìn — chưa có.**
Chặn ở đúng một chỗ: `entries` đã có `organization_id` nhưng **chưa có nguồn sinh bản ghi**
(thiếu loại công cấp tổ chức ở app/O3). Không phải bỏ sót.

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
