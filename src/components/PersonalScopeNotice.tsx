import { getTranslations } from 'next-intl/server'
import { Link } from '@/i18n/navigation'
import { resolveAppMode } from '@/lib/mode-server'
import s from './PersonalScopeNotice.module.css'

/**
 * Cảnh báo **"trang này đang hiện dữ liệu Cá nhân, không phải của tổ chức"**.
 *
 * ## Vì sao cần
 *
 * `/entries` và `/reconcile` **không biết chế độ Tổ chức tồn tại** — grep
 * `mode|org|scope` trong hai page đó ra 0 dòng. Nav (`APP_NAV`) là mảng hằng và
 * `AppShell` render thẳng, không lọc theo chế độ. Nên người đang ở chế độ Tổ chức
 * thấy:
 *
 * | Mục nav | Hiển thị |
 * |---|---|
 * | Tổng quan · Tổ chức · Thiết lập | dữ liệu **tổ chức** |
 * | Chấm công · Đối soát | dữ liệu **cá nhân** ⚠️ |
 *
 * 3/5 mục đổi theo chế độ, 2 mục không — và **không có gì nói cho người dùng
 * biết**. Đây không phải "chưa làm O3", đây là hai màn hình đang **nói sai ngữ
 * cảnh**.
 *
 * ## Vì sao chỉ là một dải băng, không phải chặn hay chuyển hướng
 *
 * Dữ liệu cá nhân của người đó **có thật và vẫn đúng** — cùng một tài khoản vừa tự
 * chấm công cho mình, vừa là nhân sự của tổ chức (xem `lib/mode.ts`). Chặn lại là
 * lấy mất một thứ đang chạy được. Vấn đề duy nhất là **người dùng không biết mình
 * đang xem gì**, nên lời giải đúng là *nói ra*, không phải *cấm*.
 *
 * ⚠️ Đây là giải pháp **tạm** cho tới khi có bản ghi công cấp tổ chức (O3): backend
 * hiện chưa nhận `?scope=org` cho `/entries` — `entry.controller.ts` không có
 * `@QueryParam` nào và `entry.service.ts` hard-code `organization_id: null` ở **mọi**
 * truy vấn. Khi O3 xong thì hai trang này mới thật sự có gì để hiện, và lúc đó dải
 * băng này phải được **thay** bằng dữ liệu tổ chức chứ không phải giữ thêm.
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
