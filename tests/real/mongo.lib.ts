import { Binary, Decimal128, Double, Int32, Long, ObjectId as RealId, type Db } from 'mongodb'
import type { Shell } from '@/engine/mongo/shell'
import { Decimal, isDoc, ObjectId, show } from '@/engine/mongo/values'

/** The server returns $addToSet lists in any order it likes. */
export const anyOrder = (line: string, v: any): any => !/\$addToSet|\$setUnion/.test(line) ? v : Array.isArray(v) ? (v.every((x) => !isDoc(x)) ? [...v].sort() : v.map((x) => anyOrder(line, x))) : isDoc(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, anyOrder(line, x)])) : v

export const out = (v: any): any => v instanceof ObjectId ? new RealId(v.hex) : v instanceof Decimal ? Decimal128.fromString(v.text) : Array.isArray(v) ? v.map(out) : isDoc(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, out(x)])) : v
export const back = (v: any): any => v instanceof RealId ? new ObjectId(v.toHexString()) : v instanceof Decimal128 ? new Decimal(v.toString()) : v instanceof Long || v instanceof Int32 || v instanceof Double ? Number(v.toString()) : v instanceof Binary ? String(v) : Array.isArray(v) ? v.map(back) : v && typeof v === 'object' && !(v instanceof Date) && !(v instanceof RegExp) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, back(x)])) : v
export async function seedReal(db: Db, sh: Shell) { await db.dropDatabase(); for (const [n, c] of sh.db.colls) { if (c.docs.length) await db.collection(n).insertMany(c.docs.map(out)); else await db.createCollection(n); for (const i of c.indexes.slice(1)) await db.collection(n).createIndex(i.key as never, { name: i.name, ...out(i.o) }) } }
/** Run one line on the real server through the driver, which has the same method names as mongosh. */
export async function runReal(db: Db, sh: Shell, line: string, known?: ReturnType<Shell['calls']>): Promise<any> {
  const c = known ?? sh.calls(line)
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
export const clean = (v: any) => { if (isDoc(v) && 'insertedIds' in v) return show({ ids: Object.values(v.insertedIds).length, m: v.modifiedCount ?? 0, d: v.deletedCount ?? 0 }); if (isDoc(v) && 'upsertedId' in v) return show({ acknowledged: v.acknowledged, matchedCount: v.matchedCount, modifiedCount: v.modifiedCount, upsertedCount: v.upsertedCount }); if (isDoc(v) && 'matchedCount' in v) return show({ acknowledged: v.acknowledged, matchedCount: v.matchedCount, modifiedCount: v.modifiedCount, upsertedCount: v.upsertedCount }); return show(roundish(v)) }
const roundish = (v: any): any => typeof v === 'number' ? Number(v.toPrecision(12)) : Array.isArray(v) ? v.map(roundish) : isDoc(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, roundish(x)])) : v

