import { createNavigation } from 'next-intl/navigation'
import { routing } from './routing'

// Dùng Link/usePathname/useRouter này thay cho next/link/next/navigation ở
// mọi nơi cần link nội bộ — tự thêm/bỏ prefix locale đúng theo `routing`.
export const { Link, redirect, usePathname, useRouter, getPathname } = createNavigation(routing)
