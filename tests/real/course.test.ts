// Every query in the course, the problems and the projects must behave the same on the real servers.
import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, test } from 'vitest'
import mysql from 'mysql2/promise'
import { readCourse, readLesson, readProblems, readProjects } from '../../scripts/course-meta.mjs'
import { openWorld, type WorldName } from '@/content/worlds'
import type { Lesson, Problem } from '@/content/types'
import { ours, real, same, type Out } from './mysql.lib'

let c: mysql.Connection
beforeAll(async () => { c = await mysql.createConnection({ uri: process.env.MYSQL_URL ?? 'mysql://root@127.0.0.1:3307', multipleStatements: true, dateStrings: true, flags: ['-FOUND_ROWS'] as never }) })
afterAll(() => c?.end())
// Answers that depend on the clock, on chance, or on numbers a server is free to choose.
const LOOSE = /\b(NOW|CURDATE|CURRENT_|RAND|UUID|VERSION|CONNECTION_ID|USER)\b|EXPLAIN|SHOW (INDEX|PROCESSLIST|VARIABLES|ENGINES|GRANTS|TRIGGERS|PROCEDURE|FUNCTION|DATABASES|CREATE)|ANALYZE|DESCRIBE|\bREAL_ONLY\b/i
async function both(world: string, sql: string, setup: string) {
  if (world === 'rides' && /^\s*EXPLAIN\s+SELECT/im.test(sql)) return plans(sql, setup)
  const a = ours(world as WorldName, sql, setup), b = await real(c, world as WorldName, sql, setup)
  const kind = (o?: Out) => (o === undefined ? 'nothing' : 'rows' in o ? 'rows' : 'err' in o ? `error ${o.err} ${o.msg}` : 'ok')
  if (LOOSE.test(sql)) { const x = kind(a.at(-1)), y = kind(b.at(-1)); if (x.split(' ').slice(0, 2).join() !== y.split(' ').slice(0, 2).join()) throw new Error(`${sql}\n   mysql ${y}\n   baori ${x}`); return }
  // Notes that Baori adds to a statement are not part of the comparison.
  try { same(a, b, sql) } catch (e) { throw new Error(sql + '\n' + (e as Error).message) }
}
/** On the big table the optimiser's choice is part of the lesson, so the access type and key must match too. */
async function plans(sql: string, setup: string) {
  await real(c, 'rides', 'SELECT 1', setup)
  await c.query('ANALYZE TABLE rides')
  const s = openWorld('rides', setup).session(), bad: string[] = []
  for (const q of sql.split(';').map((x) => x.trim()).filter(Boolean)) {
    if (!/^EXPLAIN/i.test(q)) { if (/^(CREATE|ALTER|DROP)/i.test(q)) { await c.query(q); await c.query('ANALYZE TABLE rides'); s.run(q) } continue }
    const [rows] = await c.query(q)
    const m = (rows as { type: string; key: string | null; Extra: string | null }[])[0]!, o = s.explain(q.replace(/^EXPLAIN\s+/i, ''))![0]!
    if (m.type !== o.type || m.key !== o.key || (m.Extra ?? '') !== o.extra) bad.push(`${q}\n   mysql ${m.type} ${m.key} [${m.Extra}]\n   baori ${o.type} ${o.key} [${o.extra}]`)
  }
  if (bad.length) throw new Error(bad.join('\n'))
}
const lessons = [...(readCourse() as { slug: string; steps: { path: string }[] }[]).flatMap((l) => l.steps.map((s) => s.path)), ...(readProjects() as { path: string }[]).map((p) => p.path)]
for (const p of lessons) { const l = readLesson(readFileSync(`content/${p}`, 'utf8'), p) as Lesson; if (l.db !== 'mysql') continue; test(p, async () => {
  let shared = ''
  for (const b of l.blocks) {
    if (b.k === 'run') { await both(l.world, shared + b.code, l.setup); if (!b.error) shared += b.code.replace(/;?\s*$/, ';\n') }
    if (b.k === 'predict' && b.code) await both(l.world, b.code, l.setup)
    if (b.k === 'task') { await both(l.world, (p.startsWith('projects') ? shared : '') + b.answer, l.setup); if (p.startsWith('projects')) shared += b.answer.replace(/;?\s*$/, ';\n') }
  }
}) }
for (const p of (readProblems() as Problem[]).filter((x) => x.db === 'mysql')) test(`problem: ${p.title}`, () => both(p.world, p.answer, p.also ?? ''))
