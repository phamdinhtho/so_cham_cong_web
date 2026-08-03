'use client'

import { Link } from '@/i18n/navigation'
import s from './PrintOptionsBar.module.css'

/**
 * Thanh tuỳ chọn của bản in — `specs/org_signable_timesheet/` (O14), W6.
 *
 * `'use client'` chỉ vì **một** việc: `window.print()`. Công tắc ẩn tiền thì **không** cần
 * client state — nó là một `<Link>` đổi query param.
 *
 * ## 🔴 Công tắc đi qua QUERY PARAM, không phải `useState`
 *
 * `?money=off` là **server** quyết định có tính cột tiền hay không (`page.tsx` truyền
 * `withMoney` vào `buildTimesheetMatrix`). Nếu để `useState` rồi ẩn ở client thì số tiền
 * **vẫn nằm trong HTML** — đúng thứ công tắc này tồn tại để che. Kèm hai lợi ích thật:
 * trạng thái **sống qua lượt in** (bấm In không mất lựa chọn) và link **chia sẻ được**
 * (gửi đúng bản ẩn tiền cho chủ đầu tư).
 *
 * ## 🔴 Vai Quản lý: KHOÁ ở trạng thái "ẩn", không phải bấm được rồi 403
 *
 * Chốt OQ-2. Một nút bấm được rồi báo lỗi là dạy người dùng rằng app hỏng; một công tắc
 * khoá **kèm câu giải thích** nói đúng sự thật — vai đó không xem được tiền, ở đây và ở
 * mọi nơi khác trong app.
 *
 * ## ⚠️ Chuỗi truyền qua PROPS, không `useTranslations`
 *
 * Namespace `orgTimesheetDoc` **cố ý không** nằm trong `clientMessages` của
 * `[locale]/layout.tsx` — thêm vào đó là nhồi payload vào **mọi** trang của app cho một
 * tài liệu mà hầu hết người dùng không mở. Cùng khuôn `NewsletterForm`.
 *
 * ⛔ **`PrintOptionsBar.module.css` KHÔNG có `@media print`.** Thanh này bị ẩn bằng
 * `.bar { display: none }` trong `OrgTimesheetDoc.module.css` — một chỗ giữ toàn bộ luật
 * in của tài liệu.
 */
export function PrintOptionsBar({
  printLabel,
  toggleLabel,
  lockedLabel,
  moneyHidden,
  locked,
  toggleHref,
}: {
  printLabel: string
  toggleLabel: string
  /** Câu giải thích cho vai Quản lý — chỉ hiện khi `locked`. */
  lockedLabel: string
  /** Bản đang xem có đang ẩn tiền hay không. */
  moneyHidden: boolean
  /** `true` = vai không được xem tiền ⇒ công tắc khoá ở "ẩn". */
  locked: boolean
  /** URL của trạng thái **đối nghịch** (giữ nguyên `anchor` + `workplace` đang áp). */
  toggleHref: string
}) {
  return (
    <div className={s.bar}>
      {locked ? (
        /*
         * `<span aria-disabled>` chứ không `<input disabled>`: đây không phải một điều
         * khiển tạm thời không dùng được, mà là một trạng thái **cố định** của vai này —
         * và câu giải thích phải đọc được cho cả trình đọc màn hình.
         */
        <span className={s.locked} aria-disabled="true">
          <span className={s.lockedMark} aria-hidden="true">
            🔒
          </span>
          <span>
            <strong>{toggleLabel}</strong>
            <span className={s.lockedHint}>{lockedLabel}</span>
          </span>
        </span>
      ) : (
        <Link className={s.toggle} href={toggleHref} aria-pressed={moneyHidden}>
          <span className={s.box} aria-hidden="true">
            {moneyHidden ? '☑' : '☐'}
          </span>
          {toggleLabel}
        </Link>
      )}

      {/*
        `<button>` chứ không `<a>`: in là **hành động**, không phải điều hướng. Và
        `window.print()` phải chạy ở client — đây là lý do duy nhất file này `'use client'`.
      */}
      <button className={s.print} type="button" onClick={() => window.print()}>
        {printLabel}
      </button>
    </div>
  )
}
