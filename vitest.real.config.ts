import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'

// The files share one server, so they run one after another.
// Compares Baori's engines with a real MySQL and a real MongoDB. Set MYSQL_URL and MONGO_URL first (see README).
export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: { environment: 'node', include: ['tests/real/**/*.test.ts'], testTimeout: 60000, fileParallelism: false },
})
