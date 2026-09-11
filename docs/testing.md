# Testing

## Bốn lớp kiểm — mỗi lớp bắt một nhóm lỗi khác nhau

| Lớp           | Lệnh                           | Cần gì để chạy                       | Bắt được                                        |
| ------------- | ------------------------------ | ------------------------------------ | ----------------------------------------------- |
| Kiểu + render | `typecheck` · `build` · `lint` | không                                | lỗi kiểu, route không prerender được            |
| **Đơn vị**    | **`npm test`** (Vitest)        | **không**                            | **phép tính tiền, luật vai trò, ca biên**       |
| Trang thật    | `smoke:org-pages`              | web `:3000` + backend `:3002` + seed | 500, số sai, nút sai vai                        |
| **Trình duyệt** | **`npm run test:e2e`** (Playwright) | **web `:3000` + backend `:3002`** | **vị trí GPS, vòng poll, trạng thái sau fetch** |

🔴 **Không lớp nào thay được lớp nào.** Lỗi 500 ở `/activity` (31/07) lọt qua
cả `typecheck`, `build`, `lint`, `check:messages` — cả bốn đều xanh — vì kiểu
là **lời khai**, không phải sự thật về JSON chạy tới. Ngược lại, `smoke` cần 2
server + dữ liệu seed nên không ai chạy nó khi sửa một dòng công thức, và ca
biên (`unit_rate = 0`, thực nhận âm) thì nó không với tới.

## Lớp đơn vị — Vitest (thêm 2026-08-02)

```bash
npm test         # vitest run — 126 ca / 5 file, ~0,6 giây, không cần server
npm run test:watch
```

Quyết định + phạm vi: [adr/005-vitest-unit-tests.md](adr/005-vitest-unit-tests.md).
Tóm tắt: **chỉ hàm thuần trong `src/lib/`**, không config, không `globals`,
test colocate cạnh file nguồn.

| File test                | Ca  | Khoá cái gì                                                                                                          |
| ------------------------ | --- | -------------------------------------------------------------------------------------------------------------------- |
| `stats.test.ts`          | 62  | `netIncomeFrom` · `monthlySalaryIncome` · `resolveUnitRate` — 3 hàm tự khai là _"nguồn DUY NHẤT"_ của phép tính tiền |
| `org.test.ts`            | 29  | **4 danh sách vai trò** + 11 predicate · `computeHeadcount` · `computeOrgAlerts`                                     |
| `org-allowances.test.ts` | 16  | `null ≠ 0` cho phụ cấp · **uỷ quyền** cho `stats.ts` còn nguyên                                                      |
| `org-rates.test.ts`      | 11  | `parseRateInput` — `0` ≠ ô trống                                                                                     |
| `org-absences.test.ts`   | 8   | đếm ngày vắng → nối thẳng vào `monthlySalaryIncome`                                                                  |

🔴 **Nhóm `org-*` bổ sung 2026-08-02 vì cùng một cái bẫy nằm ở hai tầng.**
`stats.test.ts` khoá luật _"đơn giá `0` phải thắng mặc định, đừng dùng `||`"_ ở
tầng **tính**; `parseRateInput` mang đúng cái bẫy đó ở tầng **nhập**, và
`deductedDayCount` nuôi thẳng tham số `deductedDays` của `monthlySalaryIncome`.
Test đầu vào mà không test thứ tính ra đầu vào là khoá nửa sợi dây.

📌 **Quy tắc thêm ca mới**: mỗi chỗ docstring viết 🔴 _"đừng làm X"_ phải có một
ca **chứng minh X sai**. Ví dụ đang có: đơn giá riêng `0` phải thắng đơn giá mặc
định (bẫy `override || unit_rate`); `netIncomeFrom` cho số **âm** còn
`monthlySalaryIncome` **kẹp** về 0 — hai hàm cạnh nhau, ngược luật nhau, và
trước đây không có gì giữ chúng khỏi bị "sửa cho đối xứng".

⚠️ **Không test được component.** 97 component trong `src/components/`, phần lớn
là **React Server Component** — React Testing Library không render được async
RSC. Đừng cài RTL rồi mới phát hiện.

## Lớp trình duyệt — Playwright (thêm 2026-09-11)

```bash
npm run test:e2e           # cần CẢ HAI server đang chạy; 10 ca, ~60 giây
npx playwright test e2e/org-qr.spec.ts
```

Nó **không** tự khởi động server (backend là repo khác, và một `webServer` tự bật
sẽ biến lỗi *"quên chạy backend"* thành *"test đỏ không rõ lý do"*). Thiếu server ⇒
`e2e/global-setup.ts` báo ngay một lần, thay vì 10 ca cùng đỏ vì một nguyên nhân.

**Vì sao cần lớp này khi đã có 3 lớp trên.** Vitest chạy hàm thuần;
`smoke-org-pages.mjs` tải HTML thật nhưng **không chạy JavaScript của trình duyệt**.
Cả hai vì thế mù với đúng nhóm hành vi mà đợt 2 của `org_qr_clock` sinh ra:

| Ca | Chỉ lớp này thấy được |
| --- | --- |
| `navigator.geolocation` | Playwright **lái được** vị trí (`grantPermissions` + `setGeolocation`) |
| vòng poll theo `expires_in_seconds` | đếm request thật sau khi chờ qua mốc |
| trạng thái chỉ xuất hiện sau một lượt fetch phía client | lỗi ngoài bán kính, quyền bị từ chối |

🔴 **Ba lỗi thật bị bắt ngay trong lượt viết file này**, cả ba đều xanh ở cả bốn
lệnh verify: (1) `ORG_056`→`ORG_065` có câu tiếng Việt nhưng **không** được đăng ký
trong `KNOWN_ERROR_CODES`, nên mười lỗi hiện ra là *"Đã có lỗi xảy ra"*;
(2) `updateOrgSettings` khai `qr_mode` + ba công tắc + `preset` **ở kiểu tham số**
nhưng quên trải chúng vào body ⇒ cả khối "Chế độ vận hành" gửi body rỗng và **không
làm gì**; (3) `e2e/*.spec.ts` lọt vào `vitest run` (đã chốt ranh giới bằng
`vitest.config.ts`: `*.test.ts` của vitest, `*.spec.ts` của Playwright).

⚠️ **Bộ này GHI vào DB thật.** Nó đổi chế độ mã QR, ba công tắc vận hành và tạm đổi
vai của Chủ. `afterAll` trả lại nguyên trạng, và `restoreOrg` đi thẳng SQL chứ không
qua `PATCH /organizations` — việc **dọn dẹp** không được phép thất bại vì một luật
nghiệp vụ. Một lượt chạy đứt giữa chừng vẫn có thể để lại trạng thái lạ, và lượt sau
sẽ coi trạng thái đó là "gốc": nếu nghi ngờ, kiểm `organizations` bằng SQL trước.

⏱️ Token ký ra sống **15 phút**; mỗi file spec đúc riêng một cái.

### ⛔ Playwright KHÔNG kiểm được — những việc này cần MÁY THẬT

| Việc | Vì sao máy ảo/trình duyệt không thay được |
| --- | --- |
| **Quét mã bằng hai thiết bị** — tablet hiện mã, điện thoại quét, ra bản ghi công | Cần camera thật + `mobile_scanner`; đây là **vòng khép kín duy nhất** chứng minh mã trên màn web giải mã được bằng app |
| **Mã ở chế độ tối** có quét được không | Nền `--qr-plate` cố ý **không** đổi theo theme; chỉ máy quét thật trả lời được độ tương phản đủ hay chưa |
| **Mã cố định in ra giấy** rồi dán tại chỗ | Chất lượng in + phản quang — không mô phỏng được |
| **Geofence với GPS thật** (trôi vị trí, trong nhà, độ chính xác kém) | Playwright cấp một toạ độ **hoàn hảo**; ca thật là toạ độ lệch 30–80 m trong nhà |
| **`navigator.geolocation` trên HTTPS thật** (Vercel) | `localhost` được miễn secure-context, nên đường production **không** nằm trong phạm vi bộ này |
| **`GeoFixService` của app trên máy thật** | Lỗi treo 11/09 là do kênh nền tảng của `geolocator`; `flutter test` giả lập nó, máy ảo thì đã dựng lại được một lần — máy thật là lượt xác nhận cuối |

⚠️ Screenshot test chỉ trả lời _"có đổi so với ảnh gốc không"_ — nó không biết
bố cục đẹp hay xấu, nên **không xoá được lượt kiểm bằng mắt đầu tiên**; nó khoá
lại để lần 2→n không hỏng âm thầm. Và ảnh gốc **gắn với máy** (font Windows ≠
font CI Linux) — chạy trên CI thì phải sinh ảnh gốc trong Docker. Bộ hiện tại
**chưa** có ca screenshot nào, nên các task verify thủ công về bố cục · tràn chữ ·
`@media print` · sáng/tối (`W6`, `W9`–`W12`, `W15`, `T20`) **vẫn còn treo**.

## Không dùng

- Không Storybook — không component nào trong repo đủ phức tạp để cần
  catalog riêng; nếu `so_cham_cong_design_system` một ngày được consume
  thật (hiện tại chỉ là JSX tham khảo, xem `../CLAUDE.md`), đánh giá lại.
- Coverage target: không đặt số cố định — khớp cách 2 repo backend/app còn
  lại trong workspace vận hành (test theo nhu cầu, không ép %).

## ⚠️ `npm run format` format TOÀN REPO — đừng chạy nó để dọn file của mình

Repo hiện **chưa** prettier-clean: chạy `npm run format` một lần ngày 02/08 đã
sửa **25 file không liên quan** (`OrgDayEntries.tsx` 117 dòng,
`entries-csv/route.ts` 35 dòng…) và phải `git checkout` hoàn lại. Prettier chạy
đúng, chỉ là repo có sẵn chỗ lệch.

Dọn file mình vừa sửa thì gọi thẳng:

```bash
npx prettier --write <đường dẫn cụ thể>
```

Muốn dọn cả repo thì làm ở **một commit riêng, không lẫn với thay đổi khác**.

## Test component có gọi API (khi đó xảy ra)

Mock ở tầng network (MSW, xem [api-integration.md](api-integration.md)
"Mock cho dev/test") — không mock module `src/lib/api.ts` bằng
`vi.mock`/`jest.mock`, để test còn bắt được lỗi thật trong cách gọi
`fetch` (URL sai, thiếu `credentials: 'include'`, parse response sai
shape).

## Accessibility testing

ESLint đã cấu hình (`eslint.config.mjs`, `eslint-config-next/core-web-vitals`

- `eslint-config-next/typescript`) — `eslint-config-next` đã tự bao gồm
  `eslint-plugin-jsx-a11y` (không cần cài/khai báo riêng), chạy qua
  `npm run lint`. Checklist a11y thủ công bổ sung (không tự động hoá được)
  vẫn ở `.claude/commands/review.md`.

## 🔴 Có một lớp kiểm TỰ ĐỘNG cho trang — thêm 2026-07-31

`npm run smoke:org-pages` (`scripts/smoke-org-pages.mjs`) — **tải HTML thật** của các
trang chế độ Tổ chức rồi kiểm nội dung. **52 ca**, chạy trong ~5 giây.

⚠️ **Đừng pipe output qua `head`/`sed`** — SIGPIPE giết tiến trình giữa chừng, `finally`
không chạy, và tổ chức bị **kẹt ở vai vừa đổi** (đã xảy ra 2026-08-01: Owner bị bỏ lại
ở `MANAGER`). Ghi ra file rồi đọc file.

### Vì sao nó tồn tại

Ba feature (`org_entries` → `org_attendance_entry` → `org_activity_log`) đã ship với
bước verify cuối ghi _"web không có test runner nên chỉ chủ dự án kiểm được"_. Câu đó
**đúng một nửa**, và nửa sai của nó tốn một lỗi thật:

> `/activity` **trả 500** ngay lần tải đầu tiên. `typecheck` ✅ `build` ✅ `lint` ✅
> `check:messages` ✅ — **cả bốn đều xanh**. Nguyên nhân: shape của `paginated()` bị
> **đoán** từ chữ ký hàm thay vì đọc thân hàm, nên `apiFetch` trả về một mảng còn code
> đọc `.data.length`.

Một kiểu TypeScript là **lời khai**, không phải sự thật về JSON chạy tới. Chỉ có tải
trang thật mới bắt được.

### Nó kiểm được gì

Lỗi 500 · con số sai (đơn giá riêng 420k, dấu gạch vs `0`) · chữ sai · **nút/ô hiện sai
vai** (Kế toán không có ô nhập, Quản lý không có nút Xuất, Nhân sự không có ô lọc) ·
hai câu rỗng có bị gộp không · bản `en` có lẫn tiếng Việt không.

### 🔴 Hai bẫy đã tự sập vào mặt mình — đọc trước khi thêm ca mới

1. **Ca kiểm hết hạn theo lịch.** Khối `/slip` + `/reconcile` lúc đầu neo vào **hôm
   nay**, trong khi dữ liệu demo nằm ở tháng 7. Sang 1/8 chúng bắt đầu chạy trên trang
   **rỗng** — và **vẫn xanh**, vì phần lớn là assert _phủ định_ (`!includes('3.037.500')`);
   trang trắng cũng thoả. Bây giờ kỳ được neo theo `max(date)` của bản ghi công tổ chức.
   → **Mỗi assert phủ định phải đi kèm một assert khẳng định** ("trang có số tiền"), nếu
   không nó chỉ là một dòng chữ xanh.
2. **Đừng phụ thuộc vào dữ liệu người khác gieo.** Ca "phiếu có dòng Tạm ứng" đỏ vì bảng
   `advance_deductions` trống, chứ không phải vì sản phẩm sai. Giờ script **tự tạo** khoản
   đó qua API thật rồi xoá trong `finally` — và nhờ gọi API thật, nó chứng minh luôn đường
   ghi chạy được end-to-end.

### Nó KHÔNG kiểm được — vẫn cần mắt người

Bố cục · tràn chữ · `@media print` (phiếu công in ra giấy) · chế độ sáng/tối · Excel mở
CSV có lỗi font tiếng Việt không.

### Đăng nhập bằng cách nào

**Không dùng mật khẩu.** Tài khoản Owner trên UAT là tài khoản thật của chủ dự án. Script
**ký một access token** bằng đúng `create_access_token` của backend (khuôn
`so_cham_cong_backend/scripts/smoke-org-scope.js`) rồi gắn vào cookie `access_token`;
`scc_mode=org` để ép chế độ Tổ chức.

Đổi vai bằng SQL — vai tổ chức đọc **live** từ DB mỗi request, không nằm trong JWT, nên
một token dùng được cho cả 4 vai. `finally` **luôn** trả vai gốc.

### Cần gì để chạy

**Cả hai server**: web `:3000` và backend `:3002`. Và dữ liệu:

```bash
cd ../so_cham_cong_backend
node scripts/seed-o19-demo.js             # 3 loại công · 4 nhân sự · 35 bản ghi
node scripts/seed-o19-demo.js --activity  # sinh dòng nhật ký bằng API thật
```
