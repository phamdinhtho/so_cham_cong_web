import axios from 'axios'

// Chỉ dùng ở Client Component gọi /bff/auth/* (same-origin, xem
// docs/api-integration.md) — Server Component/Server Action/Route Handler
// gọi thẳng so_cham_cong_backend bằng fetch() gốc của Next, không qua đây.
//
// `baseURL` là '/bff' (không '/api'): lớp này chỉ phục vụ auth, không phải API
// chung — xem `src/app/bff/auth/`. Đổi giá trị này thì phải đổi cả matcher
// trong `src/proxy.ts`, nếu không next-intl chèn prefix locale và mọi lời gọi
// auth 404.
export const http = axios.create({
  baseURL: '/bff',
  headers: { 'Content-Type': 'application/json' },
})
