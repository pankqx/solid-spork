import { afterAll, beforeAll, test } from 'vitest'
import mysql from 'mysql2/promise'
import { openWorld } from '@/content/worlds'
import { ours, real, same } from './mysql.lib'
import { PLAN_CASES, SQL_CASES } from './sql-cases'

const url = process.env.MYSQL_URL ?? 'mysql://root@127.0.0.1:3307'
let c: mysql.Connection
beforeAll(async () => { c = await mysql.createConnection({ uri: url, multipleStatements: true, dateStrings: true, flags: ['-FOUND_ROWS'] as never }) })
afterAll(() => c?.end())

for (const [world, list] of SQL_CASES) for (const sql of list) test(`${world}: ${sql.replace(/\s+/g, ' ').slice(0, 110)}`, async () => { same(ours(world, sql), await real(c, world, sql), sql) })

test('plans use the same access type and key', async () => {
  const setup = 'CREATE INDEX by_rider ON rides (rider_id); CREATE INDEX by_city_status ON rides (city, status); CREATE INDEX by_phone ON rides (phone); CREATE INDEX by_fare ON rides (fare);'
  await real(c, 'rides', 'SELECT 1', setup)
  await c.query('ANALYZE TABLE rides')
  const s = openWorld('rides', setup).session()
  const diff: string[] = []
  for (const q of PLAN_CASES) {
    const [rows] = await c.query('EXPLAIN ' + q)
    const m = (rows as { type: string; key: string | null; Extra: string | null; rows: number }[])[0]!, o = s.explain(q)![0]!
    if (m.type !== o.type || m.key !== o.key || (m.Extra ?? '') !== o.extra) diff.push(`${q}\n   mysql ${m.type} ${m.key} [${m.Extra}] ${m.rows}\n   baori ${o.type} ${o.key} [${o.extra}] ${o.rows}`)
  }
  if (diff.length) throw new Error(diff.join('\n'))
})
