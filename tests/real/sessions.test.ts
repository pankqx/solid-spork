// Two people using the database at once. Baori must block, deadlock and read exactly as MySQL does.
import { afterAll, beforeAll, test } from 'vitest'
import mysql from 'mysql2/promise'
import { openWorld, worldSql } from '@/content/worlds'
import type { Result, Session } from '@/engine/sql/engine'
import { show } from '@/engine/sql/values'

const url = process.env.MYSQL_URL ?? 'mysql://root@127.0.0.1:3307'
type Step = [1 | 2, string]
const lv = (l: string): Step[] => [[1, `SET SESSION TRANSACTION ISOLATION LEVEL ${l}`], [2, `SET SESSION TRANSACTION ISOLATION LEVEL ${l}`]]
const LEVELS = ['READ UNCOMMITTED', 'READ COMMITTED', 'REPEATABLE READ', 'SERIALIZABLE']
const B = 'START TRANSACTION', one = 'SELECT balance FROM accounts WHERE id = 1', all = 'SELECT id, balance FROM accounts WHERE balance > 2000 ORDER BY id'
const upd = (n: number, id = 1) => `UPDATE accounts SET balance = balance + ${n} WHERE id = ${id}`
const CASES: [string, Step[]][] = [
  ...LEVELS.flatMap((l): [string, Step[]][] => [
    [`${l}: dirty read`, [...lv(l), [1, B], [2, B], [1, upd(100)], [2, one], [1, 'ROLLBACK'], [2, one], [2, 'COMMIT']]],
    [`${l}: non-repeatable read`, [...lv(l), [2, B], [2, one], [1, upd(100)], [1, 'COMMIT'], [2, one], [2, 'COMMIT'], [2, one]]],
    [`${l}: phantom`, [...lv(l), [2, B], [2, all], [1, "INSERT INTO accounts VALUES (9,'Zed',9000)"], [1, 'COMMIT'], [2, all], [2, 'COMMIT'], [2, all]]],
    [`${l}: lost update`, [...lv(l), [1, B], [2, B], [1, one], [2, one], [1, upd(10)], [2, upd(20)], [1, 'COMMIT'], [2, 'COMMIT'], [1, one]]],
    [`${l}: locking read then insert`, [...lv(l), [1, B], [1, 'SELECT id FROM accounts WHERE id > 2 FOR UPDATE'], [2, "INSERT INTO accounts VALUES (7,'Gap',1)"], [1, 'COMMIT'], [2, 'SELECT COUNT(*) FROM accounts']]],
  ]),
  ['deadlock', [[1, B], [2, B], [1, upd(1, 1)], [2, upd(1, 2)], [1, upd(1, 2)], [2, upd(1, 1)], [1, 'COMMIT'], [1, all]]],
  ['row locks do not block other rows', [[1, B], [1, upd(5, 1)], [2, upd(5, 2)], [1, 'ROLLBACK'], [2, all]]],
  ['readers do not block writers', [[1, B], [1, one], [2, upd(50)], [1, one], [1, 'COMMIT'], [1, one]]],
  ['own changes are visible', [[1, B], [1, upd(50)], [1, one], [2, one], [1, 'COMMIT'], [2, one]]],
  ['snapshot starts at the first read', [[1, B], [2, upd(50)], [1, one], [2, upd(50)], [1, one], [1, 'COMMIT']]],
  ['nowait and skip locked', [[1, B], [1, upd(5, 1)], [2, 'SELECT id FROM accounts WHERE id = 1 FOR UPDATE NOWAIT'], [2, 'SELECT id FROM accounts ORDER BY id FOR UPDATE SKIP LOCKED'], [1, 'COMMIT']]],
  ['duplicate key waits for the other insert', [[1, B], [1, "INSERT INTO accounts VALUES (5,'E',1)"], [2, "INSERT INTO accounts VALUES (5,'F',2)"], [1, 'COMMIT'], [2, 'SELECT holder FROM accounts WHERE id = 5']]],
  ['duplicate key goes in after rollback', [[1, B], [1, "INSERT INTO accounts VALUES (5,'E',1)"], [2, "INSERT INTO accounts VALUES (5,'F',2)"], [1, 'ROLLBACK'], [2, 'SELECT holder FROM accounts WHERE id = 5']]],
  ['share locks', [[1, B], [2, B], [1, 'SELECT balance FROM accounts WHERE id = 1 FOR SHARE'], [2, 'SELECT balance FROM accounts WHERE id = 1 FOR SHARE'], [1, upd(1)], [2, 'COMMIT'], [1, 'COMMIT'], [2, one]]],
  ['full scan update locks every row', [[1, B], [1, "UPDATE accounts SET balance = balance + 1 WHERE holder = 'Asha'"], [2, upd(1, 4)], [1, 'COMMIT'], [2, all]]],
  ['delete then select', [[1, B], [1, 'DELETE FROM accounts WHERE id = 2 OR id = 77'], [2, 'SELECT COUNT(*) FROM transfers'], [1, 'ROLLBACK'], [2, all]]],
]
const text = (r: Result) => r.k === 'rows' ? JSON.stringify(r.rows.map((x) => x.map(show))) : r.k === 'ok' ? 'ok ' + r.affected : r.k === 'err' ? 'err ' + r.code : 'wait'
function ours(steps: Step[]): string[] {
  const db = openWorld('bank'), s: Session[] = [db.session(), db.session()], out: string[] = []
  for (const [n, sql] of steps) {
    const r = s[n - 1]!.run(sql)
    out.push(`${n}> ${r.map(text).join(' ')}`)
    for (const w of db.wake()) out.push(`${s.indexOf(w.session) + 1}< ${w.results.map(text).join(' ')}`)
  }
  return out
}
let c: mysql.Connection[]
beforeAll(async () => { c = await Promise.all([1, 2].map(() => mysql.createConnection({ uri: url, multipleStatements: true, dateStrings: true, flags: ['-FOUND_ROWS'] as never }))) })
afterAll(() => Promise.all(c.map((x) => x.end())))
async function real(steps: Step[]): Promise<string[]> {
  for (const x of c) await x.query('ROLLBACK; SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ')
  await c[0]!.query('DROP DATABASE IF EXISTS bank; CREATE DATABASE bank; USE bank')
  await c[0]!.query(worldSql('bank')); await c[1]!.query('USE bank')
  const out: string[] = [], open: (Promise<string> | undefined)[] = [undefined, undefined]
  const nap = (ms: number) => new Promise<'wait'>((r) => setTimeout(() => r('wait'), ms))
  for (const [n, sql] of steps) {
    const p = c[n - 1]!.query({ sql, rowsAsArray: true, typeCast: (f) => f.string() }).then(([r]) => Array.isArray(r) ? JSON.stringify(r) : 'ok ' + (r as { affectedRows: number }).affectedRows, (e: { errno: number }) => 'err ' + e.errno)
    const got = await Promise.race([p, nap(150)])
    out.push(`${n}> ${got}`)
    if (got === 'wait') open[n - 1] = p
    for (const [i, q] of open.entries()) if (q && i !== n - 1) { const g = await Promise.race([q, nap(60)]); if (g !== 'wait') { out.push(`${i + 1}< ${g}`); open[i] = undefined } }
  }
  return out
}
for (const [name, steps] of CASES) test(name, async () => { const a = ours(steps), b = await real(steps); if (a.join('\n') !== b.join('\n')) throw new Error(steps.map((s) => s.join(' ')).join('; ') + '\n--- mysql\n' + b.join('\n') + '\n--- baori\n' + a.join('\n')) })
