// Serves dist/ the way GitHub Pages does: under the base path, /map means map.html, and everything else is 404.html.
import { createServer } from 'node:http'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.xml': 'application/xml', '.txt': 'text/plain' }
export const BASE = process.env.BASE_PATH ?? '/'
export function serve(port = 4173, dir = 'dist') {
  return new Promise((ok) => {
    const s = createServer((q, r) => {
      const path = decodeURIComponent(new URL(q.url, 'http://x').pathname)
      if (!path.startsWith(BASE)) { r.writeHead(302, { location: BASE }); return r.end() }
      const p = join(dir, normalize('/' + path.slice(BASE.length)))
      const hit = [p, p + '.html', join(p, 'index.html')].find((f) => existsSync(f) && statSync(f).isFile())
      const f = hit ?? join(dir, '404.html')
      r.writeHead(hit ? 200 : 404, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' }); r.end(readFileSync(f))
    }).listen(port, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${port}${BASE}`, close: () => s.close() }))
  })
}
if (process.argv[1]?.endsWith('server.mjs')) console.log((await serve(Number(process.env.PORT ?? 4173))).url)
