'use client'

import { useTranslations } from 'next-intl'
import { useState, useTransition } from 'react'
import {
  createEntry,
  deleteEntry,
  updateEntry,
  type ActionResult,
} from '@/app/[locale]/(app)/entries/actions'
import { Link } from '@/i18n/navigation'
import { errorMessageKeyForCode } from '@/lib/api-errors'
import type { DayOff, Entry, WorkType, Workplace } from '@/lib/models'
import { EntryForm, type EntryFormValues } from './EntryForm'
import { WorkTypeBadge } from './WorkTypeBadge'
import s from './WorkTypeManager.module.css'
import e from './EntryManager.module.css'

/**
 * Quản lý lần chấm công: danh sách nhóm theo ngày + form tạo/sửa.
 *
 * `entries`/`workTypes` luôn lấy từ props (Server Component), không copy vào
 * state — xem lý do ở `WorkTypeManager`.
 */
export function EntryManager({
  entries,
  workTypes,
  dayOffs = [],
  workplaces = [],
}: {
  entries: Entry[]
  workTypes: WorkType[]
  /**
   * Ngày nghỉ (P7) — chỉ để **gắn nhãn** cạnh tiêu đề ngày, không ảnh hưởng gì
   * tới bản ghi công.
   *
   * Đây là bản **chuyển thể** của REQ-3 (`day_off`): REQ-3 nói về ô ngày trên
   * lịch tháng, nhưng web không có lịch tháng — trang này là danh sách nhóm theo
   * ngày. Giữ đúng *ý* của REQ-3 (ngày nghỉ phải nhận ra được ngay ở chỗ người
   * dùng xem công) mà không bịa ra một lịch tháng chỉ để khớp câu chữ.
   *
   * Mặc định `[]` để không nơi gọi nào vỡ.
   */
  dayOffs?: DayOff[]
  /**
   * Nơi làm việc **còn hoạt động** (P9) — dùng cho bộ chọn khi chấm công. Nơi đã
   * lưu trữ cố ý không có ở đây: REQ-2.2 nói nơi đã lưu trữ không cho gán mới,
   * nhưng lịch sử vẫn giữ.
   */
  workplaces?: Workplace[]
}) {
  const t = useTranslations('entries')
  const tList = useTranslations('entries.list')
  const tErrors = useTranslations('errors')
  const tDayOffs = useTranslations('dayOffs')

  // Một ngày tối đa một bản ghi nghỉ (REQ-1.1) nên Map là đủ, không cần mảng.
  const dayOffByDate = new Map(dayOffs.map((d) => [d.date, d]))

  const [editing, setEditing] = useState<'new' | string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  // Loại công đã xoá mềm không còn trong `/work-types`, nhưng entry cũ vẫn trỏ
  // tới nó (REQ-4.2) → tra bằng Map và có nhánh "đã xoá" thay vì crash.
  const workTypeById = new Map(workTypes.map((wt) => [wt.id, wt]))
  const workplaceById = new Map(workplaces.map((wp) => [wp.id, wp]))

  function handleResult(result: ActionResult) {
    if (result.ok) {
      setEditing(null)
      setError(null)
      return
    }
    setError(tErrors(errorMessageKeyForCode(result.errorCode)))
  }

  function submit(values: EntryFormValues) {
    const payload = {
      date: values.date,
      work_type_id: values.work_type_id,
      hours: values.hours,
      ...(values.note.trim() ? { note: values.note.trim() } : {}),
      // Chuỗi rỗng của `<select>` → `null` (bỏ gán nơi), KHÔNG bỏ field:
      // không gửi field = "giữ nguyên giá trị cũ" ở backend, nên người dùng chọn
      // lại "Không có nơi" sẽ không có tác dụng gì. Chỉ bỏ field khi bộ chọn
      // không hiện (chưa có nơi nào) — lúc đó thật sự không có ý định gì.
      ...(workplaces.length > 0
        ? { workplace_id: values.workplace_id === '' ? null : values.workplace_id }
        : {}),
    }
    startTransition(async () => {
      const result =
        editing && editing !== 'new'
          ? await updateEntry(editing, payload)
          : await createEntry(payload)
      handleResult(result)
    })
  }

  function remove(id: string) {
    if (!window.confirm(tList('confirmDelete'))) return
    startTransition(async () => {
      handleResult(await deleteEntry(id))
    })
  }

  // Chưa có loại công thì không thể chấm công (backend validate `work_type_id`).
  // Nói rõ + đưa lối đi, thay vì hiện form có dropdown rỗng.
  if (workTypes.length === 0) {
    return (
      <div className={s.wrap}>
        <p className={s.empty}>{t('noWorkTypes')}</p>
        <Link className={s.addButton} href="/work-types">
          {t('goToWorkTypes')}
        </Link>
      </div>
    )
  }

  const editingItem =
    editing && editing !== 'new' ? entries.find((i) => i.id === editing) : undefined

  // Nhóm theo ngày, ngày mới nhất lên trước (backend trả tăng dần theo date).
  const byDate = new Map<string, Entry[]>()
  for (const entry of entries) {
    const list = byDate.get(entry.date)
    if (list) list.push(entry)
    else byDate.set(entry.date, [entry])
  }
  const days = [...byDate.entries()].sort((a, b) => b[0].localeCompare(a[0]))

  return (
    <div className={s.wrap}>
      {error ? (
        <p className={s.error} role="alert">
          {error}
        </p>
      ) : null}

      {editing === null ? (
        <button type="button" className={s.addButton} onClick={() => setEditing('new')}>
          {t('addNew')}
        </button>
      ) : (
        <div className={s.formCard}>
          <EntryForm
            key={editing}
            existing={editingItem}
            workTypes={workTypes}
            workplaces={workplaces}
            lastUsedWorkplaceId={entries.find((e) => e.workplace_id != null)?.workplace_id ?? null}
            onSubmit={submit}
            onCancel={() => {
              setEditing(null)
              setError(null)
            }}
            submitting={pending}
          />
        </div>
      )}

      {entries.length === 0 ? (
        <p className={s.empty}>{t('empty')}</p>
      ) : (
        <div className={e.days}>
          {days.map(([date, dayEntries]) => (
            <section key={date} className={e.day}>
              <h2 className={e.dayHeading}>
                {date}
                {/*
                  Ngày nghỉ và bản ghi công CÙNG TỒN TẠI được trên một ngày (đi
                  làm bù nửa buổi — REQ-5 của `day_off`). Nên đây là nhãn thêm
                  vào, không phải nhánh thay thế: các buổi chấm công của ngày đó
                  vẫn hiện bình thường bên dưới.
                */}
                {dayOffByDate.has(date) ? (
                  <span className={e.dayOffTag}>
                    {tDayOffs(`reason.${dayOffByDate.get(date)!.reason}`)}
                  </span>
                ) : null}
              </h2>
              <ul className={s.list}>
                {dayEntries.map((entry) => {
                  const workType = workTypeById.get(entry.work_type_id)
                  return (
                    <li key={entry.id} className={s.item}>
                      {workType ? (
                        <WorkTypeBadge
                          colorValue={workType.color_value}
                          iconCodePoint={workType.icon_code_point}
                          size={32}
                        />
                      ) : null}
                      <div className={s.itemBody}>
                        <span className={s.itemName}>
                          {workType ? workType.name : tList('deletedWorkType')}
                        </span>
                        <span className={s.itemMeta}>
                          {entry.hours} {tList('hoursSuffix')}
                          {/*
                            Hiện tên nơi làm việc: nếu không, việc gán nơi là vô
                            hình sau khi lưu — và nó ảnh hưởng TIỀN (đơn giá riêng
                            theo cặp nơi/loại công), nên phải thấy được.
                            Tra trong `workplaces` (chỉ nơi còn hoạt động) nên nơi
                            đã lưu trữ sẽ không hiện tên — chấp nhận được ở bản
                            này, ghi rõ trong tasks.
                          */}
                          {entry.workplace_id
                            ? ` · ${workplaceById.get(entry.workplace_id)?.name ?? ''}`
                            : ''}
                          {entry.note ? ` · ${entry.note}` : ''}
                        </span>
                      </div>
                      <div className={s.itemActions}>
                        <button
                          type="button"
                          className="pillbtn"
                          onClick={() => setEditing(entry.id)}
                          disabled={pending}
                        >
                          {tList('edit')}
                        </button>
                        <button
                          type="button"
                          className="pillbtn"
                          onClick={() => remove(entry.id)}
                          disabled={pending}
                        >
                          {tList('delete')}
                        </button>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
