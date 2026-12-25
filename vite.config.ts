import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { courseMeta } from './scripts/course-meta.mjs'

export default defineConfig({
  // Served from a sub-path on GitHub Pages (https://pankqx.github.io/solid-spork/); '/' everywhere else.
  base: process.env.BASE_PATH ?? '/',
  plugins: [react(), courseMeta()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: { target: 'es2022', chunkSizeWarningLimit: 800 },
  test: { environment: 'node', include: ['tests/**/*.test.ts'], exclude: ['tests/real/**', 'node_modules/**'] },
})
