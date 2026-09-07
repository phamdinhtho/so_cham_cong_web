'use client'

import { useTranslations } from 'next-intl'
import { useId, useMemo, useState, useTransition } from 'react'
import { bulkAddManagedMembers, type BulkAddResult } from '@/app/[locale]/(app)/org/actions'
import { ButtonSpinner } from '@/components/Spinner'
import { errorMessageKeyForCode } from '@/lib/api-errors'
import { parseMemberPaste, rowsToPaste, type ImportRow } from '@/lib/org-import'
import type { OrgMember } from '@/lib/org'
import s from './OrgBulkImport.module.css'

/**
 * **Nhập nhân sự hàng loạt** bằng cách dán nhiều dòng — epic **O15**.
 *
 * Luật tách dòng và nhận diện trùng nằm ở `src/lib/org-import.ts` (thuần TS);
 * component này chỉ là ô dán + bảng xem trước + nút. Tách vậy vì phần có luật thật
 * thì đáng đọc riêng, còn phần này chỉ là khuôn.
 *
 * ## Vì sao là component riêng chứ không nhét vào `OrgPanel`
 *
 * `OrgPanel` đã 700+ dòng và đang giữ **mọi** thao tác nhân sự. Thêm một luồng
 * 3 bước (dán → xem trước → tạo) vào đó là làm một file vốn đã khó đọc thành khó
 * hơn, trong khi luồng này **không chia state** với gì trong đó.
 *
 * ## Ba quyết định về hành vi
 *
 * 1. **Xem trước là BẮT BUỘC, không có đường tạo thẳng.** Dán 50 dòng rồi tạo mù là
 *    cách tạo ra 50 bản ghi rác mà người dùng phải xoá tay từng cái — đúng thứ O15
 *    tồn tại để tránh.
 * 2. **Trùng tên là CẢNH BÁO, không chặn.** Hai người cùng tên là chuyện thật (hai
 *    "Nguyễn Văn Hùng" trong một tổ 20 thợ không hề lạ). Chặn cứng buộc người dùng
 *    bỏ một người thật. Chỉ dòng **không có tên** mới không tạo được.
 * 3. **Dòng thất bại được GIỮ LẠI trong ô dán.** Không có transaction ở backend
 *    (xem `bulkAddManagedMembers`), nên tạo một phần là chuyện sẽ xảy ra. Bắt người
 *    dùng tự dò xem ai đã vào ai chưa, trong danh sách 50 người, là cách chắc nhất
 *    để họ tạo trùng ở lần thử thứ hai.
 */
export function OrgBulkImport({
  members,
  onClose,
}: {
  members: OrgMember[]
  /**
   * Đóng khối. State mở/đóng **do `OrgPanel` giữ**, không phải ở đây — để nút bật
   * nằm trên hàng tiêu đề còn khối nội dung nằm bên dưới, đúng khuôn mà `addOpen`
   * của `OrgPanel` đã dùng. Tự giữ state ở đây thì nút và nội dung buộc phải ở
   * cùng một chỗ trong DOM, và khối sẽ bị bóp vào hàng tiêu đề.
   */
  onClose: () => void
}) {
  const t = useTranslations('org')
  const tErrors = useTranslations('errors')
  const uid = useId()

  const [raw, setRaw] = useState('')
  const [result, setResult] = useState<BulkAddResult | null>(null)
  const [pending, startTransition] = useTransition()

  /*
   * `useMemo` không phải tối ưu sớm: hàm này chạy lại ở **mỗi lần gõ** trong ô dán,
   * và với 50-100 dòng thì nó dựng hai `Set` cộng một vòng lặp mỗi ký tự.
   */
  const parsed = useMemo(() => parseMemberPaste(raw, members), [raw, members])

  function submit() {
    setResult(null)
    startTransition(async () => {
      const rows = parsed.rows
        .filter((r) => !r.issues.includes('empty'))
        .map((r) => ({ display_name: r.displayName, phone_number: r.phoneNumber }))
      const res = await bulkAddManagedMembers(rows)
      setResult(res)
      // Giữ lại ĐÚNG những dòng trượt để người dùng thử lại; dòng đã vào thì biến
      // mất khỏi ô dán, nên bấm lại lần nữa không tạo trùng.
      setRaw(
        rowsToPaste(
          res.failures.map<ImportRow>((f, i) => ({
            lineNumber: i + 1,
            displayName: f.displayName,
            phoneNumber: f.phoneNumber,
            issues: [],
          })),
        ),
      )
    })
  }

  return (
    <section className={s.wrap} aria-labelledby={`${uid}-bulk`}>
      <header className={s.head}>
        <h3 id={`${uid}-bulk`}>{t('bulkTitle')}</h3>
        <button type="button" className={s.closeBtn} onClick={onClose}>
          {t('cancel')}
        </button>
      </header>

      <p className={s.hint}>{t('bulkHint')}</p>

      <label className={s.field} htmlFor={`${uid}-paste`}>
        {t('bulkPasteLabel')}
      </label>
      <textarea
        id={`${uid}-paste`}
        className={s.textarea}
        rows={8}
        value={raw}
        onChange={(e) => setRaw(e.target.value)}
        placeholder={t('bulkPlaceholder')}
        spellCheck={false}
      />

      {parsed.rows.length > 0 && (
        <>
          <p className={s.summary}>
            {t('bulkSummary', {
              creatable: parsed.creatableCount,
              warnings: parsed.warningCount,
            })}
          </p>

          <div className={s.tableWrap}>
            <table className={s.table}>
              <thead>
                <tr>
                  <th scope="col">{t('bulkColLine')}</th>
                  <th scope="col">{t('fieldName')}</th>
                  <th scope="col">{t('fieldPhone')}</th>
                  <th scope="col">{t('bulkColNote')}</th>
                </tr>
              </thead>
              <tbody>
                {parsed.rows.map((r) => (
                  <tr
                    key={r.lineNumber}
                    className={r.issues.includes('empty') ? s.rowBad : undefined}
                  >
                    <td className={s.lineNo} data-label={t('bulkColLine')}>
                      {r.lineNumber}
                    </td>
                    <td data-label={t('fieldName')}>
                      {r.displayName || <em className={s.muted}>{t('bulkIssueEmpty')}</em>}
                    </td>
                    <td className={s.muted} data-label={t('fieldPhone')}>
                      {r.phoneNumber}
                    </td>
                    <td data-label={t('bulkColNote')}>
                      {r.issues.length === 0 ? (
                        <span className={s.ok}>{t('bulkIssueOk')}</span>
                      ) : (
                        r.issues
                          .filter((i) => i !== 'empty')
                          .map((i) => (
                            <span key={i} className={s.warn}>
                              {t(
                                i === 'duplicateInPaste'
                                  ? 'bulkIssueDuplicatePaste'
                                  : 'bulkIssueDuplicateExisting',
                              )}
                            </span>
                          ))
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {result && (
        <div className={s.result} role="status">
          <strong>{t('bulkDone', { created: result.createdCount })}</strong>
          {result.failures.length > 0 && (
            <>
              <p className={s.hint}>{t('bulkFailedKept', { failed: result.failures.length })}</p>
              <ul className={s.failList}>
                {result.failures.map((f, i) => (
                  <li key={`${f.displayName}-${i}`}>
                    <span>{f.displayName || t('bulkIssueEmpty')}</span>
                    {' — '}
                    <span className={s.muted}>{tErrors(errorMessageKeyForCode(f.errorCode))}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}

      <button
        type="button"
        className={s.submitBtn}
        onClick={submit}
        disabled={pending || parsed.creatableCount === 0}
        aria-busy={pending}
      >
        {pending ? <ButtonSpinner /> : null}
        {pending ? t('bulkCreating') : t('bulkSubmit', { count: parsed.creatableCount })}
      </button>
    </section>
  )
}
