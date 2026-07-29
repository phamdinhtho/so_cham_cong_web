'use client'

import { useEffect } from 'react'

/**
 * Phần JS của lớp chuyển động trang chủ. Không render gì cả (`return null`) —
 * nó chỉ gắn/gỡ thuộc tính lên DOM đã có sẵn.
 *
 * Bản port của khối `<script>` trong
 * `so_cham_cong_design_system/ui_kits/web/landing.html`; phần CSS tương ứng nằm
 * ở `globals.css` (entrance, lái bằng attribute) + `home.module.css` (nền
 * banner, parallax, nhấc card). Đọc comment ở hai file đó để biết lý do của
 * từng con số.
 *
 * Bốn việc:
 * 1. Đánh số thứ tự trong nhóm (`--reveal-i`) để các con vào lần lượt.
 * 2. Đánh dấu `data-revealed` khi phần tử lọt vào khung nhìn — MỘT LẦN.
 * 3. Parallax khối minh hoạ ở hero + đổ bóng topbar khi cuộn.
 * 4. Đếm số trong khối minh hoạ.
 *
 * ⚠️ Component này thao tác thẳng vào DOM của Server Component cha. An toàn vì
 * cây đó render tĩnh và React không bao giờ render lại nó ở phía client — đừng
 * chuyển trang chủ thành Client Component mà quên chỗ này.
 */

/** Trần chỉ số stagger. Nhóm 6 card mà đánh tới 6 thì viên cuối chờ 420ms — đủ
 *  lâu để đọc thành "trang tải chậm" thay vì "khối đang xếp ra". */
const MAX_STAGGER_INDEX = 5

/** Khối minh hoạ trôi chậm hơn trang 8%, chặn trần 34px. */
const PARALLAX_RATIO = 0.08
const PARALLAX_MAX_PX = 34

const COUNT_MS = 900
/** Đợi card hiện ra đã rồi mới đếm — hai chuyển động chồng nhau thì không đọc
 *  được cái nào. */
const COUNT_START_DELAY_MS = 260
const COUNT_STEP_MS = 60

export function HomeMotion({ locale }: { locale: string }) {
  useEffect(() => {
    const root = document.documentElement
    // Class do PREFS_SCRIPT gắn trong <head> trước paint đầu (src/lib/prefs.ts).
    // Không có nó = người dùng bật "giảm chuyển động", hoặc JS chưa chạy kịp ở
    // <head> — cả hai trường hợp đều KHÔNG chạy entrance/parallax/đếm số.
    const motion = root.classList.contains('motion-ready')

    const parallaxTarget = document.querySelector<HTMLElement>('[data-parallax]')
    const wideEnough = window.matchMedia('(min-width: 901px)')

    const timers: ReturnType<typeof setTimeout>[] = []
    let frame = 0
    let scrollQueued = false

    // MỘT listener `scroll` cho cả topbar lẫn parallax, gom vào một khung hình
    // bằng rAF. Hai listener rời là đọc `scrollY` hai lần mỗi lần cuộn — đúng
    // kiểu làm trang giật mà không ai chỉ ra được vì sao.
    const onScrollFrame = () => {
      scrollQueued = false
      const y = window.scrollY
      root.classList.toggle('page-scrolled', y > 8)
      if (!motion || !parallaxTarget) return
      if (wideEnough.matches) {
        parallaxTarget.style.setProperty(
          '--parallax-y',
          `${Math.min(y * PARALLAX_RATIO, PARALLAX_MAX_PX).toFixed(1)}px`,
        )
      } else {
        // ≤900px bố cục xếp dọc → trả về 0, không để dính giá trị cũ lúc người
        // dùng thu nhỏ cửa sổ.
        parallaxTarget.style.removeProperty('--parallax-y')
      }
    }

    const onScroll = () => {
      if (scrollQueued) return
      scrollQueued = true
      frame = requestAnimationFrame(onScrollFrame)
    }

    window.addEventListener('scroll', onScroll, { passive: true })
    wideEnough.addEventListener('change', onScrollFrame)
    onScrollFrame()

    let observer: IntersectionObserver | undefined

    if (motion) {
      // ── Đếm số ───────────────────────────────────────────────────────────
      const countUp = (el: HTMLElement, delay: number) => {
        const target = Number(el.dataset.count)
        const decimals = Number(el.dataset.countDecimals ?? 0)
        if (!Number.isFinite(target)) return

        // Giá trị cuối lấy lại NGUYÊN VĂN chuỗi server đã render, không format
        // lại: `next-intl` có thể có cấu hình riêng, tự dựng lại là mở đường cho
        // hai cách hiển thị số khác nhau trên cùng một trang.
        const finalText = el.textContent ?? ''
        const fmt = new Intl.NumberFormat(locale, {
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals,
        })

        // Khoá bề rộng theo giá trị CUỐI trước khi hạ về 0: "0" hẹp hơn
        // "12.390.000" nhiều, không khoá thì cả hàng co giật suốt 900ms.
        el.style.minWidth = `${el.getBoundingClientRect().width}px`
        el.textContent = fmt.format(0)

        const finish = () => {
          el.textContent = finalText
          el.style.removeProperty('min-width')
        }

        const startAt = performance.now() + delay
        const tick = (now: number) => {
          const t = Math.min(Math.max((now - startAt) / COUNT_MS, 0), 1)
          if (t >= 1) {
            finish()
            return
          }
          // easeOutCubic — số vọt lên rồi hãm dần, không phanh gấp ở cuối.
          el.textContent = fmt.format(target * (1 - Math.pow(1 - t, 3)))
          requestAnimationFrame(tick)
        }
        requestAnimationFrame(tick)

        // Lưới an toàn, KHÔNG thừa: `requestAnimationFrame` ngừng chạy khi tab
        // bị ẩn. Chuyển tab đúng lúc đang đếm rồi không quay lại là con số đứng
        // im ở giữa chừng — "27,9 công" thay vì "29,5 công". Một con số SAI đứng
        // yên trên trang bán hàng tệ hơn hẳn việc không có hiệu ứng đếm.
        timers.push(setTimeout(finish, delay + COUNT_MS + 120))
      }

      // ── Entrance ─────────────────────────────────────────────────────────
      document.querySelectorAll<HTMLElement>('[data-reveal-group]').forEach((group) => {
        Array.from(group.children).forEach((child, i) => {
          if (child instanceof HTMLElement) {
            child.style.setProperty('--reveal-i', String(Math.min(i, MAX_STAGGER_INDEX)))
          }
        })
      })

      observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (!entry.isIntersecting) continue
            const el = entry.target as HTMLElement
            el.setAttribute('data-revealed', '')
            // Bỏ theo dõi ngay — mỗi phần tử vào ĐÚNG một lần. Cuộn ngược lên
            // mà diễn lại thì lần thứ hai nó không còn là thông tin mới nữa,
            // chỉ còn là nhiễu.
            observer?.unobserve(el)
            if (el.hasAttribute('data-count-trigger')) {
              el.querySelectorAll<HTMLElement>('[data-count]').forEach((num, i) => {
                countUp(num, COUNT_START_DELAY_MS + i * COUNT_STEP_MS)
              })
            }
          }
        },
        // Lùi mép dưới 12%: đợi phần tử vào hẳn mới chạy. Kích hoạt ngay lúc nó
        // mới ló 1px thì người dùng cuộn tới nơi là animation đã xong, coi như
        // không có.
        { threshold: 0.05, rootMargin: '0px 0px -12% 0px' },
      )

      document
        .querySelectorAll<HTMLElement>('[data-reveal], [data-reveal-group] > *')
        .forEach((el) => {
          // Nhóm lồng trong nhóm: chỉ cho các con của nó chạy, bản thân nó
          // không chạy — cả vỏ lẫn ruột cùng trôi lên là hai chuyển động chồng
          // nhau trên một khối. Khớp với rule cùng ý ở globals.css.
          if (el.hasAttribute('data-reveal-group') && !el.hasAttribute('data-reveal')) return
          observer?.observe(el)
        })
    }

    return () => {
      window.removeEventListener('scroll', onScroll)
      wideEnough.removeEventListener('change', onScrollFrame)
      cancelAnimationFrame(frame)
      observer?.disconnect()
      timers.forEach(clearTimeout)
      root.classList.remove('page-scrolled')
    }
  }, [locale])

  return null
}
