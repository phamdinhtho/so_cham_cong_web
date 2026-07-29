import { createElement, type CSSProperties, type ReactNode } from 'react'

type Tag = 'span' | 'p' | 'li' | 'td' | 'th' | 'b' | 'h3' | 'h4' | 'div'

interface TProps {
  vi: ReactNode
  en: ReactNode
  /** Thẻ bọc mỗi bản ngôn ngữ. Phải khớp với ngữ cảnh (`td` trong bảng, `p`
   *  cho đoạn văn) vì cả 2 bản đều nằm trong DOM, CSS chỉ ẩn bản không dùng. */
  as?: Tag
  className?: string
  style?: CSSProperties
}

/**
 * Render cả bản tiếng Việt và tiếng Anh; `globals.css` ẩn bản không khớp với
 * `class="lang-*"` trên <html>. Đổi ngôn ngữ chỉ là đổi class — không cần
 * fetch, không re-render, và trang vẫn là static prerender.
 */
export function T({ vi, en, as = 'span', className, style }: TProps) {
  return (
    <>
      {createElement(as, { 'data-lang': 'vi', className, style, key: 'vi' }, vi)}
      {createElement(as, { 'data-lang': 'en', className, style, key: 'en' }, en)}
    </>
  )
}
