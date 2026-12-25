// Opens the built site in a real browser: every page, on a wide screen and on a phone, by day and by night.
// Looks for errors, blocked files, sideways scrolling and accessibility problems, and walks through the main tasks.
// Run `npm run build` first. CHROME points to a browser if it is not in the usual place.
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { BASE, serve } from './server.mjs'

const site = await serve(4177), at = (p) => site.url + p
const b = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const axe = readFileSync('node_modules/axe-core/axe.min.js', 'utf8'), bad = []
let checks = 0
const ok = (cond, what) => { checks++; if (!cond) { bad.push(what); console.log('✗', what) } }
const open = async (o = {}) => {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce', serviceWorkers: 'block', bypassCSP: false, ...o }), p = await ctx.newPage()
  p.on('pageerror', (e) => ok(false, `${p.url()}: ${e.message.slice(0, 200)}`))
  p.on('console', (m) => { if (m.type() === 'error' && !(m.text().includes('404') && p.url().includes('nowhere'))) ok(false, `${p.url()}: ${m.text().slice(0, 240)}`) })
  return p
}
const go = async (p, path) => { await p.goto(at(path), { waitUntil: 'load' }); await p.waitForSelector('h1', { timeout: 15000 }); await p.waitForFunction(() => !document.querySelector('[role=status].soft'), null, { timeout: 15000 }).catch(() => ok(false, `${path}: still loading`)) }
const PHONE = { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 }

// 1. Every page opens, with its own title and one main heading, and nothing scrolls sideways on a small phone.
const paths = [...readFileSync('dist/sitemap.xml', 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname.slice(BASE.length)).concat('you')
const part = async (list) => {
  const p = await open(PHONE)
  for (const path of list) {
    await go(p, path)
    const r = await p.evaluate(() => ({ h1: document.querySelectorAll('h1').length, wide: document.documentElement.scrollWidth - innerWidth, title: document.title, text: document.getElementById('root').innerText.length }))
    ok(r.h1 === 1, `${path}: has ${r.h1} main headings`); ok(r.wide <= 0, `${path}: ${r.wide}px wider than the phone`); ok(r.title.includes('Baori'), `${path}: title is "${r.title}"`); ok(r.text > 120, `${path}: looks empty`)
  }
  await p.context().close()
}
await Promise.all([0, 1].map((n) => part(paths.filter((_, i) => i % 2 === n))))
console.log(`${paths.length} pages opened`)

// 2. Accessibility, by day and by night, wide and narrow.
const KINDS = ['', 'map', 'step/rim/tables-rows-columns', 'step/many/isolation-levels', 'step/documents/arrays', 'step/speed/b-plus-tree', 'lab', 'dip', 'practice', 'practice/the-longest-run', 'tools', ...['btree', 'sessions', 'crash', 'schedule', 'normal', 'buffer', 'shard', 'election'].map((x) => 'tools/' + x), 'projects', 'projects/seat-booking', 'phrasebook', 'you', 'about', 'privacy']
for (const x of KINDS) if (x !== 'you') ok(paths.includes(x), `/${x} is not in the sitemap`)
for (const [name, o] of [['day', {}], ['night', { colorScheme: 'dark' }], ['phone', PHONE], ['tablet', { viewport: { width: 1000, height: 760 } }]]) {
  const p = await open({ ...o, bypassCSP: true })
  for (const path of KINDS) {
    await go(p, path); await p.evaluate(axe)
    const r = await p.evaluate(() => axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'], rules: { region: { enabled: false } } }))
    checks++
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name} /${path}: scrolls sideways`)
    for (const v of r.violations) ok(false, `${name} /${path}: ${v.id} ×${v.nodes.length}: ${v.nodes[0].target.join(' ')} ${(v.nodes[0].any[0]?.message ?? v.help).slice(0, 170)}`)
  }
  await p.context().close()
}
console.log('accessibility checked')

// 3. The things people come to do.
const p = await open()
await go(p, ''); await p.locator('a', { hasText: /first step|carry on/i }).first().click(); await p.waitForURL(/step|map/)
ok(true, 'landing leads into the course')
await go(p, 'lab')
const editor = p.locator('textarea').first()
await editor.fill('SELECT COUNT(*) AS n FROM students;'); await editor.press('Control+Enter')
await p.waitForFunction(() => /\bn\b/.test(document.querySelector('main').innerText), null, { timeout: 8000 }).then(() => ok(true), () => ok(false, 'the lab does not run a query with Ctrl+Enter'))
await go(p, 'practice/cheap-and-in-stock')
await p.locator('textarea').first().fill('SELECT name, price FROM products WHERE price < 300 AND stock > 0 ORDER BY price;')
await p.getByRole('button', { name: /check/i }).first().click()
await p.waitForTimeout(500)
ok(await p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('baori') ?? '{}').tasks ?? {}).length > 0 || Object.values(JSON.parse(localStorage.getItem('baori') ?? '{}')).some((v) => v && typeof v === 'object' && 'cheap-and-in-stock' in v)), 'a right answer to a problem is not saved')
await p.context().close()

// 4. Without a network, after one visit.
const o = await open({ serviceWorkers: 'allow' })
await go(o, 'map'); await o.evaluate(() => navigator.serviceWorker.ready); await o.waitForTimeout(1500)
await o.context().setOffline(true)
await o.goto(at('step/rim/tables-rows-columns'), { waitUntil: 'load' }).catch((e) => ok(false, 'offline: ' + e.message.slice(0, 120)))
await o.waitForSelector('h1', { timeout: 8000 }).then(() => ok(true), () => ok(false, 'offline: a lesson does not open'))
await o.context().close()

// 5. Without JavaScript the text is still there, and a wrong address says so.
const n = await open({ javaScriptEnabled: false }); await n.goto(at('step/rim/tables-rows-columns')); ok((await n.locator('.static').innerText()).length > 600, 'no readable text without JavaScript'); await n.context().close()
const w = await open(); const res = await w.goto(at('nowhere/at/all')); await w.waitForSelector('h1'); ok(res.status() === 404, 'a wrong address should answer 404'); await w.context().close()

await b.close(); site.close()
console.log(bad.length ? `${bad.length} problems in ${checks} checks` : `all ${checks} checks passed`)
process.exit(bad.length ? 1 : 0)
