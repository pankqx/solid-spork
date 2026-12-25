// Draws the PNG icons and the picture for link previews. Run `npm run build && npm run images` after changing the logo
// or the well, and commit what it writes to public/.
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { serve } from '../e2e/server.mjs'

const b = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const svg = readFileSync('public/icon.svg', 'utf8')
for (const [name, size, pad] of [['icon-180', 180, 0], ['icon-192', 192, 0], ['icon-512', 512, 0], ['icon-maskable', 512, 60]]) {
  const p = await b.newPage({ viewport: { width: size, height: size } })
  await p.setContent(`<style>*{margin:0}body{background:#4a1440;padding:${pad}px}svg{display:block;width:${size - pad * 2}px}</style>${svg}`)
  await p.screenshot({ path: `public/${name}.png` }); await p.close()
}
const s = await serve(4188), p = await b.newPage({ viewport: { width: 1200, height: 630 } })
await p.goto(s.url, { waitUntil: 'load' })
await p.addStyleTag({ content: 'header nav, header .button, .hero .button, .hero a { display: none !important }' })
await p.waitForTimeout(6000)
await p.screenshot({ path: 'public/share.png' })
await b.close(); s.close()
