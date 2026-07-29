import axios from 'axios'

// Chỉ dùng ở Client Component gọi /api/auth/* (same-origin, xem
// docs/api-integration.md) — Server Component/Server Action/Route Handler
// gọi thẳng so_cham_cong_backend bằng fetch() gốc của Next, không qua đây.
export const http = axios.create({
  baseURL: '/api',
  headers: { 'Content-Type': 'application/json' },
})
