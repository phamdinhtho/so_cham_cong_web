'use client'

import type { ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'
import s from './WorkSlip.module.css'

/**
 * Ô "không có số", **khác** ô có số `0`.
 *
 * Dấu gạch ngang (U+2014) chứ không phải chuỗi rỗng: ô trống trên giấy in đọc như
 * *"quên điền"*, còn dấu gạch đọc như *"chỗ này không có số"* — và người xem phiếu
 * đang cầm bút chuẩn bị ký.
 */
const DASH = '—'

/**
 * Tổng của kỳ mà phiếu công cần — **hình dạng tối thiểu**, không phải `PeriodStats`.
 *
 * Ba field đầu **bắt buộc**: một phiếu công không có tổng công / tổng giờ thì không
 * phải phiếu công. Bốn field sau **tuỳ chọn** vì phiếu công cấp tổ chức chưa có chúng
 * (xem docstring của prop `stats`).
 *
 * `PeriodStats` của chế độ Cá nhân **thoả** interface này (mọi field đều có, đều là
 * `number`), nên `/slip` truyền nguyên `stats` như trước — không đổi một dòng nào.
 */
export interface WorkSlipTotals {
  totalWorkUnits: number
  totalHours: number
  totalIncome: number
  /** Vắng hoặc `0` → không render dòng. Ngày nghỉ là khái niệm **cá nhân** (P7). */
  dayOffCount?: number
  /** Vắng hoặc `0` → không render dòng. Tạm ứng cấp tổ chức là **O9**, chưa có. */
  totalAdvances?: number
  totalDeductions?: number
  /** 🔴 Vắng → **không render dòng** "Thực nhận". Xem lý do tại chỗ render. */
  netIncome?: number
}

export interface WorkSlipRow {
  id: string
  date: string
  workTypeName: string
  hours: number
  /**
   * 🔴 `undefined` → in **dấu gạch**, không phải `0` (nới kiểu 2026-07-31, O19).
   *
   * Ở tổ chức, một bản ghi trỏ tới loại công **đã xoá khỏi danh mục** thì không quy
   * đổi được ra số công — và `0` công là một tuyên bố khác hoàn toàn với *"không biết
   * là bao nhiêu công"*. Trên phiếu hai bên ký, cái gạch buộc họ hỏi nhau; con số `0`
   * thì trôi qua.
   *
   * Đường Cá nhân luôn truyền số (`standard_hours <= 0` đã quy về `0` từ trước ở
   * `slip/page.tsx`) nên không đổi hành vi gì.
   */
  workUnits?: number
  /** `undefined` = không được xem tiền, hoặc không biết đơn giá → in dấu gạch. */
  income?: number
  workplaceName: string | null
  note: string | null
}

/**
 * Phiếu công in được (P11).
 *
 * Client Component **chỉ** vì cần `window.print()` — mọi con số đã tính xong ở
 * server. Không có state nào ngoài việc bấm In.
 *
 * Bố cục theo đúng P11: đầu phiếu (tên người, kỳ + khoảng ngày) → bảng theo ngày →
 * dòng tổng → **chỗ ký của hai bên**. Chỗ ký là thứ khiến nó khác CSV: phiếu này
 * để **in ra giấy cho hai bên ký**, đó là chứng từ khi tranh chấp công.
 */
export function WorkSlip({
  locale,
  personName,
  periodLabel,
  spanStart,
  rows,
  stats,
  hideMoney,
  showWorkplaceColumn,
  toggleMoneyHref,
  canToggleMoney = true,
  backHref = '/reconcile',
  backLabel,
  toolbarExtra,
}: {
  locale: string
  personName: string
  periodLabel: string
  spanStart: string
  rows: WorkSlipRow[]
  /**
   * Tổng của kỳ.
   *
   * 🔴 **Nới kiểu 2026-07-31 (O19)**: nhận `WorkSlipTotals` thay vì `PeriodStats`.
   * `PeriodStats` **vẫn gán được** (nó có đủ mọi field, đều bắt buộc) nên đường Cá
   * nhân không đổi gì — nhưng phiếu công **cấp tổ chức** thì 4 field cuối **không có
   * tương đương**: ngày nghỉ là khái niệm cá nhân (P7), còn tạm ứng/khoản trừ/thực
   * nhận của tổ chức là **O9** và chưa tồn tại.
   *
   * Vắng một field = **không render dòng đó**, khác hẳn render `0`.
   */
  stats: WorkSlipTotals
  hideMoney: boolean
  showWorkplaceColumn: boolean
  /**
   * Link của nút bật/tắt ẩn tiền. Bỏ trống → khuôn Cá nhân (`/slip?anchor=…`).
   *
   * Vẫn là **link, không phải state**: người dùng in hai bản (một có tiền để giữ, một
   * không có tiền để gửi), nên URL phải chia sẻ được và back/forward phải đúng.
   */
  toggleMoneyHref?: string
  /**
   * `false` → **không render** nút bật/tắt tiền.
   *
   * 🔴 Dành cho **Quản lý** ở chế độ Tổ chức: họ không nằm trong
   * `ROLES_THAT_SEE_MONEY`, nên backend **xoá hẳn field tiền khỏi response**
   * (`strip_money`). Một nút "Hiện tiền" bấm vào không ra tiền thì tệ hơn là không có
   * nút — nó khiến người dùng tưởng mình bấm sai chứ không phải mình không có quyền.
   */
  canToggleMoney?: boolean
  /** Nơi nút "quay lại" trỏ về. Cá nhân về `/reconcile`, Tổ chức về `/overview`. */
  backHref?: string
  /** Chữ của nút quay lại. Bỏ trống → `slip.backToReconcile`. */
  backLabel?: string
  /**
   * Nội dung thêm vào **trong** thanh công cụ (chỗ chọn nhân sự của O19).
   *
   * 📌 Phải đặt trong `.toolbar` chứ không phải cạnh `<WorkSlip>`: `@media print` của
   * module này đã ẩn `.toolbar`, nên mọi thứ ở trong tự động không lên giấy. Render ở
   * ngoài thì phải viết luật in thứ hai — và luật in là thứ chỉ phát hiện sai khi đã
   * tốn một tờ giấy.
   */
  toolbarExtra?: ReactNode
}) {
  const t = useTranslations('slip')

  const money = new Intl.NumberFormat(locale)
  const decimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 })
  const ddMM = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`

  /*
    Rút ra biến cục bộ để TS thu hẹp kiểu được qua ranh giới JSX — bốn field này
    `number | undefined` (xem `WorkSlipTotals`).

    Ba field đầu kiểm bằng **truthiness**: một lần kiểm bắt cả `undefined` (tổ chức
    chưa có khái niệm đó) lẫn `0` (có khái niệm nhưng kỳ này bằng không) — cả hai
    đều **không render dòng**, nên gộp chúng là đúng chứ không phải lười. Một dòng
    "Ngày nghỉ: 0" hay "Đã ứng: 0 đ" chỉ là rác trên tờ giấy.

    ⚠️ `netIncome` thì **khác**, kiểm bằng `=== undefined`. `netIncome === 0` là con
    số **có nghĩa** ở Cá nhân — *"đã ứng hết, chủ không còn nợ gì"* — và đó chính là
    thông tin quan trọng nhất trên phiếu. Ẩn nó đi mới là sai.
  */
  const { dayOffCount, totalAdvances, totalDeductions, netIncome } = stats

  return (
    <div className={s.page}>
      {/* Thanh công cụ — `noPrint` nên không xuất hiện trong PDF. */}
      <div className={s.toolbar}>
        <button className={s.printBtn} type="button" onClick={() => window.print()}>
          {t('print')}
        </button>
        {/*
          Bật/tắt ẩn tiền bằng URL chứ không state: người dùng in ra 2 bản (một bản
          có tiền để giữ, một bản không có tiền để gửi) thì link chia sẻ được và
          back/forward hoạt động đúng.
        */}
        {canToggleMoney ? (
          <Link
            className={s.toggleLink}
            href={toggleMoneyHref ?? `/slip?anchor=${spanStart}${hideMoney ? '' : '&hideMoney=1'}`}
          >
            {hideMoney ? t('showMoney') : t('hideMoney')}
          </Link>
        ) : null}
        <Link className={s.toggleLink} href={backHref}>
          {backLabel ?? t('backToReconcile')}
        </Link>
        {toolbarExtra}
      </div>

      <article className={s.sheet}>
        <header className={s.header}>
          <h1 className={s.title}>{t('title')}</h1>
          <dl className={s.meta}>
            <dt>{t('person')}</dt>
            <dd>{personName}</dd>
            <dt>{t('period')}</dt>
            <dd>{periodLabel}</dd>
          </dl>
        </header>

        {rows.length === 0 ? (
          <p className={s.empty}>{t('empty')}</p>
        ) : (
          <table className={s.table}>
            <thead>
              <tr>
                <th scope="col">{t('colDate')}</th>
                <th scope="col">{t('colWorkType')}</th>
                {showWorkplaceColumn ? <th scope="col">{t('colWorkplace')}</th> : null}
                <th scope="col" className={s.numCol}>
                  {t('colHours')}
                </th>
                <th scope="col" className={s.numCol}>
                  {t('colWorkUnits')}
                </th>
                {/* Cột tiền biến mất hoàn toàn khi ẩn — KHÔNG phải để trống. Một cột
                    rỗng vẫn tiết lộ "ở đây có tiền", và làm bảng in ra lệch. */}
                {hideMoney ? null : (
                  <th scope="col" className={s.numCol}>
                    {t('colIncome')}
                  </th>
                )}
                <th scope="col">{t('colNote')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>{ddMM(row.date)}</td>
                  <td>{row.workTypeName}</td>
                  {showWorkplaceColumn ? <td>{row.workplaceName ?? ''}</td> : null}
                  <td className={s.numCol}>{decimal.format(row.hours)}</td>
                  <td className={s.numCol}>
                    {row.workUnits === undefined ? DASH : decimal.format(row.workUnits)}
                  </td>
                  {hideMoney ? null : (
                    <td className={s.numCol}>
                      {row.income === undefined ? DASH : money.format(Math.round(row.income))}
                    </td>
                  )}
                  <td className={s.noteCol}>{row.note ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <section className={s.totals}>
          <div className={s.totalRow}>
            <span>{t('totalWorkUnits')}</span>
            <strong>{decimal.format(stats.totalWorkUnits)}</strong>
          </div>
          <div className={s.totalRow}>
            <span>{t('totalHours')}</span>
            <strong>{decimal.format(stats.totalHours)}</strong>
          </div>
          {dayOffCount ? (
            <div className={s.totalRow}>
              <span>{t('dayOffCount')}</span>
              <strong>{dayOffCount}</strong>
            </div>
          ) : null}

          {hideMoney ? null : (
            <>
              <div className={s.totalRow}>
                <span>{t('totalIncome')}</span>
                <strong>{money.format(Math.round(stats.totalIncome))}</strong>
              </div>
              {totalAdvances ? (
                <div className={s.totalRow}>
                  <span>{t('totalAdvances')}</span>
                  <strong>− {money.format(Math.round(totalAdvances))}</strong>
                </div>
              ) : null}
              {totalDeductions ? (
                <div className={s.totalRow}>
                  <span>{t('totalDeductions')}</span>
                  <strong>− {money.format(Math.round(totalDeductions))}</strong>
                </div>
              ) : null}
              {/*
                🔴 `netIncome === undefined` → KHÔNG render dòng này, khác hẳn render
                một con số (2026-07-31, O19).
                Với phiếu công **cấp tổ chức**, tạm ứng/khoản trừ của tổ chức là **O9**
                và chưa tồn tại. Nếu ta cứ in "Thực nhận = tổng thu nhập" thì con số
                không sai về phép tính, nhưng nó **hàm ý** *"đã trừ tạm ứng và không
                có"* — trong khi thật ra sản phẩm **chưa theo dõi tạm ứng cấp tổ chức**.
                Trên một tờ giấy thợ mang về để đối soát nợ, hàm ý đó là điều tệ nhất.
              */}
              {netIncome === undefined ? null : (
                <div className={s.netRow}>
                  <span>{t('netIncome')}</span>
                  <strong>{money.format(Math.round(netIncome))}</strong>
                </div>
              )}
            </>
          )}
        </section>

        {/*
          Chỗ ký hai bên — thứ khiến phiếu này khác CSV. Phiếu để IN RA GIẤY cho hai
          bên ký, và đó là chứng từ khi tranh chấp công.
        */}
        <section className={s.signatures}>
          <div className={s.signBox}>
            <span className={s.signLabel}>{t('signWorker')}</span>
            <span className={s.signLine} />
          </div>
          <div className={s.signBox}>
            <span className={s.signLabel}>{t('signEmployer')}</span>
            <span className={s.signLine} />
          </div>
        </section>
      </article>
    </div>
  )
}
