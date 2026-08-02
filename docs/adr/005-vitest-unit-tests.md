# ADR 005 — Vitest cho hàm thuần trong `src/lib/`

- **Ngày**: 2026-08-02
- **Trạng thái**: Accepted

## Ngữ cảnh

Repo đi tới đây **không có test runner** nào, và điều đó từng là quyết định
đúng: giai đoạn 1 là 4 trang tĩnh, `typecheck` + `build` + `lint` đủ.

Giai đoạn 3 đổi bản chất bài toán. `src/lib/stats.ts` giờ chứa **phép tính
tiền của cả hai chế độ**, và ba hàm trong đó tự khai trong docstring rằng
chúng là _"nguồn DUY NHẤT"_:

| Hàm                     | Ai dùng                                               | Sai thì sao                                   |
| ----------------------- | ----------------------------------------------------- | --------------------------------------------- |
| `netIncomeFrom()`       | `/stats` · `/reconcile` · `/slip` (cá nhân + tổ chức) | sai số thực nhận trên chứng từ hai bên sắp ký |
| `monthlySalaryIncome()` | `/reconcile` · `/slip` · `/overview` (O17)            | sai lương tháng của kế toán/bảo vệ            |
| `resolveUnitRate()`     | mọi phép tính thu nhập                                | sai đơn giá mọi buổi có gán nơi làm việc      |

Docstring của `netIncomeFrom` ghi lại **3 lỗi lệch số đã xảy ra thật** vì tính
lại ở chỗ thứ hai — và người dùng phát hiện đúng lúc mang số đi đối soát với
chủ. Việc gom về một hàm đã chặn được lỗi _nhân bản_; nó **không** chặn được
lỗi trong chính hàm đó.

Hai lớp kiểm hiện có đều **không** chạm tới nhóm này:

- `npm run build` / `typecheck` — kiểm kiểu, không kiểm số. `standard_hours = 0`
  chia ra `Infinity` là hợp kiểu.
- `npm run smoke:org-pages` — tải HTML thật, nhưng cần **cả hai server** + dữ
  liệu seed, và nó kiểm _một_ bộ số của _một_ tổ chức demo. Ca biên
  (`baseSalary = 0`, ứng quá tay ra số âm, `unit_rate = 0`) không có trong seed
  và sẽ không bao giờ có.

Chính `docs/testing.md` đã hẹn trước tình huống này: _"khi giai đoạn 2 bắt đầu
— gọi backend, có logic thật cần test — đề xuất Vitest, xác nhận lại ở một ADR
trước khi cài"_. Đây là ADR đó.

## Các lựa chọn đã xét

1. **Không thêm gì, dựa vào `smoke:org-pages`** — rẻ nhất, và nó thật sự đã bắt
   được một lỗi 500 mà cả 4 lệnh xanh đều bỏ lọt. Nhưng nó cần 2 server đang
   chạy + DB có dữ liệu, nên không ai chạy nó khi sửa một dòng công thức; và
   ca biên thì nó không với tới.
2. **Vitest, chỉ cho hàm thuần trong `src/lib/`** — 1 devDependency, không
   config, không jsdom, không mock. Chạy `< 1s`, không cần server, không cần DB.
3. **Vitest + React Testing Library cho component** — không chọn, xem "Hệ quả".
4. **Jest** — cần babel/SWC transform config riêng cho TS trong dự án Next; các
   file cần test lại là TS thuần không JSX, tức phần cấu hình nặng nhất của Jest
   phục vụ đúng cái ta không dùng.

## Quyết định

Chọn **(2)**: `vitest` làm devDependency duy nhất, phạm vi ban đầu là **hàm
thuần trong `src/lib/`**, bắt đầu bằng `stats.ts`.

- **Không** `vitest.config.ts` — mặc định của Vitest đã đúng cho `.ts` thuần.
  Thêm config khi (và chỉ khi) có nhu cầu thật.
- **Không** `globals: true` — test import `describe`/`it`/`expect` tường minh từ
  `vitest`, nên `tsc --noEmit` hiểu được mà không phải thêm `types` vào
  `tsconfig.json`.
- Test **colocate** cạnh file nguồn (`src/lib/stats.test.ts`), import tương đối
  `./stats` — không cần plugin resolve alias `@/`.
- Ca test bám vào **docstring đã có**. `monthlySalaryIncome` có sẵn một bảng 6
  dòng trong comment; nó được chép thành 6 ca. Nơi nào code viết 🔴 _"đừng làm
  X"_ thì có một ca test chứng minh X sai — test khoá lại **ý định**, không phải
  hành vi tình cờ.

## Hệ quả

**Được:**

- `npm test` chạy độc lập — không server, không DB, không seed. Lệnh verify của
  repo thành `typecheck && build && lint && test`.
- Ca biên thành thứ **kiểm được**: `unit_rate = 0` phải thắng đơn giá mặc định
  (bẫy `||` mà docstring cảnh báo), thực nhận **âm** không bị kẹp về 0, lương
  tháng **có** bị kẹp về 0 — hai hàm cạnh nhau, ngược luật nhau, và trước đây
  không có gì giữ chúng khỏi bị "sửa cho đối xứng".

**Mất / chấp nhận:**

- 🔴 **Không test được component.** 97 component trong `src/components/`, phần
  lớn là **React Server Component** — React Testing Library không render được
  async RSC. Đừng cài RTL rồi mới phát hiện. Bề mặt component thuộc về
  Playwright, một quyết định riêng chưa làm.
- 🔴 **Test này không đóng được task verify thủ công nào** (`W6`, `W9`–`W12`,
  `W15`, `T20`). Chúng kiểm bố cục · tràn chữ · `@media print` · sáng/tối — cần
  trình duyệt thật. Đừng đánh dấu xong vì "đã có test".
- **Rủi ro trôi với app di động vẫn còn.** `stats.ts` khai _"COPY 1:1 từ
  `stats_calculations.dart`"_; test ở đây khoá phía web, nhưng không có gì so hai
  bên. Nếu công thức Dart đổi mà TS không đổi, test này vẫn **xanh** trong khi
  cùng một tài khoản ra hai con số. Chỉ có việc sửa cả hai bên cùng lúc mới chặn
  được — đúng như dòng cảnh báo ở đầu `stats.ts`.
- Không đặt coverage target — khớp cách 3 repo còn lại vận hành (test theo nhu
  cầu, không ép %).
