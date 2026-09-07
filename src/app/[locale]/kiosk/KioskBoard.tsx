'use client'

import { useCallback, useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import {
  clearKioskToken,
  fetchKioskBoard,
  getKioskToken,
  kioskClockIn,
  kioskClockOut,
  setKioskToken,
  KioskError,
  type KioskBoardData,
  type KioskMember,
} from '@/lib/kiosk'
import { cssColor } from '@/lib/entity-colors'
import { ButtonSpinner, Spinner } from '@/components/Spinner'
import s from './kiosk.module.css'

/**
 * Bảng chấm công ở quầy (O24 REQ-2 → 4). Chữ to, nút to — người dùng đứng
 * và chạm bằng ngón cái, không chuột.
 *
 * Luồng: chưa mã → màn nhập mã · có mã → board (tự làm mới 60s) → chạm tên
 * → PIN nếu người đó có → chọn ca nếu >1 loại → Vào/Tan ca.
 *
 * 🔴 MỌI lời gọi dính ORG_023/401 → xoá mã + về màn nhập (mã đã bị Chủ
 * đổi/thu hồi) — không giữ kiosk kẹt ở màn lỗi.
 */
export function KioskBoard() {
  const t = useTranslations('kiosk')

  const [token, setToken] = useState<string | null>(null)
  const [tokenInput, setTokenInput] = useState('')
  const [board, setBoard] = useState<KioskBoardData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  /** Nút vừa chạm — `busy` là MỘT cờ cho cả bảng, không có nó thì mọi nút cùng quay. */
  const [busyKey, setBusyKey] = useState<string | null>(null)
  /** Người đang thao tác + PIN đã gõ (numpad). */
  const [active, setActive] = useState<KioskMember | null>(null)
  const [pin, setPin] = useState('')
  /** `true` khi người active cần chọn ca (sau khi PIN đã qua). */
  const [pickingShift, setPickingShift] = useState(false)

  /*
   * Đọc localStorage SAU hydrate (server luôn render màn nhập mã — không có
   * window). Qua microtask để không setState đồng bộ trong effect (lint
   * react-hooks/set-state-in-effect — cascading render).
   */
  useEffect(() => {
    let cancelled = false
    void Promise.resolve().then(() => {
      if (!cancelled) setToken(getKioskToken())
    })
    return () => {
      cancelled = true
    }
  }, [])

  const handleAuthFailure = useCallback(() => {
    clearKioskToken()
    setToken(null)
    setBoard(null)
    setError(null)
  }, [])

  const refresh = useCallback(
    async (current: string) => {
      try {
        setBoard(await fetchKioskBoard(current))
        setError(null)
      } catch (e) {
        if (e instanceof KioskError && (e.status === 401 || e.code === 'ORG_023')) {
          handleAuthFailure()
          return
        }
        setError(t('loadError'))
      }
    },
    [handleAuthFailure, t],
  )

  // Poll 60s — bảng ở quầy phải tự cập nhật khi người khác chấm. Lượt đầu
  // cũng qua microtask (cùng lý do lint ở effect trên).
  useEffect(() => {
    if (!token) return
    let cancelled = false
    void Promise.resolve().then(() => {
      if (!cancelled) void refresh(token)
    })
    const timer = setInterval(() => void refresh(token), 60_000)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [token, refresh])

  function submitToken() {
    const trimmed = tokenInput.trim()
    if (!trimmed) return
    setKioskToken(trimmed)
    setToken(trimmed)
    setTokenInput('')
  }

  function closeSheet() {
    setActive(null)
    setPin('')
    setPickingShift(false)
    setError(null)
  }

  async function act(
    member: KioskMember,
    workTypeId: string | null,
    pinValue: string | null,
    key: string | null,
  ) {
    if (!token || busy) return
    setBusyKey(key)
    setBusy(true)
    setError(null)
    try {
      if (member.open_entry) {
        await kioskClockOut(token, { member_id: member.id, pin: pinValue ?? undefined })
      } else {
        await kioskClockIn(token, {
          member_id: member.id,
          work_type_id: workTypeId!,
          pin: pinValue ?? undefined,
        })
      }
      closeSheet()
      await refresh(token)
    } catch (e) {
      if (e instanceof KioskError && (e.status === 401 || e.code === 'ORG_023')) {
        handleAuthFailure()
        return
      }
      if (e instanceof KioskError && e.code === 'ORG_024') {
        setError(e.reason === 'wrong' ? t('pinWrong') : t('pinRequired'))
        setPin('')
        // 🔴 Quay VỀ numpad — PIN chỉ bị server phán sau khi đã chọn ca,
        // đứng lại ở danh sách ca là kẹt không có chỗ nhập lại (bắt được
        // bằng Playwright lúc verify T9).
        setPickingShift(false)
      } else if (e instanceof KioskError && e.code === 'ORG_012') {
        setError(t('alreadyOpen'))
      } else if (e instanceof KioskError && e.code === 'ORG_013') {
        setError(t('outOfWindow'))
      } else {
        setError(t('actionError'))
      }
    } finally {
      setBusy(false)
    }
  }

  /** Chạm tên: quyết định bước kế — PIN? chọn ca? đi thẳng? */
  function tapMember(member: KioskMember) {
    setActive(member)
    setPin('')
    setError(null)
    const needShiftPick = !member.open_entry && (board?.work_types.length ?? 0) > 1
    setPickingShift(!member.has_pin && needShiftPick)
    if (!member.has_pin && !needShiftPick) {
      // Không PIN + (tan ca hoặc chỉ một loại công) → đi thẳng.
      void act(member, board?.work_types[0]?.id ?? null, null, `member:${member.id}`)
      setActive(null)
    }
  }

  /** PIN đủ 4 số → bước kế (chọn ca hoặc đi thẳng). */
  function pinDigit(d: string) {
    if (!active) return
    const next = (pin + d).slice(0, 4)
    setPin(next)
    if (next.length === 4) {
      const needShiftPick = !active.open_entry && (board?.work_types.length ?? 0) > 1
      if (needShiftPick) {
        setPickingShift(true)
      } else {
        /*
         * `null`: vòng quay của thẻ tên nằm SAU lớp phủ, không ai thấy.
         *
         * Phản hồi của đường này nằm ở HÀNG DẤU PIN (xem `s.pinBusy` bên dưới),
         * không phải ở một nút — 12 nút numpad thì vòng quay trong nút nào cũng
         * vô nghĩa, mà để trống thì cả lượt chấm công chạy không dấu hiệu gì.
         */
        void act(active, board?.work_types[0]?.id ?? null, next, null)
      }
    }
  }

  // ── Màn nhập mã ─────────────────────────────────────────────────────────
  if (!token) {
    return (
      <main className={s.gate}>
        <h1 className={s.gateTitle}>{t('gateTitle')}</h1>
        <p className={s.gateHint}>{t('gateHint')}</p>
        <input
          className={s.gateInput}
          value={tokenInput}
          onChange={(e) => setTokenInput(e.target.value)}
          placeholder="KSK1.…"
          autoFocus
        />
        <button type="button" className={s.gateSubmit} onClick={submitToken}>
          {t('gateSubmit')}
        </button>
      </main>
    )
  }

  if (!board) {
    return (
      <main className={s.gate}>
        <p className={s.gateHint}>{error ?? t('loading')}</p>
      </main>
    )
  }

  // ── Board ───────────────────────────────────────────────────────────────
  return (
    <main className={s.board}>
      <header className={s.header}>
        <h1>{board.organization.name}</h1>
        <p>{t('subtitle')}</p>
      </header>

      <div className={s.grid}>
        {board.members.map((member) => (
          <button
            key={member.id}
            type="button"
            className={member.open_entry ? s.cardOpen : s.card}
            disabled={busy}
            aria-busy={busy && busyKey === `member:${member.id}`}
            onClick={() => tapMember(member)}
          >
            {/* Vòng quay NẰM TRONG dòng tên: `.card` xếp dọc, để ngoài là nó chiếm
                riêng một dòng và làm thẻ cao lên. */}
            <span className={s.cardName}>
              {busy && busyKey === `member:${member.id}` ? <ButtonSpinner /> : null}
              {member.display_name}
            </span>
            <span className={s.cardState}>
              {member.open_entry
                ? t('openSince', { time: hhmm(member.open_entry.clock_in) })
                : t('tapToClockIn')}
            </span>
            {member.has_pin && <span className={s.pinBadge}>{t('pinBadge')}</span>}
          </button>
        ))}
      </div>
      {board.members.length === 0 && <p className={s.empty}>{t('empty')}</p>}

      {/* Sheet PIN / chọn ca */}
      {active && (
        <div className={s.overlay} role="dialog">
          <div className={s.sheet}>
            <p className={s.sheetTitle}>
              {active.display_name} —{' '}
              {active.open_entry ? t('clockOutAction') : t('clockInAction')}
            </p>
            {error && <p className={s.error}>{error}</p>}

            {active.has_pin && !pickingShift ? (
              <>
                <p className={s.pinDots} aria-busy={busy || undefined}>
                  {busy ? (
                    <Spinner className={s.pinBusy} />
                  ) : (
                    '●'.repeat(pin.length).padEnd(4, '○')
                  )}
                </p>
                <div className={s.numpad}>
                  {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map((key, i) =>
                    key === '' ? (
                      <span key={i} />
                    ) : (
                      <button
                        key={i}
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          key === '⌫' ? setPin(pin.slice(0, -1)) : pinDigit(key)
                        }
                      >
                        {key}
                      </button>
                    ),
                  )}
                </div>
              </>
            ) : (
              <div className={s.shiftList}>
                {board.work_types.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    disabled={busy}
                    aria-busy={busy && busyKey === `shift:${w.id}`}
                    style={{ borderColor: cssColor(w.color_value) }}
                    onClick={() => act(active, w.id, pin || null, `shift:${w.id}`)}
                  >
                    {busy && busyKey === `shift:${w.id}` ? <ButtonSpinner /> : null}
                    {w.name}
                  </button>
                ))}
              </div>
            )}

            <button type="button" className={s.cancel} onClick={closeSheet}>
              {t('cancel')}
            </button>
          </div>
        </div>
      )}
    </main>
  )
}

function hhmm(iso: string): string {
  const d = new Date(iso)
  return `${`${d.getHours()}`.padStart(2, '0')}:${`${d.getMinutes()}`.padStart(2, '0')}`
}
