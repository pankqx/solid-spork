import { afterAll, beforeAll, test } from 'vitest'
import { Binary, Decimal128, Double, Int32, Long, MongoClient, ObjectId as RealId, type Db } from 'mongodb'
import { openMongo, type MongoWorldName } from '@/content/mongo-worlds'
import { Shell } from '@/engine/mongo/shell'
import { Decimal, isDoc, ObjectId, show } from '@/engine/mongo/values'
import { MONGO_CASES, MONGO_PLANS } from './mongo-cases'

const client = new MongoClient(process.env.MONGO_URL ?? 'mongodb://127.0.0.1:27018')
beforeAll(async () => { await client.connect() })
afterAll(() => client.close())
const out = (v: any): any => v instanceof ObjectId ? new RealId(v.hex) : v instanceof Decimal ? Decimal128.fromString(v.text) : Array.isArray(v) ? v.map(out) : isDoc(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, out(x)])) : v
const back = (v: any): any => v instanceof RealId ? new ObjectId(v.toHexString()) : v instanceof Decimal128 ? new Decimal(v.toString()) : v instanceof Long || v instanceof Int32 || v instanceof Double ? Number(v.toString()) : v instanceof Binary ? String(v) : Array.isArray(v) ? v.map(back) : v && typeof v === 'object' && !(v instanceof Date) && !(v instanceof RegExp) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, back(x)])) : v
export async function seedReal(db: Db, sh: Shell) { await db.dropDatabase(); for (const [n, c] of sh.db.colls) { if (c.docs.length) await db.collection(n).insertMany(c.docs.map(out)); else await db.createCollection(n); for (const i of c.indexes.slice(1)) await db.collection(n).createIndex(i.key as never, { name: i.name, ...out(i.o) }) } }
/** Run one line on the real server through the driver, which has the same method names as mongosh. */
export async function runReal(db: Db, sh: Shell, line: string): Promise<any> {
  const c = sh.calls(line)
  if (!c) throw new Error('not a collection call: ' + line)
  let t: any = db.collection(c.coll)
  for (const [i, s] of c.steps.entries()) {
    const a = s.a.map(out)
    if (s.m === 'pretty') continue
    if (i === 0 && s.m === 'find') { t = t.find(a[0] ?? {}, a[1] ? { projection: a[1] } : {}); continue }
    if (i === 0 && s.m === 'findOne') { t = await t.findOne(a[0] ?? {}, a[1] ? { projection: a[1] } : {}); continue }
    if (s.m === 'getIndexes') { t = await t.indexes(); continue }
    if (s.m === 'count') { t = (await t.toArray()).length; continue }
    t = t[s.m](...a)
    if (t instanceof Promise) t = await t
  }
  if (t && typeof t.toArray === 'function') t = await t.toArray()
  return back(t)
}
const clean = (v: any) => { if (isDoc(v) && 'insertedIds' in v) return show({ ids: Object.values(v.insertedIds).length, m: v.modifiedCount ?? 0, d: v.deletedCount ?? 0 }); if (isDoc(v) && 'upsertedId' in v) return show({ acknowledged: v.acknowledged, matchedCount: v.matchedCount, modifiedCount: v.modifiedCount, upsertedCount: v.upsertedCount }); if (isDoc(v) && 'matchedCount' in v) return show({ acknowledged: v.acknowledged, matchedCount: v.matchedCount, modifiedCount: v.modifiedCount, upsertedCount: v.upsertedCount }); return show(roundish(v)) }
const roundish = (v: any): any => typeof v === 'number' ? Number(v.toPrecision(12)) : Array.isArray(v) ? v.map(roundish) : isDoc(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, roundish(x)])) : v

for (const [world, list] of MONGO_CASES) for (const [n, src] of list.entries()) test(`${world}: ${src.replace(/\s+/g, ' ').slice(0, 120)}`, async () => {
  const sh = openMongo(world), db = client.db('baori_' + world + (n % 2))
  await seedReal(db, sh)
  for (const line of src.split(/\n;;\s*/)) {
    const r = sh.run(line).at(-1)!
    const mine = r.k === 'err' ? `error ${r.msg}` : r.k === 'docs' ? r.docs : r.k === 'value' ? r.v : null
    let real: any
    try { real = await runReal(db, sh, line) } catch (e) { real = `error ${(e as Error).message}` }
    const unordered = /\$group|\$sortByCount|distinct/.test(line) && !/\$sort\b|\.sort\(|sortBy/.test(line)
    const norm = (v: any) => typeof v === 'string' && v.startsWith('error') ? 'error' : Array.isArray(v) ? (unordered ? v.map(clean).sort() : v.map(clean)).join('\n') : clean(v)
    if (norm(mine) !== norm(real)) throw new Error(`${line}\n--- mongodb\n${typeof real === 'string' ? real : norm(real)}\n--- baori\n${typeof mine === 'string' ? mine : norm(mine)}`)
  }
})
test('plans read the same number of keys and documents', async () => {
  const sh = openMongo('trips', "db.trips.createIndex({ rider: 1 }); db.trips.createIndex({ city: 1, fare: -1 }); db.trips.createIndex({ status: 1, at: 1 }); db.trips.createIndex({ tags: 1 })")
  const db = client.db('baori_plan'); await seedReal(db, sh)
  const diff: string[] = []
  const stages = (w: any): string => (w ? [w.stage === 'PROJECTION_SIMPLE' ? '' : w.stage, w.indexName ?? '', stages(w.inputStage)].filter(Boolean).join('>') : '')
  for (const q of MONGO_PLANS) {
    const e: any = back(await runReal(db, sh, q + ".explain('executionStats')")), x = e.stages ? e.stages[0].$cursor : e
    const m = sh.run(q + ".explain('executionStats')").at(-1) as any
    const f = (p: any) => `${stages(p.queryPlanner.winningPlan)} keys=${p.executionStats.totalKeysExamined} docs=${p.executionStats.totalDocsExamined} n=${p.executionStats.nReturned}`
    if (f(x) !== f(m.v)) diff.push(`${q}\n   mongo ${f(x)}\n   baori ${f(m.v)}`)
  }
  if (diff.length) throw new Error(diff.join('\n'))
})
