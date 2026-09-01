import nextCoreWebVitals from 'eslint-config-next/core-web-vitals'
import nextTypescript from 'eslint-config-next/typescript'
import prettierConfig from 'eslint-config-prettier'

const config = [
  // `.next` được eslint-config-next bỏ qua sẵn; distDir thay thế thì không —
  // quét nó ra hàng trăm lỗi trong code Next tự sinh (xem NEXT_DIST_DIR trong
  // next.config.ts).
  { ignores: ['.next-build/**'] },
  ...nextCoreWebVitals,
  ...nextTypescript,
  prettierConfig,
]

export default config
