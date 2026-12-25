// The MongoDB lessons, line by line, against a real server.
import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, test } from 'vitest'
import { MongoClient } from 'mongodb'
import { readCourse, readLesson, readProblems, readProjects } from '../../scripts/course-meta.mjs'
import { openMongo, type MongoWorldName } from '@/content/mongo-worlds'
import type { Lesson, Problem } from '@/content/types'
import { anyOrder, clean, runReal, seedReal } from './mongo.lib'

const client = new MongoClient(process.env.MONGO_URL ?? 'mongodb://127.0.0.1:27018')
beforeAll(async () => { await client.connect() })
afterAll(() => client.close())
const SKIP = /new Date\(\)|\$rand|\$sample|startSession|session\.|\.explain\(|ObjectId\(|\$currentDate|runCommand|show |getTimestamp|\$merge|\$out/
async function lines(world: string, setup: string, codes: string[], name: string) {
  const sh = openMongo(world as MongoWorldName, setup), db = client.db(('b_' + name).replace(/\W+/g, '_').slice(0, 50))
  await seedReal(db, sh)
  for (const code of codes) for (const st of sh.split(code)) {
    // The driver takes createCollection on the database, and lets us keep the validator.
    const made = /^\s*db\.createCollection\(/.test(st)
    if (made) { sh.run(st); for (const [n, c] of sh.db.colls) if (c.validator) { await db.dropCollection(n).catch(() => 0); await db.createCollection(n, { validator: c.validator as never }) } continue }
    if (SKIP.test(st)) { sh.run(st); await seedReal(db, sh); continue }
    const call = (() => { try { return sh.calls(st) } catch { return null } })()
    const r = sh.run(st).at(-1)
    if (!call || /\)\s*\.\w+(\.|$)|\]\s*\./.test(st.replace(/\)\.\w+\(/g, ')('))) continue
    const mine = !r ? null : r.k === 'err' ? 'error' : r.k === 'docs' ? r.docs : r.k === 'value' ? r.v : null
    let real: any
    try { real = await runReal(db, sh, st, call) } catch { real = 'error' }
    const loose = /\$facet/.test(st) || (/\$group|\$sortByCount|distinct|\$bucket/.test(st) && !/\$sort\b|\.sort\(/.test(st))
    const n = (v: any) => (v === 'error' ? v : Array.isArray(v) ? (loose ? v.map(clean).join('\n').split('\n').map((x) => x.replace(/,$/, '')).sort() : v.map(clean)).join('\n') : clean(v)).replace(/ObjectId\('\w+'\)/g, 'ObjectId')
    const keys = (v: any): any => (/upsert|temps/.test(codes.join()) && Array.isArray(v) ? v.map((d) => Object.fromEntries(Object.entries(d).sort(([a], [b]) => (a < b ? -1 : 1)))) : v)
    if (n(keys(anyOrder(st, mine))) !== n(keys(anyOrder(st, real)))) throw new Error(`${st}\n--- mongodb\n${n(real)}\n--- baori\n${n(mine)}`)
  }
}
const files = [...(readCourse() as { steps: { path: string; slug: string }[] }[]).flatMap((l) => l.steps.map((s) => s.path)), ...(readProjects() as { path: string }[]).map((p) => p.path)]
for (const p of files) { const l = readLesson(readFileSync(`content/${p}`, 'utf8'), p) as Lesson; if (l.db !== 'mongo') continue
  test(p, async () => { await lines(l.world, l.setup, l.blocks.flatMap((b) => (b.k === 'run' ? [b.code] : b.k === 'task' && p.startsWith('projects') ? [b.answer] : [])), p); for (const b of l.blocks) { if (b.k === 'task' && !p.startsWith('projects')) await lines(l.world, l.setup, [b.answer], p + b.id); if (b.k === 'predict' && b.code) await lines(l.world, l.setup, [b.code], p + 'p') } }) }
for (const p of (readProblems() as Problem[]).filter((x) => x.db === 'mongo')) test(`problem: ${p.title}`, () => lines(p.world, p.also ?? '', [p.answer], p.id))
