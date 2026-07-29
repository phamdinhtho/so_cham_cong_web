export const THEME_KEY = 'scc-theme'

export type Theme = 'light' | 'dark'

/**
 * Chạy đồng bộ trong <head> trước lần paint đầu tiên. Làm hai việc:
 *
 * 1. Đọc theme đã lưu và đặt luôn `data-theme` lên <html>, nên không nháy sai
 *    theme khi tải trang. Ngôn ngữ do next-intl xử lý qua URL/cookie
 *    `NEXT_LOCALE`, không qua đây.
 * 2. Gắn class `motion-ready` nếu người dùng KHÔNG bật "giảm chuyển động" ở hệ
 *    điều hành. Mọi rule entrance trong `globals.css` neo vào class này, nên:
 *    không JS → không class → không phần tử nào bị ẩn, trang đọc bình thường;
 *    bật giảm chuyển động → cũng không class → tắt sạch entrance, parallax và
 *    đếm số bằng MỘT điều kiện, không phải rải `prefers-reduced-motion` vào
 *    từng rule rồi sót một chỗ.
 *
 * ⚠️ Phải chạy ở <head> và phải đồng bộ. Để xuống cuối <body> thì trình duyệt
 * đã vẽ xong nội dung rồi mới ẩn đi để chạy entrance — người dùng thấy chữ loé
 * lên rồi biến mất, tệ hơn hẳn không có animation.
 *
 * Đổi cài đặt giảm chuyển động giữa chừng thì phải tải lại trang mới có tác
 * dụng — chấp nhận được: thao tác hiếm, và người vừa đổi cài đặt hệ thống thì
 * đang không đọc trang này.
 */
export const PREFS_SCRIPT = `(function(){try{var t=localStorage.getItem('${THEME_KEY}');if(t==='dark'||t==='light'){document.documentElement.setAttribute('data-theme',t)}}catch(e){}try{if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches){document.documentElement.classList.add('motion-ready')}}catch(e){}})()`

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
