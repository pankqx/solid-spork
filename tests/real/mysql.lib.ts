import type mysql from 'mysql2/promise'
import { openWorld, worldSql, type WorldName } from '@/content/worlds'
import type { Result } from '@/engine/sql/engine'
import { splitScript, parse } from '@/engine/sql/parser'
import { show } from '@/engine/sql/values'

export type Out = { cols: string[]; rows: (string | null)[][]; sql?: string } | { ok: number; info: string } | { err: number; msg: string }

export function ours(world: WorldName, sql: string, setup = ''): Out[] {
  return openWorld(world, setup).session().run(sql).map((r: Result): Out => r.k === 'rows' ? { cols: r.cols, rows: r.rows.map((x) => x.map(show)), sql: r.sql } : r.k === 'ok' ? { ok: r.affected, info: r.info ?? '' } : r.k === 'err' ? { err: r.code, msg: r.msg } : { err: -1, msg: 'wait' })
}
export async function real(c: mysql.Connection, world: WorldName, sql: string, setup = ''): Promise<Out[]> {
  const db = world === 'empty' ? 'baori' : world
  await c.query(`DROP DATABASE IF EXISTS ${db}; CREATE DATABASE ${db} CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci; USE ${db}; SET autocommit = 1; SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ; SET @x = NULL, @a = NULL, @t = NULL`)
  if (worldSql(world)) await c.query(worldSql(world))
  if (setup.trim()) for (const p of splitScript(setup)) await c.query(p)
  const out: Out[] = []
  for (const part of splitScript(sql)) {
    let stmts: string[]
    try { stmts = parse(part).map((s) => s.raw) } catch { stmts = part.split(/;\s*(?=\S)/) }
    for (const s of stmts) {
      try {
        const [res, fields] = await c.query({ sql: s, rowsAsArray: true, typeCast: (f, next) => { if (f.type === 'JSON' || f.type === 'GEOMETRY') return f.string('utf8'); void next; return f.string() } })
        const sets = Array.isArray(fields) && Array.isArray(fields[0]) || (Array.isArray(fields) && fields.some((f) => f === undefined || Array.isArray(f))) ? (res as unknown[]).map((r, i) => [r, (fields as unknown[])[i]] as const) : [[res, fields] as const]
        for (const [r, f] of sets) {
          if (Array.isArray(r) && f) out.push({ cols: (f as { name: string }[]).map((x) => x.name), rows: r as (string | null)[][] })
          else { const h = r as unknown as { affectedRows: number; info: string }; out.push({ ok: h.affectedRows, info: (h.info ?? '').trim() }) }
        }
      } catch (e) { const x = e as { errno: number; sqlMessage: string }; out.push({ err: x.errno, msg: x.sqlMessage }); return out }
    }
  }
  return out
}
/** Numbers that only differ in how a DOUBLE is printed count as equal. */
const tidy = (v: string | null) => (v !== null && /^-?\d+\.\d+$/.test(v) && v.length > 12 ? Number(v).toPrecision(10) : v)
export function same(a: Out[], b: Out[], sql: string) {
  // Only an ORDER BY at the end of the statement fixes the order; one inside brackets does not.
  const flat = (s: string): string => { const t = s.replace(/\([^()]*\)/g, ''); return t === s ? s : flat(t) }
  const ordered = a.map((o) => /order\s+by/i.test(flat('sql' in o && o.sql ? o.sql : sql)))
  const norm = (o: Out, i: number) => 'rows' in o ? { cols: o.cols.map((x) => x.replace(/\s+/g, ' ').trim()), rows: (ordered[i] ? o.rows : [...o.rows].sort((x, y) => JSON.stringify(x) < JSON.stringify(y) ? -1 : 1)).map((r) => r.map(tidy)) } : 'err' in o ? { err: o.err, msg: o.msg.replace(/use near '[^]*$/, 'use near …') } : o
  const x = a.map(norm), y = b.map(norm)
  for (let i = 0; i < Math.max(x.length, y.length); i++) if (JSON.stringify(x[i]) !== JSON.stringify(y[i])) throw new Error(`result ${i + 1}\n   mysql ${JSON.stringify(y[i])}\n   baori ${JSON.stringify(x[i])}`)
}
