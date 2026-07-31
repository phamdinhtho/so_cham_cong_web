import { getTranslations } from 'next-intl/server'
import { Link } from '@/i18n/navigation'
import { resolveAppMode } from '@/lib/mode-server'
import s from './PersonalScopeNotice.module.css'

/**
 * Cảnh báo **"trang này đang hiện dữ liệu Cá nhân, không phải của tổ chức"**.
 *
 * ## 🔴 Chỉ còn dùng ở `/reconcile` — đã RÚT khỏi `/entries` 2026-07-31
 *
 * (`org_attendance_entry` W6.) `/entries` **giờ rẽ theo chế độ** và có màn chấm công
 * đội thật, nên hiện dải băng này ở đó sẽ **nói sai**: người ở chế độ Tổ chức không
 * bao giờ tới nhánh cá nhân của route đó nữa.
 *
 * Còn **một** màn chưa có bản tổ chức: `/reconcile` (Đối soát). Khi nó có, component
 * này **hết lý do tồn tại** và nên bị xoá, không phải giữ lại "cho chắc".
 *
 * ## Vì sao cần
 *
 * `/reconcile` **không biết chế độ Tổ chức tồn tại**. Nav (`APP_NAV`) là mảng hằng và
 * `AppShell` render thẳng, không lọc theo chế độ. Nên người đang ở chế độ Tổ chức
 * thấy:
 *
 * | Mục nav | Hiển thị |
 * |---|---|
 * | Tổng quan · Tổ chức · Thiết lập · **Chấm công** | dữ liệu **tổ chức** |
 * | Đối soát | dữ liệu **cá nhân** ⚠️ |
 *
 * 4/5 mục đổi theo chế độ, 1 mục không — và **không có gì nói cho người dùng biết**.
 * Đây không phải "chưa làm O3", đây là một màn hình đang **nói sai ngữ cảnh**.
 *
 * (Bản trước của bảng này ghi 3/5 và liệt "Chấm công" vào nhóm cá nhân — hết đúng từ
 * 2026-07-31.)
 *
 * ## Vì sao chỉ là một dải băng, không phải chặn hay chuyển hướng
 *
 * Dữ liệu cá nhân của người đó **có thật và vẫn đúng** — cùng một tài khoản vừa tự
 * chấm công cho mình, vừa là nhân sự của tổ chức (xem `lib/mode.ts`). Chặn lại là
 * lấy mất một thứ đang chạy được. Vấn đề duy nhất là **người dùng không biết mình
 * đang xem gì**, nên lời giải đúng là *nói ra*, không phải *cấm*.
 *
 * ⚠️ Đây là giải pháp **tạm**, và nó đang co lại đúng như dự kiến.
 *
 * Bản trước ghi *"backend hiện chưa nhận `?scope=org` cho `/entries`"* — **hết đúng**:
 * `?scope=org` chạy trên cả 4 endpoint `/entries` từ 2026-07-31 (`org_entries`, api
 * 13/13), và `/entries` đã có màn tổ chức (`org_attendance_entry`). Lời hứa cũ ở đây
 * — *"lúc đó dải băng này phải được **thay** bằng dữ liệu tổ chức chứ không phải giữ
 * thêm"* — đã được thực hiện cho `/entries`. Còn `/reconcile`.
 *
 * Là **Server Component**: chỉ đọc chế độ rồi render chữ, không có tương tác nào —
 * nên không gánh thêm gì cho bundle client.
 */
export async function PersonalScopeNotice({ locale }: { locale: string }) {
  // Chế độ Cá nhân là đường đi thường gặp: không hiện gì cả, đừng làm ồn.
  if ((await resolveAppMode()) !== 'org') return null

  const t = await getTranslations({ locale, namespace: 'common' })

  return (
    <div className={s.notice} role="status">
      <strong>{t('personalScopeTitle')}</strong>
      <p className={s.hint}>
        {t.rich('personalScopeHint', {
          org: (chunks) => <Link href="/org">{chunks}</Link>,
        })}
      </p>
    </div>
  )
}
