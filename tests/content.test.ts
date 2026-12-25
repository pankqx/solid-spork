// Runs the whole course: every example, prediction, task, problem and project, with its answer.
import { readFileSync } from 'node:fs'
import { expect, test, describe } from 'vitest'
import { readCourse, readLesson, readProblems, readProjects, readDeck } from '../scripts/course-meta.mjs'
import { checkMongo, checkSql } from '@/content/check'
import { openWorld, WORLDS, type WorldName } from '@/content/worlds'
import { MONGO_WORLDS, openMongo, type MongoWorldName } from '@/content/mongo-worlds'
import { show } from '@/engine/sql/values'
import { show as mshow } from '@/engine/mongo/values'
import type { Block, Lesson, Level, Problem, Task } from '@/content/types'

const course = readCourse() as unknown as (Level & { steps: { path: string; recall: unknown[]; slug: string }[] })[]
const read = (p: string) => readLesson(readFileSync(`content/${p}`, 'utf8'), p) as Lesson
const err = (r: any[]) => r.find((x) => x.k === 'err')
function runBlocks(l: Lesson, blocks: Block[], chain = false) {
  if (l.db === 'none') return
  const mongo = l.db === 'mongo'
  expect(Object.keys(mongo ? MONGO_WORLDS : WORLDS)).toContain(l.world)
  const s = mongo ? openMongo(l.world as MongoWorldName, l.setup) : openWorld(l.world as WorldName, l.setup).session()
  let before = ''
  const ids = new Set<string>()
  for (const b of blocks) {
    if (b.k === 'run') { const e = err(s.run(b.code)); if (b.error) expect(e, `should fail: ${b.code}`).toBeTruthy(); else expect(e && `${e.code ?? e.type} ${e.msg}`, b.code).toBeUndefined() }
    if (b.k === 'predict' && b.code) {
      const fresh = mongo ? openMongo(l.world as MongoWorldName, l.setup) : openWorld(l.world as WorldName, l.setup).session()
      const r = fresh.run(b.code) as any[], last = r.findLast((x) => ['rows', 'docs', 'value'].includes(x.k)) ?? r.at(-1), right = b.opts.find((o) => o.right)!
      const said = Number(/^\d+/.exec(right.raw)?.[0])
      if (right.verify === 'rows') expect(last.k === 'docs' ? last.docs.length : last.rows?.length, `${b.q}\n${b.code}`).toBe(said)
      else if (right.verify === 'value') { const v = last.k === 'rows' ? show(last.rows[0][0]) ?? 'NULL' : last.k === 'docs' ? mshow(last.docs[0]) : mshow(last.v); expect(right.raw.replace(/`/g, '')).toBe(v) }
      else if (!err(r) && b.opts.every((o) => /^\d+( rows?| documents?)?$/.test(o.raw))) throw new Error(`mark the right choice with *rows or *value: ${b.q}`)
      if (err(r) && !/error|refuse|fail|unknown|no,|not|stop|reject|undo|deadlock|cancel/i.test(right.raw)) throw new Error(`prediction code fails: ${err(r).msg}\n${b.code}`)
    }
    if (b.k === 'task') {
      expect(ids.has(b.id), `task id ${b.id} twice`).toBe(false); ids.add(b.id)
      const check = (src: string) => mongo ? checkMongo(b, src, l.world as MongoWorldName, l.setup, chain ? before : '') : checkSql(b, src, l.world as WorldName, l.setup, chain ? before : '')
      const v = check(b.answer); expect(v.ok, `${b.goalText}\n${b.answer}\n${v.why}`).toBe(true)
      if (b.starter.trim()) expect(check(b.starter).ok, `the starter already passes: ${b.goalText}`).toBe(false)
      expect(b.hints.length, `no hint: ${b.goalText}`).toBeGreaterThan(0)
      if (chain) before += b.answer.replace(/;?\s*$/, ';\n')
    }
    if (b.k === 'sessions') { const db = openWorld(l.world as WorldName, l.setup), ss = { A: db.session(), B: db.session() }; for (const x of [ss.A, ss.B]) x.run(`SET SESSION TRANSACTION ISOLATION LEVEL ${b.level ?? 'REPEATABLE READ'}`); for (const st of b.steps) { const e = err(ss[st.who].run(st.sql)); if (e) expect([1205, 1213, 1062, 3819, 1644], `${st.sql}: ${e.msg}`).toContain(e.code); db.wake() } }
  }
}
describe('course', () => {
  for (const l of course) for (const s of l.steps) test(`${l.n}. ${l.title}: ${s.title}`, () => { const x = read(s.path); runBlocks(x, x.blocks); expect(s.recall.length, 'needs at least two recall cards').toBeGreaterThan(1); expect(x.blurb.length, 'needs a blurb').toBeGreaterThan(10) })
})
describe('problems', () => {
  const list = readProblems() as Problem[]
  test('ids are unique', () => expect(new Set(list.map((p) => p.id)).size).toBe(list.length))
  for (const p of list) test(`${p.topic}: ${p.title}`, () => {
    expect(['easy', 'medium', 'hard']).toContain(p.level)
    const check = (src: string) => p.db === 'mongo' ? checkMongo(p, src, p.world as MongoWorldName) : checkSql(p, src, p.world as WorldName)
    const v = check(p.answer); expect(v.ok, v.why).toBe(true)
    if (p.starter.trim()) expect(check(p.starter).ok).toBe(false)
    expect(p.hints.length).toBeGreaterThan(0)
  })
})
describe('projects', () => { for (const p of readProjects() as { path: string; title: string }[]) test(p.title, () => { const x = read(p.path); runBlocks(x, x.blocks, true); expect(x.blocks.filter((b): b is Task => b.k === 'task').length).toBeGreaterThan(3) }) })
test('interview deck has unique questions', () => { const d = readDeck() as { q: string }[]; expect(new Set(d.map((x) => x.q)).size).toBe(d.length) })
test('every phrase in the phrasebook runs in both engines', async () => {
  const { PHRASES } = await import('@/content/phrasebook')
  for (const g of PHRASES) for (const [what, sql, js] of g.rows) { expect(err(openWorld('shop').session().run(sql)), what).toBeUndefined(); expect(err(openMongo('bazaar').run(js)), what).toBeUndefined() }
})
