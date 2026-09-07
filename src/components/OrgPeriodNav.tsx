import { getTranslations } from 'next-intl/server'
import { LinkPendingSwap } from '@/components/LinkPending'
import { Link } from '@/i18n/navigation'
import { hasCustomPayPeriod, monthSpanLabelParts, type DateSpan } from '@/lib/stats'
import s from './OrgPeriodNav.module.css'

/**
 * Nhãn kỳ + nút chuyển kỳ cho **chế độ Tổ chức** — O13 REQ-3 và REQ-4.
 *
 * ## Vì sao là một component chung chứ không copy vào ba màn
 *
 * REQ-3 là *"một quy tắc, ba màn"*: nhãn phải kèm khoảng ngày **khi và chỉ khi** ngày
 * chốt khác tháng dương lịch. Ba bản sao của điều kiện đó sẽ lệch nhau — và bản lệch sẽ
 * là bản **nói sai kỳ** trên một màn có số tiền.
 *
 * ## Trước O13, chế độ Tổ chức không có đường nào xem kỳ đã qua
 *
 * `/overview` cố ý neo hôm nay; `/reconcile` và `/slip` đọc được `?anchor=` từ URL nhưng
 * **không render nút nào**. Nghĩa là bảng công của kỳ vừa đóng không ai mở lại được qua
 * giao diện — đúng lúc người ta cần nó, vì đối soát luôn diễn ra **sau** khi kỳ kết thúc.
 *
 * 📌 Nút dùng lớp global `pillbtn` đã có (giống `ReconcilePanel` của chế độ Cá nhân) —
 * không vẽ nút mới cho một hành vi người dùng đã quen ở màn kia.
 */
export async function OrgPeriodNav({
  locale,
  span,
  payPeriodEndDay,
  prevHref,
  nextHref,
}: {
  locale: string
  span: DateSpan
  payPeriodEndDay: number
  prevHref: string
  nextHref: string
}) {
  const tOrg = await getTranslations({ locale, namespace: 'org' })

  const label = monthSpanLabelParts(span)
  /*
   * ⚠️ Hai khoá **literal**, không ghép động (`periodCustom`/`periodDefault`).
   * `scripts/check-messages.mjs` chỉ dò được khoá literal — một biểu thức như
   * `t(custom ? 'a' : 'b')` sẽ **mất lớp kiểm tra**, và next-intl thì lỗi lúc CHẠY chứ
   * không lúc build.
   */
  const periodLabel = hasCustomPayPeriod(payPeriodEndDay)
    ? tOrg('periodCustom', {
        month: label.month,
        year: label.year,
        start: label.startShort,
        end: label.endShort,
      })
    : tOrg('periodDefault', { month: label.month, year: label.year })

  return (
    <nav className={s.bar} aria-label={periodLabel}>
      <Link className="pillbtn" href={prevHref} aria-label={tOrg('periodPrev')}>
        <LinkPendingSwap>‹</LinkPendingSwap>
      </Link>
      <span className={s.label}>{periodLabel}</span>
      <Link className="pillbtn" href={nextHref} aria-label={tOrg('periodNext')}>
        <LinkPendingSwap>›</LinkPendingSwap>
      </Link>
    </nav>
  )
}
