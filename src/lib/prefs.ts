export const THEME_KEY = 'scc-theme'

export type Theme = 'light' | 'dark'

/**
 * Chạy đồng bộ trong <head> trước lần paint đầu tiên: đọc theme đã lưu và
 * đặt luôn `data-theme` lên <html>, nên không nháy sai theme khi tải trang.
 * Ngôn ngữ do next-intl xử lý qua URL/cookie `NEXT_LOCALE`, không qua đây.
 */
export const PREFS_SCRIPT = `(function(){try{var t=localStorage.getItem('${THEME_KEY}');if(t==='dark'||t==='light'){document.documentElement.setAttribute('data-theme',t)}}catch(e){}})()`

export function resolvedTheme(): Theme {
  const attr = document.documentElement.getAttribute('data-theme')
  if (attr === 'dark' || attr === 'light') return attr
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function applyTheme(theme: Theme) {
  document.documentElement.setAttribute('data-theme', theme)
  try {
    localStorage.setItem(THEME_KEY, theme)
  } catch {
    /* Safari private mode */
  }
}
