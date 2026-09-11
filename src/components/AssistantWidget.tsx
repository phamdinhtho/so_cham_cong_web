'use client'

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { IconAssistant, IconClose, IconSend, IconStop, IconTrash } from './icons'
import styles from './AssistantWidget.module.css'

/**
 * Cửa sổ trợ lý AI nổi trên mọi trang đã đăng nhập (`ai_assistant` S7).
 *
 * Chuyển thể từ `AssistantFab` / `ChatBubble` / `AssistantPanel` ở
 * `so_cham_cong_design_system` — nhưng viết lại bằng CSS Modules + icon tự vẽ
 * theo Rule 1 và Rule 3 của repo này. Design system là **tham chiếu hình ảnh**,
 * không phải thư viện để import.
 */

const STORAGE_KEY = 'assistant.history.v1'
/** Giữ đủ để đọc lại mạch hội thoại, không đủ để phình localStorage. */
const MAX_STORED = 40

interface Message {
  role: 'user' | 'assistant' | 'system'
  content: string
  error?: boolean
}

interface Props {
  /** REQ-1.2 — layout đã hỏi backend một lần rồi truyền xuống. */
  enabled: boolean
}

/**
 * `localStorage` có thể NÉM (chế độ riêng tư, site data bị chặn) và có thể trả
 * về rác. Một trợ lý không mở được vì trình duyệt không cho lưu là hỏng nặng
 * hơn nhiều so với mất lịch sử — nên mọi lối vào đều nuốt lỗi.
 */
function loadHistory(): Message[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as Message[]) : []
  } catch {
    return []
  }
}

function saveHistory(messages: Message[]) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-MAX_STORED)))
  } catch {
    // Hết dung lượng hoặc bị chặn — hội thoại vẫn chạy trong phiên này.
  }
}

export function AssistantWidget({ enabled }: Props) {
  const t = useTranslations('assistant')
  const locale = useLocale()

  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState<Message[]>([])
  const [draft, setDraft] = useState('')
  const [streaming, setStreaming] = useState(false)
  /*
   * REQ-21 / REQ-21.3 — `useSyncExternalStore` chứ không phải state + effect:
   * trạng thái mạng là một nguồn NGOÀI React, và đây đúng là công cụ dành cho
   * nó. Ảnh chụp phía server trả `true` vì `navigator` không tồn tại ở đó —
   * đoán "có mạng" là đúng hướng an toàn (đoán "mất mạng" sẽ nháy một dòng báo
   * sai ở mọi lần tải trang).
   */
  const online = useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true)

  const abortRef = useRef<AbortController | null>(null)
  const bottomRef = useRef<HTMLDivElement>(null)

  /*
   * Lịch sử đọc LÚC MỞ, không phải lúc mount.
   *
   * Widget này nằm trên mọi trang và phần lớn thời gian đóng — đọc + parse
   * `localStorage` ở mỗi lần tải trang là trả giá cho một thứ chưa ai dùng.
   * Đọc khi mở cũng bỏ luôn được `setState` trong effect.
   */
  const openPanel = useCallback(() => {
    // Đọc TRƯỚC rồi mới lật cờ: hàm cập nhật của `setOpen` phải thuần, gọi một
    // `setState` khác bên trong nó là đúng thứ StrictMode sẽ chạy hai lần.
    if (!open) setMessages(loadHistory())
    setOpen((v) => !v)
  }, [open])

  useEffect(() => {
    if (open) bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, open])

  const send = useCallback(
    async (text: string) => {
      const question: Message = { role: 'user', content: text }
      // Lịch sử gửi lên CHỈ gồm lượt hỏi–đáp thật; dòng `system` là chú thích
      // của giao diện, đưa lên chỉ tốn tiền và làm nhiễu ngữ cảnh.
      const history = [...messages, question].filter((m) => m.role !== 'system')

      setMessages((prev) => [...prev, question, { role: 'assistant', content: '' }])
      setDraft('')
      setStreaming(true)

      const controller = new AbortController()
      abortRef.current = controller

      try {
        const res = await fetch('/bff/assistant/chat', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            messages: history.map((m) => ({ role: m.role, content: m.content })),
            locale,
          }),
          signal: controller.signal,
        })

        if (!res.ok || !res.body) {
          const code = await res
            .json()
            .then((j: { error?: { code?: string } }) => j?.error?.code)
            .catch(() => undefined)
          throw new Error(code ?? 'AI_004')
        }

        const reader = res.body.getReader()
        const decoder = new TextDecoder()
        let buffer = ''
        let answer = ''

        for (;;) {
          const { done, value } = await reader.read()
          if (done) break
          buffer += decoder.decode(value, { stream: true })
          const frames = buffer.split('\n\n')
          buffer = frames.pop() ?? ''

          for (const frame of frames) {
            const line = frame.trim()
            if (!line.startsWith('data:')) continue
            try {
              const json = JSON.parse(line.slice(5).trim())
              if (typeof json.delta === 'string') {
                answer += json.delta
                setMessages((prev) => {
                  const next = [...prev]
                  next[next.length - 1] = { role: 'assistant', content: answer }
                  return next
                })
              } else if (json.error) {
                throw new Error(String(json.error))
              }
            } catch (err) {
              // Khung JSON hỏng thì bỏ qua khung đó; lỗi thật thì ném tiếp.
              if (err instanceof Error && err.message.startsWith('AI_')) throw err
            }
          }
        }

        setMessages((prev) => {
          saveHistory(prev)
          return prev
        })
      } catch (err) {
        // Người dùng tự bấm dừng không phải lỗi — giữ nguyên phần đã hiện.
        if (err instanceof DOMException && err.name === 'AbortError') {
          setMessages((prev) => {
            saveHistory(prev)
            return prev
          })
        } else {
          const code = err instanceof Error ? err.message : 'AI_004'
          setMessages((prev) => {
            const next = [...prev]
            next[next.length - 1] = { role: 'assistant', content: t(errorKey(code)), error: true }
            return next
          })
        }
      } finally {
        setStreaming(false)
        abortRef.current = null
      }
    },
    [messages, locale, t],
  )

  // REQ-1.2 — tắt là KHÔNG vẽ nút. Khác hẳn mất mạng (REQ-21), nơi nút vẫn còn.
  if (!enabled) return null

  const canSend = draft.trim().length > 0 && !streaming && online

  return (
    <>
      <button
        type="button"
        className={styles.fab}
        aria-label={t('open')}
        aria-expanded={open}
        onClick={openPanel}
      >
        <IconAssistant />
        {/* Mất mạng: chấm xám, nút VẪN CÒN (REQ-21). */}
        {!online && <span className={styles.offlineDot} aria-hidden="true" />}
      </button>

      <div className={`${styles.panel} ${open ? styles.panelOpen : ''}`} role="dialog" aria-label={t('title')}>
        <header className={styles.header}>
          <span className={styles.headerTitle}>{t('title')}</span>
          <button
            type="button"
            className={styles.headerBtn}
            aria-label={t('clear')}
            onClick={() => {
              if (!window.confirm(t('clearConfirm'))) return
              setMessages([])
              saveHistory([])
            }}
          >
            <IconTrash />
          </button>
          <button type="button" className={styles.headerBtn} aria-label={t('close')} onClick={() => setOpen(false)}>
            <IconClose />
          </button>
        </header>

        <div className={styles.log}>
          {/* REQ-9 — câu nhắc quyền riêng tư là tin nhắn ĐẦU TIÊN, không phải
              hộp thoại chặn (QĐ-2). */}
          <p className={styles.system}>{t('privacyNotice')}</p>

          {messages.length === 0 && (
            <div className={styles.suggestions}>
              {/* REQ-2.4 — có sẵn câu để bấm, đỡ phải nghĩ ra câu hỏi. */}
              {['suggest1', 'suggest2', 'suggest3'].map((key) => (
                <button
                  key={key}
                  type="button"
                  className={styles.suggestion}
                  disabled={!online}
                  onClick={() => void send(t(key))}
                >
                  {t(key)}
                </button>
              ))}
            </div>
          )}

          {messages.map((m, i) =>
            m.role === 'system' ? (
              <p key={i} className={styles.system}>
                {m.content}
              </p>
            ) : (
              <div
                key={i}
                className={`${styles.bubble} ${m.role === 'user' ? styles.user : styles.assistant} ${
                  m.error ? styles.error : ''
                }`}
              >
                {m.content || <span className={styles.dots} aria-label={t('thinking')} />}
              </div>
            ),
          )}

          {/* REQ-21.1 — nói lý do NGAY TRONG đoạn chat, không ẩn nút đi. */}
          {!online && <p className={styles.system}>{t('offline')}</p>}

          <div ref={bottomRef} />
        </div>

        <form
          className={styles.composer}
          onSubmit={(e) => {
            e.preventDefault()
            if (canSend) void send(draft.trim())
          }}
        >
          {/* REQ-21.2 — mất mạng vẫn gõ được; chỉ nút gửi tắt. */}
          <input
            className={styles.input}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={t('placeholder')}
            aria-label={t('placeholder')}
          />
          {streaming ? (
            <button
              type="button"
              className={styles.sendBtn}
              aria-label={t('stop')}
              onClick={() => abortRef.current?.abort()}
            >
              <IconStop />
            </button>
          ) : (
            <button type="submit" className={styles.sendBtn} aria-label={t('send')} disabled={!canSend}>
              <IconSend />
            </button>
          )}
        </form>
      </div>
    </>
  )
}

/** Mã lỗi -> khoá copy. Người dùng đọc lời nghiệp vụ, không đọc mã. */
function errorKey(code: string): string {
  switch (code) {
    case 'AI_002':
      return 'errorUserLimit'
    case 'AI_003':
      return 'errorBusy'
    case 'AI_001':
      return 'errorDisabled'
    default:
      return 'errorGeneric'
  }
}

/**
 * Đăng ký nghe trạng thái mạng cho `useSyncExternalStore` (REQ-21.3).
 *
 * Khai ngoài component: hàm này phải ỔN ĐỊNH giữa các lần render, nếu không
 * React huỷ rồi đăng ký lại listener ở mỗi lần vẽ.
 */
function subscribeOnline(onChange: () => void): () => void {
  window.addEventListener('online', onChange)
  window.addEventListener('offline', onChange)
  return () => {
    window.removeEventListener('online', onChange)
    window.removeEventListener('offline', onChange)
  }
}
