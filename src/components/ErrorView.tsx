'use client'

import { useTranslations } from 'next-intl'
import { IconAlertTriangle, IconHome, IconRefresh } from '@/components/icons'
import { Link } from '@/i18n/navigation'
import { CONTACT_EMAIL } from '@/lib/nav'
import s from '@/styles/errorPage.module.css'

/**
 * Ruột của mọi trang lỗi trong cây `[locale]` — dùng bởi `[locale]/error.tsx`
 * (khách) và `[locale]/(app)/error.tsx` (đã đăng nhập). Vỏ trang (TopBar hay
 * AppShell) do từng `error.tsx` lo.
 *
 * Dùng lại bố cục của trang 404 (`NotFoundView`): người dùng gặp hai màn này ở
 * cùng một tình huống — bị chặn giữa đường — nên chúng phải trông như anh em,
 * không phải hai thiết kế rời.
 *
 * 🔴 `reset()` chỉ render lại đúng nhánh route đã hỏng, KHÔNG tải lại trang.
 * Nghĩa là nó chữa được lỗi nhất thời (mạng chập, backend vừa restart) và
 * không chữa được lỗi lặp lại — nên luôn có đường thoát thứ hai bên cạnh.
 */

type ErrorViewProps = {
  error: Error & { digest?: string }
  reset: () => void
  /**
   * Đường thoát khi "Thử lại" không ăn thua. `'site'` về trang chủ (khách),
   * `'app'` về Tổng quan — người đã đăng nhập bị ném ra trang marketing là mất
   * ngữ cảnh, họ đang ở giữa công việc.
   */
  exit?: 'site' | 'app'
}

export function ErrorView({ error, reset, exit = 'site' }: ErrorViewProps) {
  const t = useTranslations('errorPage')

  /**
   * Hai lời gọi `t()` chuỗi hằng chứ không `t(exit === 'app' ? ... : ...)`:
   * kiểm tra 5 của `check:messages` chỉ soi được khoá dạng chuỗi hằng, viết
   * kiểu ternary là tự bỏ cả hai khoá ra ngoài tầm kiểm.
   */
  const exitLabel = exit === 'app' ? t('backToApp') : t('backHome')

  return (
    <main className={s.block}>
      <div className={s.icon}>
        <IconAlertTriangle />
      </div>
      <h1 className={s.title}>{t('title')}</h1>
      <p className={s.lead}>{t('lead')}</p>

      {/*
       * `digest` là mã băm Next sinh cho lỗi phía máy chủ và ghi cùng dòng log —
       * đường duy nhất nối màn này với log thật. Bản production CỐ Ý không gửi
       * thông điệp lỗi gốc về trình duyệt, nên đây là tất cả những gì người dùng
       * có thể đọc cho bộ phận hỗ trợ. Lỗi phát sinh phía client thì không có
       * `digest` — khi đó ẩn hẳn khối này thay vì hiện ô trống.
       */}
      {error.digest ? (
        <p className={s.ref}>
          <span>{t('refLabel')}</span>
          <code className={s.refValue}>{error.digest}</code>
        </p>
      ) : null}

      <div className={s.ctaRow}>
        <button type="button" className={s.btnPrimary} onClick={reset}>
          <IconRefresh /> {t('retry')}
        </button>
        <Link className={s.btnSecondary} href={exit === 'app' ? '/overview' : '/'}>
          <IconHome /> {exitLabel}
        </Link>
      </div>

      <p className={s.help}>
        {t('help')} <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
      </p>
    </main>
  )
}
