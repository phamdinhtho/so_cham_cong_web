export const THEME_KEY = 'scc-theme'
export const LANG_KEY = 'scc-lang'

export type Theme = 'light' | 'dark'
export type Lang = 'vi' | 'en'

/**
 * Chạy đồng bộ trong <head> trước lần paint đầu tiên: đọc lựa chọn đã lưu và
 * đặt luôn `data-theme` / `class="lang-*"` lên <html>, nên không nháy sai
 * ngôn ngữ hay sai theme khi tải trang. Markup do server render mặc định là
 * `lang="vi"` + không có `data-theme` (theo `prefers-color-scheme`).
 */
export const PREFS_SCRIPT = `(function(){var d=document.documentElement;try{var t=localStorage.getItem('${THEME_KEY}');if(t==='dark'||t==='light'){d.setAttribute('data-theme',t)}if(localStorage.getItem('${LANG_KEY}')==='en'){d.classList.remove('lang-vi');d.classList.add('lang-en');d.setAttribute('lang','en')}}catch(e){}})()`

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

export function currentLang(): Lang {
  return document.documentElement.classList.contains('lang-en') ? 'en' : 'vi'
}

export function applyLang(lang: Lang) {
  const d = document.documentElement
  d.classList.remove('lang-vi', 'lang-en')
  d.classList.add(`lang-${lang}`)
  d.setAttribute('lang', lang)
  try {
    localStorage.setItem(LANG_KEY, lang)
  } catch {
    /* Safari private mode */
  }
}
