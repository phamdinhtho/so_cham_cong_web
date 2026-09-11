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
  /*
   * `e2e/backend-bridge.cjs` là script Node thuần chạy **ngoài** bundle của Next — nó
   * nạp `create_access_token` và `pg` từ repo backend qua `createRequire`. Ở đó `require`
   * không phải thói quen cũ, nó là thứ duy nhất làm được việc: `import` tĩnh không nhận
   * đường dẫn tính lúc chạy, và cả module lẫn đích nạp đều là CommonJS.
   */
  { files: ['e2e/**/*.cjs'], rules: { '@typescript-eslint/no-require-imports': 'off' } },
]

export default config
