import { afterAll, beforeAll, test } from 'vitest'
import { MongoClient } from 'mongodb'
import { openMongo, type MongoWorldName } from '@/content/mongo-worlds'
import { anyOrder, back, clean, runReal, seedReal } from './mongo.lib'
import { MONGO_CASES, MONGO_PLANS } from './mongo-cases'

const client = new MongoClient(process.env.MONGO_URL ?? 'mongodb://127.0.0.1:27018')
beforeAll(async () => { await client.connect() })
afterAll(() => client.close())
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
    if (norm(anyOrder(line, mine)) !== norm(anyOrder(line, real))) throw new Error(`${line}\n--- mongodb\n${typeof real === 'string' ? real : norm(real)}\n--- baori\n${typeof mine === 'string' ? mine : norm(mine)}`)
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
