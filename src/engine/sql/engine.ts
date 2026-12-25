// The database itself: sessions, transactions, locks, and every statement that changes something.
import type { ColDef, Def, Expr, Query, Select, Stmt, Type } from './parser'
import { parse, splitScript } from './parser'
import { castTo, type FnCtx } from './funcs'
import { compile, compileQuery, type Compiled, type Ctx, EMPTY, type Env, type Frame, makeSource, planFrom, type PlanRow, type Scope, type TraceStep } from './query'
import { type Check, type Col, type Fk, Index, type Level, type RangeLock, type Row, rowOf, Table, type Trx, type View, Wait } from './storage'
import { cmp, Dec, Flt, Js, keyOf, order, parseClock, show, SqlError, Tm, toDec, toNum, toTm, truth, type Val } from './values'

export type Result =
  | { k: 'rows'; cols: string[]; rows: Val[][]; num: boolean[]; examined: number; sorted: boolean; sql: string }
  | { k: 'ok'; affected: number; info?: string; insertId?: number; sql: string; note?: string; warnings?: string[] }
  | { k: 'err'; code: number; state: string; msg: string; sql: string }
  | { k: 'wait'; on: number; sql: string }

interface Routine { name: string; fn: boolean; stmt: Stmt & { k: 'createProc' } }
interface View_ { view: Query; cols?: string[]; name: string; text: string }
class Leave { constructor(public label: string, public again = false) {} }
class Return { constructor(public v: Val) {} }
const lc = (s: string) => s.toLowerCase()

export class Database {
  tables = new Map<string, Table>()
  views = new Map<string, View_>()
  routines = new Map<string, Routine>()
  sessions: Session[] = []
  active = new Map<number, Trx>()
  nextTrx = 1
  rowLocks = new Map<Row, { mode: 'S' | 'X'; by: Set<number> }>()
  spans: RangeLock[] = []
  clock?: number
  constructor(public name = 'baori') {}
  session(): Session { const s = new Session(this, this.sessions.length + 1); this.sessions.push(s); return s }
  now() { return this.clock ?? Date.now() - new Date().getTimezoneOffset() * 60000 }
  /** Rows as the newest version of the table shows them, for the live table view. */
  peek(name: string, s?: Session): { cols: Col[]; rows: Val[][]; ids: number[]; pk: number[] } | undefined {
    const t = this.tables.get(lc(name))
    if (!t) return
    const seen = t.scan().concat([...t.multi].filter((r) => !r.v[0]!.data))
    const list = seen.map((r) => ({ id: r.id, d: s ? s.see(r) : r.v[0]!.data })).filter((x) => x.d)
    return { cols: t.cols, rows: list.map((x) => x.d!), ids: list.map((x) => x.id), pk: t.primary?.at ?? [] }
  }
  finish(trx: Trx, commit: boolean) {
    if (!commit) for (const u of trx.undo.reverse()) u()
    trx.undo = []
    this.active.delete(trx.id)
    for (const [r, l] of this.rowLocks) { l.by.delete(trx.id); if (!l.by.size) this.rowLocks.delete(r) }
    this.spans = this.spans.filter((s) => s.trx !== trx.id)
    if (!this.active.size) for (const t of this.tables.values()) t.purge()
  }
  /** After locks are released, let waiting sessions try again. Returns what each one finished. */
  wake(): { session: Session; results: Result[] }[] {
    const done: { session: Session; results: Result[] }[] = []
    for (let again = true; again; ) {
      again = false
      for (const s of this.sessions) if (s.pending) { const p = s.pending; if (this.active.has(p.on)) continue; s.pending = undefined; const results = s.resume(p.rest); done.push({ session: s, results }); again = true }
    }
    return done
  }
  copy(): Database { return Database.load(this.dump()) }
  /** The whole database as SQL. */
  dump(): string {
    const out: string[] = []
    for (const t of this.tables.values()) {
      out.push(createSql(t) + ';')
      const live = t.scan().map((r) => r.v[0]!.data!)
      const keep = t.cols.map((_, i) => i).filter((i) => !t.cols[i]!.gen)
      for (let i = 0; i < live.length; i += 200) out.push(`INSERT INTO \`${t.name}\` (${keep.map((c) => '`' + t.cols[c]!.name + '`').join(', ')}) VALUES ${live.slice(i, i + 200).map((d) => '(' + keep.map((c) => quote(d[c]!)).join(', ') + ')').join(', ')};`)
    }
    return out.join('\n')
  }
  static load(sql: string, name?: string): Database {
    const db = new Database(name), s = db.session()
    s.fkChecks = false
    const bad = s.run(sql).find((r) => r.k === 'err')
    if (bad?.k === 'err') throw new Error(`${bad.msg}\n${bad.sql.slice(0, 200)}`)
    s.fkChecks = true
    db.sessions = []
    return db
  }
}
export const quote = (v: Val): string => v === null ? 'NULL' : typeof v === 'number' || v instanceof Dec || v instanceof Flt ? show(v)! : "'" + show(v)!.replace(/\\/g, '\\\\').replace(/'/g, "''") + "'"

export function typeText(t: Type): string {
  const n = lc(t.name), u = t.unsigned ? ' unsigned' : ''
  if (t.vals) return `${n}(${t.vals.map((v) => `'${v}'`).join(',')})`
  if (n === 'decimal') return `decimal(${t.a},${t.b})${u}`
  if ((n === 'varchar' || n === 'char' || (n === 'tinyint' && t.a === 1)) && t.a !== undefined) return `${n}(${t.a})${u}`
  return n + u
}
/** Print an expression the way SHOW CREATE TABLE does. */
function exprSql(e: Expr): string {
  switch (e.k) {
    case 'lit': return typeof e.v === 'string' ? `_utf8mb4'${e.v}'` : e.v === null ? 'NULL' : e.dec && e.dec !== 'e' ? e.dec : String(e.v)
    case 'col': return '`' + e.c + '`'
    case 'bin': return `(${exprSql(e.a)} ${e.op.toLowerCase()} ${exprSql(e.b)})`
    case 'un': return e.op === 'NOT' ? `(0 = ${exprSql(e.e)})` : `-(${exprSql(e.e)})`
    case 'between': return `(${exprSql(e.e)} ${e.not ? 'not ' : ''}between ${exprSql(e.lo)} and ${exprSql(e.hi)})`
    case 'in': return e.list ? `(${exprSql(e.e)} ${e.not ? 'not ' : ''}in (${e.list.map(exprSql).join(',')}))` : `(${e.raw})`
    case 'is': return `(${exprSql(e.e)} is ${e.not ? 'not ' : ''}${e.what.toLowerCase()})`
    case 'like': return `(${exprSql(e.e)} ${e.not ? 'not ' : ''}like ${exprSql(e.p)})`
    case 'fn': return `${e.f.toLowerCase()}(${e.args.map(exprSql).join(',')})`
  }
  return `(${e.raw})`
}
const defText = (c: Col): string | null => !c.def ? null : c.def.k === 'lit' ? (c.def.v === null ? null : show(coerce(c.def.dec && c.def.dec !== 'e' ? Dec.of(c.def.dec) : c.def.v, c, 1))) : c.def.k === 'fn' && /^(CURRENT_TIMESTAMP|NOW)$/.test(c.def.f) ? 'CURRENT_TIMESTAMP' : lc(c.def.raw)
export function createSql(t: Table): string {
  const lines = t.cols.map((c) => {
    const d = defText(c), text = ['text', 'json'].includes(lc(c.type.name))
    const lit = c.def?.k === 'lit'
    return `  \`${c.name}\` ${typeText(c.type)}${c.gen ? ` GENERATED ALWAYS AS (${c.gen.raw}) STORED` : ''}${c.notNull ? ' NOT NULL' : ''}${c.auto ? ' AUTO_INCREMENT' : d !== null ? ` DEFAULT ${lit ? `'${d.replace(/'/g, "''")}'` : d === 'CURRENT_TIMESTAMP' ? d : `(${d})`}` : c.notNull || text || c.gen ? '' : ' DEFAULT NULL'}${c.onUpdate ? ' ON UPDATE CURRENT_TIMESTAMP' : ''}${c.comment ? ` COMMENT '${c.comment}'` : ''}`
  })
  const cols = (a: string[]) => a.map((x) => '`' + x + '`').join(',')
  for (const i of [...t.indexes].sort((a, b) => +b.primary - +a.primary || +b.unique - +a.unique)) lines.push(i.primary ? `  PRIMARY KEY (${cols(i.cols)})` : `  ${i.unique ? 'UNIQUE ' : ''}KEY \`${i.name}\` (${cols(i.cols)})`)
  for (const f of t.fks) lines.push(`  CONSTRAINT \`${f.name}\` FOREIGN KEY (${f.cols.map((x) => '`' + x + '`').join(', ')}) REFERENCES \`${f.table}\` (${f.refCols.map((x) => '`' + x + '`').join(', ')})${f.onDelete !== 'NO ACTION' ? ' ON DELETE ' + f.onDelete : ''}${f.onUpdate !== 'NO ACTION' ? ' ON UPDATE ' + f.onUpdate : ''}`)
  for (const c of t.checks) lines.push(`  CONSTRAINT \`${c.name}\` CHECK (${exprSql(c.e)})`)
  return `CREATE TABLE \`${t.name}\` (\n${lines.join(',\n')}\n) ENGINE=InnoDB${t.auto > 1 ? ` AUTO_INCREMENT=${t.auto}` : ''} DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`
}

const INTS: Record<string, [number, number]> = { TINYINT: [-128, 127], SMALLINT: [-32768, 32767], MEDIUMINT: [-8388608, 8388607], INT: [-2147483648, 2147483647], BIGINT: [-9223372036854775808, 9223372036854775807] }
/** Notes about digits that were rounded away. */
const lost: string[] = []
/** Fit a value into a column, or fail the way MySQL's strict mode does. */
export function coerce(v: Val, c: Col, rowNo: number): Val {
  if (v === null) return null
  const t = c.type.name, text = () => show(v)!
  const range = INTS[t]
  if (range) {
    if (typeof v === 'string' && !/^\s*[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?\s*$/i.test(v)) throw /^\s*[+-]?\d/.test(v) ? new SqlError(1265, '01000', `Data truncated for column '${c.name}' at row ${rowNo}`) : new SqlError(1366, 'HY000', `Incorrect integer value: '${v}' for column '${c.name}' at row ${rowNo}`)
    const n = v instanceof Dec ? Number(v.round(0).n) : Math.round(toNum(v))
    const [lo, hi] = c.type.unsigned ? [0, range[1] - range[0]] : range
    if (n < lo || n > hi) throw new SqlError(1264, '22003', `Out of range value for column '${c.name}' at row ${rowNo}`)
    return n
  }
  switch (t) {
    case 'DECIMAL': {
      if (typeof v === 'string' && !/^\s*[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?\s*$/i.test(v)) throw new SqlError(1366, 'HY000', `Incorrect decimal value: '${v}' for column '${c.name}' at row ${rowNo}`)
      const was = toDec(typeof v === 'string' ? Dec.of(v) : v), d = was.round(c.type.b!)
      if (was.s > d.s && cmp(was, d) !== 0) lost.push(`Data truncated for column '${c.name}' at row ${rowNo}`)
      if ((d.n < 0n ? -d.n : d.n) >= 10n ** BigInt(c.type.a!) || (c.type.unsigned && d.n < 0n)) throw new SqlError(1264, '22003', `Out of range value for column '${c.name}' at row ${rowNo}`)
      return d
    }
    case 'DOUBLE': case 'FLOAT': return new Flt(t === 'FLOAT' ? Number(Math.fround(toNum(v)).toPrecision(6)) : toNum(v))
    case 'VARCHAR': case 'CHAR': { const s = text(); if ([...s].length > c.type.a!) throw new SqlError(1406, '22001', `Data too long for column '${c.name}' at row ${rowNo}`); return t === 'CHAR' ? s.replace(/ +$/, '') : s }
    case 'ENUM': { const s = text(), hit = c.type.vals!.find((x) => lc(x) === lc(s)) ?? (typeof v === 'number' ? c.type.vals![v - 1] : undefined); if (hit === undefined) throw new SqlError(1265, '01000', `Data truncated for column '${c.name}' at row ${rowNo}`); return hit }
    case 'SET': { const parts = text().split(',').filter(Boolean); if (parts.some((p) => !c.type.vals!.some((x) => lc(x) === lc(p)))) throw new SqlError(1265, '01000', `Data truncated for column '${c.name}' at row ${rowNo}`); return c.type.vals!.filter((x) => parts.some((p) => lc(p) === lc(x))).join(',') }
    case 'DATE': case 'DATETIME': case 'TIMESTAMP': { const d = toTm(v); if (!d) throw new SqlError(1292, '22007', `Incorrect ${t === 'DATE' ? 'date' : 'datetime'} value: '${text()}' for column '${c.name}' at row ${rowNo}`); return castTo(d, t === 'DATE' ? 'DATE' : 'DATETIME') }
    case 'TIME': { const d = v instanceof Tm ? v : parseClock(text()); if (!d) throw new SqlError(1292, '22007', `Incorrect time value: '${text()}' for column '${c.name}' at row ${rowNo}`); return castTo(d, 'TIME') }
    case 'JSON': { if (v instanceof Js) return v; try { return new Js(JSON.parse(text())) } catch { throw new SqlError(3140, '22032', `Invalid JSON text: "Invalid value." at position 0 in value for column '${c.name}'.`) } }
    case 'YEAR': return toNum(v)
  }
  return text()
}

export class Session {
  trx?: Trx
  level: Level = 'REPEATABLE READ'
  autocommit = true
  fkChecks = true
  vars = new Map<string, Val>()
  insertId = 0
  rowCount = 0
  warnings: { level: string; code: number; msg: string }[] = []
  pending?: { on: number; rest: Stmt[] }
  private out: Result[] = []
  private depth = 0
  private rowNo = 1
  constructor(public db: Database, public id: number) {}

  /** Run a script. Stops at the first error, like the mysql client does. */
  run(sql: string): Result[] {
    if (this.pending) return [{ k: 'err', code: 0, state: '', msg: 'This session is waiting for a lock. Finish the other transaction, or give up waiting.', sql }]
    const results: Result[] = []
    for (const part of splitScript(sql)) {
      let stmts: Stmt[], bad: SqlError | undefined
      try { stmts = parse(part) } catch (e) { if (!(e instanceof SqlError)) throw e; bad = e; stmts = (e as SqlError & { before?: Stmt[] }).before ?? [] }
      results.push(...this.resume(stmts))
      const last = results.at(-1)
      if (last?.k === 'err' || last?.k === 'wait') return results
      if (bad) { results.push({ k: 'err', code: bad.code, state: bad.state, msg: bad.message, sql: part.trim() }); return results }
    }
    return results
  }
  resume(stmts: Stmt[]): Result[] {
    const all: Result[] = []
    for (const [i, s] of stmts.entries()) {
      this.out = []
      try { this.exec(s); all.push(...this.out) } catch (e) {
        all.push(...this.out)
        if (e instanceof Wait) { this.pending = { on: e.on, rest: stmts.slice(i) }; all.push({ k: 'wait', on: e.on, sql: s.raw }); return all }
        if (e instanceof RangeError) e = new SqlError(1436, 'HY000', 'Thread stack overrun: the statement nested too deeply')
        if (!(e instanceof SqlError)) throw e
        all.push({ k: 'err', code: e.code, state: e.state, msg: e.message, sql: s.raw })
        return all
      }
    }
    return all
  }
  /** What happens after innodb_lock_wait_timeout seconds. */
  giveUp(): Result[] {
    if (!this.pending) return []
    const sql = this.pending.rest[0]!.raw
    this.pending = undefined
    return [{ k: 'err', code: 1205, state: 'HY000', msg: 'Lock wait timeout exceeded; try restarting transaction', sql }]
  }
  /** Run one SELECT slowly, writing down the rows after every step. */
  trace(sql: string): TraceStep[] | null {
    try {
      const s = parse(sql).at(-1)
      if (s?.k !== 'query') return null
      let q: Query = s.q
      const cx = this.ctx()
      while (q.k === 'with') { compileQuery({ ...q, q: { k: 'select', distinct: false, items: [{ e: { k: 'lit', v: 1, raw: '1' }, raw: '1' }], joins: [], group: [], windows: {}, order: [] } }, undefined, cx); q = q.q }
      if (s.q.k === 'with' || q.k !== 'select') return null
      cx.trace = []; cx.noIndex = true
      compileQuery(q, undefined, cx).run(EMPTY)
      return cx.trace
    } catch { return null }
  }
  explain(sql: string): PlanRow[] | null {
    try { const s = parse(sql).at(-1); return s ? this.planOf(s) : null } catch { return null }
  }

  // ---- visibility and locks ----
  private snapshot(): View { return { active: new Set([...this.db.active.keys()].filter((i) => i !== this.trx?.id)), max: this.db.nextTrx } }
  see(r: Row): Val[] | null {
    const t = this.trx
    if (r.v.length === 1 && (!t?.view || r.v[0]!.trx < t.view.max)) return r.v[0]!.data
    if (t?.level === 'READ UNCOMMITTED' || (!t && this.level === 'READ UNCOMMITTED')) return r.v[0]!.data
    const view = t?.view ?? this.snapshot()
    for (const v of r.v) if (v.trx === t?.id || (v.trx < view.max && !view.active.has(v.trx))) return v.data
    return null
  }
  private current(r: Row): Val[] | null {
    // The newest version, or for a row another transaction is changing, the last committed one.
    for (const v of r.v) if (v.trx === this.trx?.id || !this.db.active.has(v.trx)) return v.data
    return null
  }
  private lock(r: Row, mode: 'S' | 'X') {
    const me = this.trx!.id, l = this.db.rowLocks.get(r)
    const other = l && [...l.by].find((x) => x !== me)
    if (other !== undefined && (mode === 'X' || l!.mode === 'X')) this.blocked(other)
    if (!l) this.db.rowLocks.set(r, { mode, by: new Set([me]) })
    else { l.by.add(me); if (mode === 'X') l.mode = 'X' }
  }
  private blocked(by: number): never {
    // Follow who waits for whom. Coming back to this session means a deadlock.
    let on: number | undefined = by
    const seen = new Set<number>()
    while (on !== undefined && !seen.has(on)) {
      if (on === this.trx!.id) break
      seen.add(on)
      const s: Session | undefined = this.db.sessions.find((x) => x.trx?.id === on)
      on = s?.pending?.on
    }
    if (on === this.trx!.id) { const t = this.trx!; this.trx = undefined; this.db.finish(t, false); throw new SqlError(1213, '40001', 'Deadlock found when trying to get lock; try restarting transaction') }
    throw new Wait(by)
  }
  private gapCheck(t: Table, d: Val[]) { const s = this.db.spans.find((x) => x.trx !== this.trx!.id && x.table === t && x.hit(d)); if (s) this.blocked(s.trx) }

  private fnCtx(): FnCtx { return { now: () => this.db.now(), insertId: this.insertId, db: this.db.name, rowCount: this.rowCount, conn: this.id } }
  ctx(frame?: Frame, lock?: 'S' | 'X', targets?: Set<string>): Ctx {
    const { db } = this
    const strict = this.trx && (this.trx.level === 'REPEATABLE READ' || this.trx.level === 'SERIALIZABLE')
    return {
      fn: this.fnCtx(), db: db.name, frame, stats: { examined: 0, sort: false },
      table: (n) => db.tables.get(lc(n)) ?? db.views.get(lc(n)),
      read: lock ? (r) => this.current(r) : (r) => this.see(r),
      touch: lock ? (r) => { if (strict) this.lock(r, lock) } : undefined,
      span: lock && strict ? (table, hit) => { db.spans.push({ trx: this.trx!.id, table, hit }) } : undefined,
      lockTables: targets,
      userVar: (n) => n.startsWith('@@') ? this.sysVar(n.replace(/^@@(session\.|global\.)?/, '')) : this.vars.get(n) ?? null,
      setUserVar: (n, v) => { this.vars.set(n, v) },
      callFn: (n, args) => { const r = db.routines.get('f:' + lc(n)); return r ? (args.length || !r.stmt.params.length ? this.callFunction(r, args) : null) : undefined },
    }
  }
  private sysVar(n: string): Val {
    const known: Record<string, Val> = { autocommit: this.autocommit ? 1 : 0, transaction_isolation: this.level.replace(' ', '-'), tx_isolation: this.level.replace(' ', '-'), version: '8.4.0-baori', sql_mode: 'ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION', innodb_lock_wait_timeout: 50, cte_max_recursion_depth: 1000, foreign_key_checks: this.fkChecks ? 1 : 0, max_connections: 151, innodb_buffer_pool_size: 134217728 }
    if (!(n in known)) throw new SqlError(1193, 'HY000', `Unknown system variable '${n}'`)
    return known[n]!
  }

  // ---- transactions ----
  private open(explicit: boolean): Trx { const t: Trx = { id: this.db.nextTrx++, level: this.level, explicit, undo: [], saves: [] }; this.db.active.set(t.id, t); return (this.trx = t) }
  private end(commit: boolean) { const t = this.trx; if (!t) return; this.trx = undefined; this.db.finish(t, commit) }
  /** Run one statement inside a transaction, undoing only that statement if it fails. */
  private atomic<T>(f: () => T): T {
    if (this.depth) return f()
    const own = !this.trx
    const t = this.trx ?? this.open(!this.autocommit)
    if (!t.view || t.level === 'READ COMMITTED' || t.level === 'READ UNCOMMITTED') t.view = this.snapshot()
    const mark = t.undo.length
    this.depth++
    try { const r = f(); if (own && this.autocommit) this.end(true); return r } catch (e) {
      if (this.trx === t) { while (t.undo.length > mark) t.undo.pop()!(); if (own && this.autocommit) this.end(e instanceof Wait ? false : false) }
      throw e
    } finally { this.depth-- }
  }

  private ok(sql: string, affected = 0, extra: Partial<Result & { k: 'ok' }> = {}) { this.rowCount = affected; if (this.depth < 2) this.out.push({ k: 'ok', affected, sql, ...extra }) }
  private rows(cols: string[], rows: Val[][], sql: string, st?: { examined: number; sort: boolean }) {
    const num = cols.map((_, i) => { let any = false; for (const r of rows) { const v = r[i]; if (v === null || v === undefined) continue; if (typeof v === 'string' || v instanceof Tm || v instanceof Js) return false; any = true } return any })
    this.rowCount = -1
    this.out.push({ k: 'rows', cols, rows, num, examined: st?.examined ?? rows.length, sorted: !!st?.sort, sql })
  }
  private table(n: string): Table { const t = this.db.tables.get(lc(n)); if (!t) throw new SqlError(1146, '42S02', `Table '${this.db.name}.${n}' doesn't exist`); return t }

  exec(s: Stmt, frame?: Frame): void {
    if (!['show', 'query'].includes(s.k) && !this.depth) this.warnings = []
    switch (s.k) {
      case 'query': return this.select(s.q, s.raw, frame)
      case 'insert': return this.atomic(() => this.insert(s, frame))
      case 'update': return this.atomic(() => this.update(s, frame))
      case 'delete': return this.atomic(() => this.remove(s, frame))
      case 'begin': this.end(true); this.open(true); return this.ok(s.raw)
      case 'commit': this.end(true); return this.ok(s.raw)
      case 'rollback':
        if (s.to) { const i = this.trx?.saves.findLastIndex((x) => lc(x.name) === lc(s.to!)) ?? -1; if (i < 0) throw new SqlError(1305, '42000', `SAVEPOINT ${s.to} does not exist`); const t = this.trx!; while (t.undo.length > t.saves[i]!.at) t.undo.pop()!(); t.saves.length = i + 1; return this.ok(s.raw) }
        this.end(false); return this.ok(s.raw)
      case 'savepoint': if (this.trx) { this.trx.saves = this.trx.saves.filter((x) => lc(x.name) !== lc(s.name)); this.trx.saves.push({ name: s.name, at: this.trx.undo.length }) } return this.ok(s.raw)
      case 'release': { const n = this.trx?.saves.length ?? 0; if (this.trx) this.trx.saves = this.trx.saves.filter((x) => lc(x.name) !== lc(s.name)); if (n === (this.trx?.saves.length ?? 0)) throw new SqlError(1305, '42000', `SAVEPOINT ${s.name} does not exist`); return this.ok(s.raw) }
      case 'isolation': this.level = s.level as Level; if (this.trx && !this.trx.undo.length && !this.trx.view) this.trx.level = this.level; return this.ok(s.raw)
      case 'set': return this.set(s, frame)
      case 'use': if (lc(s.name) !== lc(this.db.name)) throw new SqlError(1049, '42000', `Unknown database '${s.name}'`); return this.ok(s.raw, 0, { note: 'Database changed' })
      case 'createDb': return this.ok(s.raw, 1, { note: 'Baori keeps one database per lab, so this one was not really created.' })
      case 'noop': return this.ok(s.raw, 0, { note: 'Accepted, but accounts and server settings do nothing in the browser.' })
      case 'explain': {
        if (s.analyze) { if (s.s.k !== 'query') throw new SqlError(1064, '42000', 'EXPLAIN ANALYZE works on SELECT here'); const cx = this.ctx(frame); const t0 = compileQuery(s.s.q, undefined, cx).run(EMPTY).length; const plan = this.planOf(s.s, frame); return this.rows(['EXPLAIN'], [[plan.map((p) => `-> ${p.type === 'ALL' ? 'Table scan' : p.type === 'index' ? 'Index scan' : p.type === 'range' ? 'Index range scan' : 'Index lookup'} on ${p.table}${p.key ? ` using ${p.key}` : ''}  (rows=${p.rows ?? '?'})${p.extra ? `  [${p.extra}]` : ''}`).join('\n') + `\n-> ${t0} rows returned, ${cx.stats.examined} rows examined`]], s.raw) }
        const p = this.planOf(s.s, frame)
        return this.rows(['id', 'select_type', 'table', 'partitions', 'type', 'possible_keys', 'key', 'key_len', 'ref', 'rows', 'filtered', 'Extra'], p.map((r) => [r.id, r.select, r.table, null, r.type, r.possible, r.key, r.keyLen, r.ref, r.rows, r.filtered === null ? null : new Flt(r.filtered), r.extra || null]), s.raw)
      }
      case 'describe': { const t = this.db.views.get(lc(s.table)); if (t) { const c = this.sourceOf(s.table); return this.rows(['Field', 'Type', 'Null', 'Key', 'Default', 'Extra'], c.cols.map((x) => [x.name, x.type ? typeText(x.type) : 'varchar(255)', 'YES', '', null, '']), s.raw) } return this.describe(this.table(s.table), s.raw) }
      case 'show': return this.show(s)
      case 'call': return this.call(s, frame)
      case 'block': case 'if': case 'caseStmt': case 'while': case 'repeat': case 'loop': case 'leave': case 'iterate': case 'return': case 'signal': case 'declare': case 'open': case 'close': case 'fetch': case 'cursor': case 'handler':
        return this.program(s, frame ?? { vars: new Map() })
      default:
        // Changing the schema commits whatever was open. That surprises everyone once.
        if (!this.depth) this.end(true)
        return this.ddl(s)
    }
  }
  private planOf(s: Stmt, frame?: Frame): PlanRow[] {
    const cx = this.ctx(frame)
    cx.plans = []; cx.planIds = { n: 0 }
    let q: Query
    if (s.k === 'query') q = s.q
    else if (s.k === 'update' || s.k === 'delete') q = { ...s.q, items: [{ e: { k: 'star', raw: '*' }, raw: '*' }] }
    else throw new SqlError(1064, '42000', 'EXPLAIN needs a SELECT, UPDATE or DELETE')
    compileQuery(q, undefined, cx, 'SIMPLE')
    const plans = cx.plans
    if (plans.some((p) => p.id !== null && p.id > 1)) for (const p of plans) if (p.select === 'SIMPLE') p.select = 'PRIMARY'
    if (s.k !== 'query') for (const p of plans) { if (p.select === 'SIMPLE') p.select = s.k.toUpperCase(); p.extra = p.extra.replace(/;? ?Using index$/, '') }
    return plans
  }

  private select(q: Query, raw: string, frame?: Frame) {
    const lockQ = q.k === 'select' ? q.lock : undefined
    const mode = lockQ === 'UPDATE' ? 'X' : lockQ === 'SHARE' || (this.trx?.level === 'SERIALIZABLE' && this.trx.explicit) ? 'S' : undefined
    this.atomic(() => {
      const cx = this.ctx(frame, mode)
      const c = compileQuery(q, undefined, cx)
      if (mode && q.k === 'select' && q.skip) {
        // NOWAIT and SKIP LOCKED turn a wait into an answer.
        const touch = cx.touch!, me = this.trx!.id
        cx.touch = (r) => { const l = this.db.rowLocks.get(r); const held = l && [...l.by].some((x) => x !== me) && (mode === 'X' || l.mode === 'X'); if (held && q.skip === 'NOWAIT') throw new SqlError(3572, 'HY000', 'Statement aborted because lock(s) could not be acquired immediately and NOWAIT is set.'); if (!held) touch(r) }
        const read = cx.read
        cx.read = (r) => { const l = this.db.rowLocks.get(r); return l && [...l.by].some((x) => x !== me) ? null : read(r) }
      }
      if (mode) (c as Compiled).envs = { rows: [] }
      const rows = c.run(EMPTY)
      if (mode && this.trx?.level.startsWith('READ')) for (const e of c.envs!.rows) for (const d of e.r) { const r = d && rowOf.get(d); if (r) this.lock(r, mode) }
      const into = q.k === 'with' ? q.q.into : q.into
      if (into) {
        if (rows.length > 1) throw new SqlError(1172, '42000', 'Result consisted of more than one row')
        if (rows.length) into.forEach((n, i) => this.assign(n, rows[0]![i]!, frame)); else if (frame) this.notFound(frame)
        if (frame) this.rowCount = rows.length; else this.ok(raw, rows.length)
        return
      }
      this.rows(c.cols.map((x) => x.name), rows, raw, cx.stats)
    })
  }

  // ---- changing rows ----
  private write(t: Table, r: Row | undefined, data: Val[] | null): Row {
    const trx = this.trx!
    if (r) { t.put(r, trx.id, data); const row = r; trx.undo.push(() => t.pop(row)); return r }
    const n = t.insert(trx.id, data!)
    trx.undo.push(() => t.pop(n))
    return n
  }
  private rowScope(t: Table, extra?: { as: string; cols: { name: string }[] }): Scope { return { srcs: [{ as: t.name, table: t, cols: t.cols.map((c) => ({ name: c.name, type: c.type })) }, ...(extra ? [extra] : [])] } }
  private finishRow(t: Table, d: Val[], cx: Ctx, provided?: Set<number>) {
    t.cols.forEach((c, i) => { if (c.gen) d[i] = coerce(compile(c.gen, this.rowScope(t), cx)({ r: [d] }), c, this.rowNo) })
    t.cols.forEach((c, i) => { if (c.notNull && d[i] === null) throw provided && !provided.has(i) && !c.def && !c.auto ? new SqlError(1364, 'HY000', `Field '${c.name}' doesn't have a default value`) : new SqlError(1048, '23000', `Column '${c.name}' cannot be null`) })
    for (const k of t.checks) if (truth(compile(k.e, this.rowScope(t), cx)({ r: [d] })) === false) throw new SqlError(3819, 'HY000', `Check constraint '${k.name}' is violated.`)
  }
  private findDuplicate(t: Table, d: Val[], self?: Row): { row: Row; index: Index } | undefined {
    for (const ix of [...t.indexes].sort((a, b) => +b.primary - +a.primary)) {
      if (!ix.unique || ix.at.some((i) => d[i] === null)) continue
      const key = ix.at.map((i) => d[i]!)
      for (const r of ix.find(key)) if (r !== self) { if (r.v[0]!.trx !== this.trx!.id && this.db.active.has(r.v[0]!.trx)) this.blocked(r.v[0]!.trx); return { row: r, index: ix } }
      // A row someone else is deleting still holds its key until they commit.
      for (const r of t.multi) if (r !== self && r.v[0]!.trx !== this.trx!.id && this.db.active.has(r.v[0]!.trx) && r.v.some((v) => v.data && ix.key(v.data) === ix.key(d))) this.blocked(r.v[0]!.trx)
    }
  }
  private duplicate(t: Table, ix: Index, d: Val[]) { return new SqlError(1062, '23000', `Duplicate entry '${ix.at.map((i) => show(d[i]!)).join('-')}' for key '${t.name}.${ix.name}'`) }
  private fkText(child: Table, f: Fk) { return `(\`${this.db.name}\`.\`${child.name}\`, CONSTRAINT \`${f.name}\` FOREIGN KEY (${f.cols.map((c) => '`' + c + '`').join(', ')}) REFERENCES \`${f.table}\` (${f.refCols.map((c) => '`' + c + '`').join(', ')})${f.onDelete !== 'NO ACTION' ? ' ON DELETE ' + f.onDelete : ''}${f.onUpdate !== 'NO ACTION' ? ' ON UPDATE ' + f.onUpdate : ''})` }
  private lookup(t: Table, cols: string[], vals: Val[]): Row[] {
    const at = cols.map((c) => t.col(c)), ix = t.indexes.find((i) => i.at.length === at.length && at.every((c, n) => i.at[n] === c))
    if (ix) return ix.find(vals)
    return t.scan().filter((r) => at.every((c, n) => { const v = r.v[0]!.data![c]!; return v !== null && vals[n] !== null && cmp(v, vals[n]!) === 0 }))
  }
  private checkParents(t: Table, d: Val[], old?: Val[]) {
    if (!this.fkChecks) return
    for (const f of t.fks) {
      const vals = f.cols.map((c) => d[t.col(c)]!)
      if (vals.some((x) => x === null) || (old && f.cols.every((c) => keyOf(old[t.col(c)]!) === keyOf(d[t.col(c)]!)))) continue
      const p = this.db.tables.get(lc(f.table))
      const hit = p && this.lookup(p, f.refCols, vals)[0]
      if (!hit) throw new SqlError(1452, '23000', `Cannot add or update a child row: a foreign key constraint fails ${this.fkText(t, f)}`)
      if (hit.v[0]!.data !== d) this.lock(hit, 'S')
    }
  }
  private children(t: Table): { child: Table; f: Fk }[] { return [...this.db.tables.values()].flatMap((c) => c.fks.filter((f) => lc(f.table) === lc(t.name)).map((f) => ({ child: c, f }))) }
  private parentChange(t: Table, old: Val[], next: Val[] | null) {
    if (!this.fkChecks) return
    for (const { child, f } of this.children(t)) {
      const key = f.refCols.map((c) => old[t.col(c)]!)
      const newKey = next && f.refCols.map((c) => next[t.col(c)]!)
      if (newKey && key.every((k, i) => keyOf(k) === keyOf(newKey[i]!))) continue
      const kids = this.lookup(child, f.cols, key)
      if (!kids.length) continue
      const action = next ? f.onUpdate : f.onDelete
      if (action !== 'CASCADE' && action !== 'SET NULL') throw new SqlError(1451, '23000', `Cannot delete or update a parent row: a foreign key constraint fails ${this.fkText(child, f)}`)
      for (const k of kids) {
        this.lock(k, 'X')
        const d = k.v[0]!.data!
        if (action === 'CASCADE' && !next) this.deleteRow(child, k, true)
        else { const n = [...d]; f.cols.forEach((c, i) => { n[child.col(c)] = action === 'CASCADE' ? newKey![i]! : null }); this.parentChange(child, d, n); this.write(child, k, n) }
      }
    }
  }
  private fire(t: Table, time: string, event: string, now: Val[] | null, old: Val[] | null) {
    for (const g of t.triggers) if (g.time === time && g.event === event) { this.depth++; try { this.program(g.body, { vars: new Map(), now, old, table: t }) } finally { this.depth-- } }
  }
  private insert(s: Stmt & { k: 'insert' }, frame?: Frame) {
    const t = this.table(s.table)
    const cx = this.ctx(frame, 'X', new Set())
    const names = s.cols?.length ? s.cols : s.rows?.every((r) => !r.length) ? [] : t.cols.filter((c) => !c.gen || !s.cols).map((c) => c.name)
    const at = names.map((n) => { const i = t.col(n); if (i < 0) throw new SqlError(1054, '42S22', `Unknown column '${n}' in 'field list'`); return i })
    if (new Set(at).size < at.length) throw new SqlError(1110, '42000', `Column '${names.find((n, i) => at.indexOf(at[i]!) !== i)}' specified twice`)
    let rows: (Val | 'DEFAULT')[][]
    const defaultOf = (i: number): Val => { const c = t.cols[i]!; return c.def ? compile(c.def, undefined, cx)(EMPTY) : null }
    if (s.rows) {
      const sc = this.rowScope(t)
      rows = s.rows.map((r, n) => { if (r.length !== at.length) throw new SqlError(1136, '21S01', `Column count doesn't match value count at row ${n + 1}`); return r.map((e) => (e === 'DEFAULT' ? 'DEFAULT' : compile(e, sc, cx)(EMPTY))) })
    } else { const c = compileQuery(s.q!, undefined, { ...cx, read: (r) => this.see(r), touch: undefined, span: undefined, stats: cx.stats }); if (c.cols.length !== at.length) throw new SqlError(1136, '21S01', "Column count doesn't match value count at row 1"); rows = c.run(EMPTY) }
    let added = 0, dups = 0, affected = 0, first = 0
    lost.length = 0
    const provided = new Set(at)
    rows.forEach((vals, n) => {
      this.rowNo = n + 1
      try {
        const d: Val[] = t.cols.map((_, i) => (provided.has(i) ? null : defaultOf(i)))
        at.forEach((i, j) => { const c = t.cols[i]!; if (c.gen && vals[j] !== 'DEFAULT') throw new SqlError(3105, 'HY000', `The value specified for generated column '${c.name}' in table '${t.name}' is not allowed.`); d[i] = vals[j] === 'DEFAULT' ? defaultOf(i) : (vals[j] as Val) })
        const has = new Set([...provided].filter((i) => vals[at.indexOf(i)] !== 'DEFAULT'))
        this.fire(t, 'BEFORE', 'INSERT', d, null)
        t.cols.forEach((c, i) => { if (c.auto && (d[i] === null || (typeof d[i] === 'number' && d[i] === 0))) { d[i] = t.auto; if (!first) first = t.auto } else d[i] = coerce(d[i]!, c, n + 1) })
        this.finishRow(t, d, cx, has)
        const auto = t.cols.findIndex((c) => c.auto)
        const take = () => { if (auto >= 0 && toNum(d[auto]!) >= t.auto) t.auto = toNum(d[auto]!) + 1 }
        for (let dup = this.findDuplicate(t, d); dup; dup = this.findDuplicate(t, d)) {
          if (s.replace) { take(); this.lock(dup.row, 'X'); this.deleteRow(t, dup.row); dups++; affected++; continue }
          if (s.dup) {
            take()
            this.lock(dup.row, 'X')
            const old = dup.row.v[0]!.data!, next = [...old]
            const sc = this.rowScope(t, { as: s.alias ?? '%new%', cols: t.cols.map((c) => ({ name: c.name, type: c.type })) })
            if (!s.alias) sc.srcs[1]!.hide = new Set(t.cols.map((c) => lc(c.name)))
            for (const [c, e] of s.dup) { const i = t.col(c); if (i < 0) throw new SqlError(1054, '42S22', `Unknown column '${c}' in 'field list'`); next[i] = coerce(compile(e, sc, cx)({ r: [next, d] }), t.cols[i]!, n + 1) }
            if (next.some((v, i) => keyOf(v) !== keyOf(old[i]!) || show(v) !== show(old[i]!))) { this.applyUpdate(t, dup.row, old, next, cx); affected += 2 }
            dups++
            return
          }
          take()
          throw this.duplicate(t, dup.index, d)
        }
        take()
        this.checkParents(t, d)
        this.gapCheck(t, d)
        const r = this.write(t, undefined, d)
        this.lock(r, 'X')
        added++; affected++
        this.fire(t, 'AFTER', 'INSERT', d, null)
      } catch (e) { if (s.ignore && e instanceof SqlError && [1062, 1452, 1048, 3819, 1265, 1366, 1364].includes(e.code)) { dups++; this.warnings.push({ level: 'Warning', code: e.code, msg: e.message }); return } throw e }
    })
    if (first) this.insertId = first
    for (const m of lost) this.warnings.push({ level: 'Note', code: 1265, msg: m })
    const many = rows.length > 1 || !!s.q
    this.ok(s.raw, affected, { insertId: first || undefined, info: many ? `Records: ${rows.length}  Duplicates: ${dups}  Warnings: ${this.warnings.length}` : undefined, warnings: this.warnings.map((w) => w.msg) })
    void added
  }
  private applyUpdate(t: Table, r: Row, old: Val[], next: Val[], cx: Ctx) {
    this.fire(t, 'BEFORE', 'UPDATE', next, old)
    t.cols.forEach((c, i) => { if (c.onUpdate && show(next[i]!) === show(old[i]!)) next[i] = new Tm('datetime', Math.floor(this.db.now() / 1000) * 1000); next[i] = coerce(next[i]!, c, this.rowNo) })
    this.finishRow(t, next, cx)
    const dup = this.findDuplicate(t, next, r)
    if (dup) throw this.duplicate(t, dup.index, next)
    this.checkParents(t, next, old)
    this.parentChange(t, old, next)
    this.write(t, r, next)
    this.fire(t, 'AFTER', 'UPDATE', next, old)
  }
  private deleteRow(t: Table, r: Row, quiet = false) {
    const d = r.v[0]!.data!
    if (!quiet) this.fire(t, 'BEFORE', 'DELETE', null, d)
    this.parentChange(t, d, null)
    this.write(t, r, null)
    if (!quiet) this.fire(t, 'AFTER', 'DELETE', null, d)
  }
  /** Find the rows an UPDATE or DELETE will touch, locking them on the way. */
  private targets(q: Select, frame: Frame | undefined, which: (sc: Scope) => number[]): { envs: Env[]; sc: Scope; cx: Ctx; at: number[] } {
    const sc: Scope = { srcs: [], refs: [] }
    const probe: Scope = { srcs: [q.from!, ...q.joins.map((j) => j.src)].map((f) => makeSource(f, undefined, this.ctx(frame))) }
    const at = which(probe)
    const cx = this.ctx(frame, 'X', new Set(at.map((i) => lc(probe.srcs[i]!.as))))
    const plan = planFrom(q, sc, cx)
    let envs = plan.run(EMPTY)
    if (q.order.length) { const f = q.order.map((o) => ({ desc: o.desc, f: compile(o.e, sc, cx, 'order clause') })); const k = new Map(envs.map((e) => [e, f.map((o) => o.f(e))])); envs.sort((a, b) => { for (let i = 0; i < f.length; i++) { const x = k.get(a)![i]!, y = k.get(b)![i]!; const c = order(x, y); if (c) return f[i]!.desc ? -c : c } return 0 }) }
    if (q.limit) envs = envs.slice(0, toNum(compile(q.limit, undefined, cx)(EMPTY)))
    for (const e of envs) for (const i of at) { const r = e.r[i] && rowOf.get(e.r[i]); if (r) { this.lock(r, 'X') } }
    return { envs, sc, cx, at }
  }
  private update(s: Stmt & { k: 'update' }, frame?: Frame) {
    const find = (sc: Scope) => s.sets.map(([c]) => { const hits = sc.srcs.map((_, i) => i).filter((i) => (!c.t || lc(sc.srcs[i]!.as) === lc(c.t)) && sc.srcs[i]!.cols.some((x) => lc(x.name) === lc(c.c))); if (!hits.length) throw new SqlError(1054, '42S22', `Unknown column '${c.t ? c.t + '.' : ''}${c.c}' in 'field list'`); if (hits.length > 1) throw new SqlError(1052, '23000', `Column '${c.c}' in field list is ambiguous`); return hits[0]! })
    let which: number[] = []
    const { envs, sc, cx } = this.targets(s.q, frame, (p) => { which = find(p); for (const i of which) if (!p.srcs[i]!.table) throw new SqlError(1288, 'HY000', `The target table ${p.srcs[i]!.as} of the UPDATE is not updatable`); return [...new Set(which)] })
    const fns = s.sets.map(([c, e], n) => { const t = sc.srcs[which[n]!]!.table!, i = t.col(c.c), col = t.cols[i]!; if (col.gen) throw new SqlError(3105, 'HY000', `The value specified for generated column '${col.name}' in table '${t.name}' is not allowed.`); return { src: which[n]!, i, f: e === 'DEFAULT' ? () => (col.def ? compile(col.def, undefined, cx)(EMPTY) : null) : compile(e, sc, cx) } })
    let matched = 0, changed = 0
    lost.length = 0
    for (const src of new Set(which)) {
      const t = sc.srcs[src]!.table!, done = new Set<Row>()
      const work = envs.flatMap((e) => { const r = e.r[src] && rowOf.get(e.r[src]); if (!r || done.has(r)) return []; done.add(r); return [{ e, r }] })
      for (const { e, r } of work) {
        matched++
        this.rowNo = matched
        const old = r.v[0]!.data!, next = [...old], env: Env = { r: e.r.map((x, i) => (i === src ? next : x)) }
        for (const f of fns) if (f.src === src) next[f.i] = coerce(f.f(env), t.cols[f.i]!, matched)
        if (next.every((v, i) => show(v) === show(old[i]!))) continue
        this.applyUpdate(t, r, old, next, cx)
        changed++
      }
    }
    for (const m of lost) this.warnings.push({ level: 'Note', code: 1265, msg: m })
    this.ok(s.raw, changed, { info: `Rows matched: ${matched}  Changed: ${changed}  Warnings: ${lost.length}`, warnings: [...lost] })
  }
  private remove(s: Stmt & { k: 'delete' }, frame?: Frame) {
    const { envs, sc, at } = this.targets(s.q, frame, (p) => s.targets ? s.targets.map((n) => { const i = p.srcs.findIndex((x) => lc(x.as) === lc(n)); if (i < 0) throw new SqlError(1109, '42S02', `Unknown table '${n}' in MULTI DELETE`); return i }) : [0])
    let n = 0
    for (const src of at) { const t = sc.srcs[src]!.table; if (!t) throw new SqlError(1288, 'HY000', `The target table ${sc.srcs[src]!.as} of the DELETE is not updatable`); const done = new Set<Row>(); for (const e of envs) { const r = e.r[src] && rowOf.get(e.r[src]); if (!r || done.has(r) || !r.v[0]?.data) continue; done.add(r); this.deleteRow(t, r); n++ } }
    this.ok(s.raw, n)
  }

  // ---- schema ----
  private toCol(c: ColDef): Col { return { name: c.name, type: c.type, notNull: c.notNull || !!c.pk, def: c.def, auto: c.auto, gen: c.gen, onUpdate: c.onUpdate, comment: c.comment } }
  private keyName(t: Table, base: string) { let n = base; for (let i = 2; t.indexes.some((x) => lc(x.name) === lc(n)); i++) n = `${base}_${i}`; return n }
  private addKey(t: Table, type: 'PRIMARY' | 'UNIQUE' | 'INDEX', name: string | undefined, cols: string[]) {
    const at = cols.map((c) => { const i = t.col(c); if (i < 0) throw new SqlError(1072, '42000', `Key column '${c}' doesn't exist in table`); return i })
    if (type === 'PRIMARY') { if (t.primary) throw new SqlError(1068, '42000', 'Multiple primary key defined'); for (const i of at) t.cols[i]!.notNull = true }
    if (name && t.indexes.some((x) => lc(x.name) === lc(name))) throw new SqlError(1061, '42000', `Duplicate key name '${name}'`)
    for (const i of at) if (['TEXT', 'JSON', 'BLOB'].includes(t.cols[i]!.type.name)) throw t.cols[i]!.type.name === 'JSON' ? new SqlError(3152, '42000', `JSON column '${t.cols[i]!.name}' supports indexing only via generated columns on a specified JSON path.`) : new SqlError(1170, '42000', `BLOB/TEXT column '${t.cols[i]!.name}' used in key specification without a key length`)
    const ix = new Index(type === 'PRIMARY' ? 'PRIMARY' : name ?? this.keyName(t, cols[0]!), at.map((i) => t.cols[i]!.name), at, type !== 'INDEX', type === 'PRIMARY')
    if (ix.unique) { const seen = new Set<string>(); for (const r of t.scan()) { const d = r.v[0]!.data!; if (at.some((i) => d[i] === null)) { if (type === 'PRIMARY') throw new SqlError(1138, '22004', 'Invalid use of NULL value'); continue } const k = ix.key(d); if (seen.has(k)) throw this.duplicate(t, ix, d); seen.add(k) } }
    // The foreign key's own index gives way to a better one that starts with the same columns.
    t.addIndex(ix)
  }
  private addFk(t: Table, name: string | undefined, cols: string[], ref: { table: string; cols: string[]; onDelete: string; onUpdate: string }) {
    const p = lc(ref.table) === lc(t.name) ? t : this.db.tables.get(lc(ref.table))
    const n = name ?? `${t.name}_ibfk_${t.fks.length + 1}`
    for (const c of cols) if (t.col(c) < 0) throw new SqlError(1072, '42000', `Key column '${c}' doesn't exist in table`)
    if (this.fkChecks) {
      if (!p) throw new SqlError(1824, 'HY000', `Failed to open the referenced table '${ref.table}'`)
      for (const c of ref.cols) if (p.col(c) < 0) throw new SqlError(3734, 'HY000', `Failed to add the foreign key constraint. Missing column '${c}' for constraint '${n}' in the referenced table '${p.name}'`)
      cols.forEach((c, i) => { const a = t.cols[t.col(c)]!, b = p.cols[p.col(ref.cols[i]!)]!; if (a.type.name !== b.type.name && !(a.type.name.includes('CHAR') && b.type.name.includes('CHAR'))) throw new SqlError(3780, 'HY000', `Referencing column '${a.name}' and referenced column '${b.name}' in foreign key constraint '${n}' are incompatible.`) })
      if (!p.indexes.some((i) => i.unique && i.at.length === ref.cols.length && ref.cols.every((c, k) => i.at[k] === p.col(c)))) throw new SqlError(6125, 'HY000', `Failed to add the foreign key constraint. Missing unique key for constraint '${n}' in the referenced table '${p.name}'`)
    }
    if (!t.indexes.some((i) => cols.every((c, k) => i.at[k] === t.col(c)))) this.addKey(t, 'INDEX', name, cols)
    const f: Fk = { name: n, cols, table: p?.name ?? ref.table, refCols: ref.cols, onDelete: ref.onDelete, onUpdate: ref.onUpdate }
    t.fks.push(f)
    if (this.fkChecks) for (const r of t.scan()) { const v = cols.map((c) => r.v[0]!.data![t.col(c)]!); if (!v.some((x) => x === null) && !this.lookup(p!, ref.cols, v).length) { t.fks.pop(); throw new SqlError(1452, '23000', `Cannot add or update a child row: a foreign key constraint fails ${this.fkText(t, f)}`) } }
  }
  private addCheck(t: Table, name: string | undefined, e: Expr) {
    const c: Check = { name: name ?? `${t.name}_chk_${t.checks.length + 1}`, e }
    const f = compile(e, this.rowScope(t), this.ctx())
    for (const r of t.scan()) if (truth(f({ r: [r.v[0]!.data!] })) === false) throw new SqlError(3819, 'HY000', `Check constraint '${c.name}' is violated.`)
    t.checks.push(c)
  }
  private addDefs(t: Table, defs: Def[]) {
    for (const d of defs) if (d.k === 'col') { if (d.col.pk) this.addKey(t, 'PRIMARY', undefined, [d.col.name]) } else if (d.k === 'key' && d.type === 'PRIMARY') this.addKey(t, 'PRIMARY', undefined, d.cols)
    for (const d of defs) if (d.k === 'col' && d.col.unique) this.addKey(t, 'UNIQUE', undefined, [d.col.name]); else if (d.k === 'key' && d.type !== 'PRIMARY') this.addKey(t, d.type, d.name, d.cols)
    for (const d of defs) if (d.k === 'fk') this.addFk(t, d.name, d.cols, d.ref)
    for (const d of defs) if (d.k === 'check') this.addCheck(t, d.name, d.e); else if (d.k === 'col' && d.col.check) this.addCheck(t, d.col.check.name, d.col.check.e)
  }
  private sourceOf(n: string) { return makeSource({ k: 'table', name: n, as: n }, undefined, this.ctx()) }
  private ddl(s: Stmt) {
    const { db } = this
    switch (s.k) {
      case 'createTable': {
        if (db.tables.has(lc(s.name)) || db.views.has(lc(s.name))) { if (s.ifNot) { this.warnings.push({ level: 'Note', code: 1050, msg: `Table '${s.name}' already exists` }); return this.ok(s.raw, 0, { warnings: [`Table '${s.name}' already exists`] }) } throw new SqlError(1050, '42S01', `Table '${s.name}' already exists`) }
        if (s.like) { const o = this.table(s.like), t = new Table(s.name, o.cols.map((c) => ({ ...c }))); for (const i of o.indexes) t.addIndex(new Index(i.name, i.cols, i.at, i.unique, i.primary)); t.checks = o.checks.slice(); db.tables.set(lc(s.name), t); return this.ok(s.raw) }
        const cols = s.defs.flatMap((d) => (d.k === 'col' ? [this.toCol(d.col)] : []))
        let rows: Val[][] | undefined
        if (s.q) { const c = compileQuery(s.q, undefined, this.ctx()); rows = c.run(EMPTY); if (!cols.length) c.cols.forEach((x, i) => cols.push({ name: x.name, notNull: false, type: x.type ?? guess(rows!.map((r) => r[i]!)) })) }
        const seen = new Set<string>()
        for (const c of cols) { if (seen.has(lc(c.name))) throw new SqlError(1060, '42S21', `Duplicate column name '${c.name}'`); seen.add(lc(c.name)) }
        const autos = cols.filter((c) => c.auto)
        const t = new Table(s.name, cols)
        db.tables.set(lc(s.name), t)
        try {
          this.addDefs(t, s.defs)
          if (autos.length > 1 || autos.some((c) => !t.indexes.some((i) => i.cols[0] === c.name))) throw new SqlError(1075, '42000', 'Incorrect table definition; there can be only one auto column and it must be defined as a key')
          for (const c of cols) if (c.def?.k === 'lit' && c.def.v !== null) try { coerce(c.def.dec && c.def.dec !== 'e' ? Dec.of(c.def.dec) : c.def.v, c, 1) } catch { throw new SqlError(1067, '42000', `Invalid default value for '${c.name}'`) }
          for (const c of cols) if (c.notNull && c.def?.k === 'lit' && c.def.v === null) throw new SqlError(1067, '42000', `Invalid default value for '${c.name}'`)
        } catch (e) { db.tables.delete(lc(s.name)); throw e }
        if (rows) { this.atomic(() => rows.forEach((r) => this.write(t, undefined, r.map((v, i) => coerce(v, cols[i]!, 1))))); return this.ok(s.raw, rows.length, { info: `Records: ${rows.length}  Duplicates: 0  Warnings: 0` }) }
        return this.ok(s.raw)
      }
      case 'drop': {
        for (const n of s.names) {
          const k = lc(n)
          if (s.what === 'TABLE') {
            const t = db.tables.get(k)
            if (!t) { if (s.ifExists) continue; throw new SqlError(1051, '42S02', `Unknown table '${db.name}.${n}'`) }
            const kid = this.fkChecks && this.children(t).find((c) => c.child !== t && !s.names.some((x) => lc(x) === lc(c.child.name)))
            if (kid) throw new SqlError(3730, 'HY000', `Cannot drop table '${t.name}' referenced by a foreign key constraint '${kid.f.name}' on table '${kid.child.name}'.`)
            db.tables.delete(k)
          } else if (s.what === 'VIEW') { if (!db.views.delete(k) && !s.ifExists) throw new SqlError(1051, '42S02', `Unknown table '${db.name}.${n}'`) }
          else if (s.what === 'TRIGGER') { let hit = false; for (const t of db.tables.values()) { const i = t.triggers.findIndex((g) => lc(g.name) === k); if (i >= 0) { t.triggers.splice(i, 1); hit = true } } if (!hit && !s.ifExists) throw new SqlError(1360, 'HY000', 'Trigger does not exist') }
          else if (s.what === 'PROCEDURE' || s.what === 'FUNCTION') { if (!db.routines.delete((s.what === 'FUNCTION' ? 'f:' : 'p:') + k) && !s.ifExists) throw new SqlError(1305, '42000', `${s.what} ${db.name}.${n} does not exist`) }
        }
        return this.ok(s.raw)
      }
      case 'truncate': { const t = this.table(s.table); const kid = this.fkChecks && this.children(t).find((c) => c.child !== t); if (kid) throw new SqlError(1701, '42000', `Cannot truncate a table referenced in a foreign key constraint (\`${db.name}\`.\`${kid.child.name}\`, CONSTRAINT \`${kid.f.name}\`)`); t.rows.clear(); t.multi.clear(); t.auto = 1; for (const i of t.indexes) { i.map.clear(); i.sorted = null } return this.ok(s.raw) }
      case 'createIndex': { const t = this.table(s.table); this.addKey(t, s.unique ? 'UNIQUE' : 'INDEX', s.name, s.cols); return this.ok(s.raw, 0, { info: 'Records: 0  Duplicates: 0  Warnings: 0' }) }
      case 'dropIndex': this.dropKey(this.table(s.table), s.name); return this.ok(s.raw, 0, { info: 'Records: 0  Duplicates: 0  Warnings: 0' })
      case 'createView': {
        if (db.tables.has(lc(s.name)) || (db.views.has(lc(s.name)) && !s.replace)) throw new SqlError(1050, '42S01', `Table '${s.name}' already exists`)
        const c = compileQuery(s.q, undefined, this.ctx())
        if (s.cols && s.cols.length !== c.cols.length) throw new SqlError(1353, 'HY000', "In definition of view, derived table or common table expression, SELECT list and column names list have different column counts")
        const seen = new Set<string>()
        for (const x of s.cols ?? c.cols.map((y) => y.name)) { if (seen.has(lc(x))) throw new SqlError(1060, '42S21', `Duplicate column name '${x}'`); seen.add(lc(x)) }
        db.views.set(lc(s.name), { view: s.q, cols: s.cols, name: s.name, text: s.text })
        return this.ok(s.raw)
      }
      case 'createProc': { const k = (s.fn ? 'f:' : 'p:') + lc(s.name); if (db.routines.has(k)) throw new SqlError(1304, '42000', `${s.fn ? 'FUNCTION' : 'PROCEDURE'} ${s.name} already exists`); db.routines.set(k, { name: s.name, fn: s.fn, stmt: s }); return this.ok(s.raw) }
      case 'createTrigger': { const t = this.table(s.table); if ([...db.tables.values()].some((x) => x.triggers.some((g) => lc(g.name) === lc(s.name)))) throw new SqlError(1359, 'HY000', 'Trigger already exists'); if (s.event === 'DELETE' && /\bnew\./i.test(s.raw)) throw new SqlError(1363, 'HY000', 'There is no NEW row in on DELETE trigger'); if (s.event === 'INSERT' && /\bold\./i.test(s.raw)) throw new SqlError(1363, 'HY000', 'There is no OLD row in on INSERT trigger'); t.triggers.push({ name: s.name, time: s.time, event: s.event, body: s.body, raw: s.raw }); return this.ok(s.raw) }
      case 'alter': return this.alter(s)
      default: throw new SqlError(1064, '42000', 'That statement is not supported here')
    }
  }
  private dropKey(t: Table, name: string) {
    const i = t.indexes.findIndex((x) => lc(x.name) === lc(name))
    if (i < 0) throw new SqlError(1091, '42000', `Can't DROP '${name}'; check that column/key exists`)
    const ix = t.indexes[i]!
    if (t.fks.some((f) => f.cols.every((c, k) => ix.at[k] === t.col(c)) && !t.indexes.some((o) => o !== ix && f.cols.every((c, k) => o.at[k] === t.col(c))))) throw new SqlError(1553, 'HY000', `Cannot drop index '${ix.name}': needed in a foreign key constraint`)
    t.indexes.splice(i, 1)
  }
  private reindex(t: Table) { for (const ix of t.indexes) { ix.at = ix.cols.map((c) => t.col(c)); ix.map.clear(); ix.sorted = null } for (const r of t.rows.values()) { const d = r.v[0]!.data; if (d) for (const ix of t.indexes) ix.add(r, d) } }
  private rewrite(t: Table, f: (d: Val[], n: number) => Val[]) { let n = 0; const next = new Map<Row, Val[]>(); for (const r of t.scan()) next.set(r, f(r.v[0]!.data!, ++n)); for (const [r, d] of next) { rowOf.set(d, r); r.v = [{ trx: 0, data: d }] } }
  private alter(s: Stmt & { k: 'alter' }) {
    const t = this.table(s.table), cx = this.ctx()
    const find = (n: string) => { const i = t.col(n); if (i < 0) throw new SqlError(1054, '42S22', `Unknown column '${n}' in '${t.name}'`); return i }
    const place = (o: { after?: string; first?: boolean }) => (o.first ? 0 : o.after ? find(o.after) + 1 : t.cols.length)
    let touched = 0
    for (const o of s.ops) {
      if (o.k === 'addCol') {
        if (t.col(o.col.name) >= 0) throw new SqlError(1060, '42S21', `Duplicate column name '${o.col.name}'`)
        const c = this.toCol(o.col), at = place(o)
        t.cols.splice(at, 0, c)
        const zero: Val = c.notNull && !c.def ? (INTS[c.type.name] || ['DECIMAL', 'DOUBLE', 'FLOAT'].includes(c.type.name) ? 0 : c.type.vals ? c.type.vals[0]! : ['DATE', 'DATETIME', 'TIMESTAMP'].includes(c.type.name) ? null : '') : null
        this.rewrite(t, (d, n) => { const x = [...d]; x.splice(at, 0, c.auto ? n : c.def ? coerce(compile(c.def, undefined, cx)(EMPTY), c, n) : zero === null ? null : coerce(zero, c, n)); if (c.gen) x[at] = coerce(compile(c.gen, this.rowScope(t), cx)({ r: [x] }), c, n); return x })
        if (c.auto) t.auto = t.rows.size + 1
        if (c.gen) touched = t.rows.size
        this.reindex(t)
        this.addDefs(t, [{ k: 'col', col: o.col }])
      } else if (o.k === 'dropCol') {
        const i = t.col(o.name)
        if (i < 0) throw new SqlError(1091, '42000', `Can't DROP '${o.name}'; check that column/key exists`)
        const f = t.fks.find((x) => x.cols.some((c) => lc(c) === lc(o.name)))
        if (f) throw new SqlError(1828, 'HY000', `Cannot drop column '${o.name}': needed in a foreign key constraint '${f.name}'`)
        t.cols.splice(i, 1)
        this.rewrite(t, (d) => d.filter((_, k) => k !== i))
        for (const ix of t.indexes) ix.cols = ix.cols.filter((c) => lc(c) !== lc(o.name))
        t.indexes = t.indexes.filter((ix) => ix.cols.length)
        this.reindex(t)
      } else if (o.k === 'modify') {
        const i = find(o.old), was = t.cols[i]!, c = this.toCol(o.col)
        this.rewrite(t, (d, n) => { if (c.notNull && d[i] === null) throw new SqlError(1138, '22004', 'Invalid use of NULL value'); const x = [...d]; x[i] = coerce(d[i]!, c, n); return x })
        t.cols[i] = c
        if (t.primary?.at.includes(i)) c.notNull = true
        this.renameCol(t, was.name, c.name)
        this.reindex(t)
        if (o.col.unique || o.col.pk) this.addDefs(t, [{ k: 'col', col: o.col }])
        if (typeText(was.type) !== typeText(c.type) && !(was.type.name === 'VARCHAR' && c.type.name === 'VARCHAR' && c.type.a! >= was.type.a! && c.type.a! > 63 === was.type.a! > 63)) touched = t.rows.size
      } else if (o.k === 'renameCol') { const i = find(o.old), old = t.cols[i]!.name; if (t.col(o.name) >= 0) throw new SqlError(1060, '42S21', `Duplicate column name '${o.name}'`); t.cols[i] = { ...t.cols[i]!, name: o.name }; this.renameCol(t, old, o.name); this.reindex(t) }
      else if (o.k === 'add') this.addDefs(t, [o.def])
      else if (o.k === 'dropKey') {
        if (o.what === 'PRIMARY') { if (!t.primary) throw new SqlError(1091, '42000', "Can't DROP 'PRIMARY'; check that column/key exists"); if (t.primary.at.some((c) => t.cols[c]!.auto)) throw new SqlError(1075, '42000', 'Incorrect table definition; there can be only one auto column and it must be defined as a key'); t.indexes = t.indexes.filter((x) => !x.primary) }
        else if (o.what === 'FOREIGN' || (o.what === 'CHECK' && t.fks.some((f) => lc(f.name) === lc(o.name)))) { const n = t.fks.length; t.fks = t.fks.filter((f) => lc(f.name) !== lc(o.name)); if (t.fks.length === n) throw new SqlError(1091, '42000', `Can't DROP '${o.name}'; check that column/key exists`) }
        else if (o.what === 'CHECK') { const n = t.checks.length; t.checks = t.checks.filter((f) => lc(f.name) !== lc(o.name)); if (t.checks.length === n) throw new SqlError(3940, 'HY000', `Constraint '${o.name}' does not exist.`) }
        else this.dropKey(t, o.name)
      } else if (o.k === 'rename') { if (this.db.tables.has(lc(o.name))) throw new SqlError(1050, '42S01', `Table '${o.name}' already exists`); for (const x of this.db.tables.values()) for (const f of x.fks) if (lc(f.table) === lc(t.name)) f.table = o.name; this.db.tables.delete(lc(t.name)); t.name = o.name; this.db.tables.set(lc(o.name), t) }
      else if (o.k === 'default') t.cols[find(o.name)]!.def = o.def
      else if (o.k === 'renameKey') { const ix = t.indexes.find((x) => lc(x.name) === lc(o.old)); if (!ix) throw new SqlError(1176, '42000', `Key '${o.old}' doesn't exist in table '${t.name}'`); ix.name = o.name }
    }
    this.ok(s.raw, touched, { info: `Records: ${touched}  Duplicates: 0  Warnings: 0` })
  }
  private renameCol(t: Table, old: string, name: string) { if (old === name) return; const swap = (c: string) => (lc(c) === lc(old) ? name : c); for (const ix of t.indexes) ix.cols = ix.cols.map(swap); for (const f of t.fks) f.cols = f.cols.map(swap); for (const x of this.db.tables.values()) for (const f of x.fks) if (lc(f.table) === lc(t.name)) f.refCols = f.refCols.map(swap) }

  // ---- looking around ----
  private describe(t: Table, raw: string) {
    this.rows(['Field', 'Type', 'Null', 'Key', 'Default', 'Extra'], t.cols.map((c, i) => {
      const key = t.primary?.at.includes(i) ? 'PRI' : t.indexes.some((x) => x.unique && x.at.length === 1 && x.at[0] === i) ? 'UNI' : t.indexes.some((x) => x.at[0] === i) ? 'MUL' : ''
      return [c.name, typeText(c.type), c.notNull ? 'NO' : 'YES', key, defText(c), c.auto ? 'auto_increment' : c.gen ? 'STORED GENERATED' : c.def?.k === 'fn' ? 'DEFAULT_GENERATED' + (c.onUpdate ? ' on update CURRENT_TIMESTAMP' : '') : '']
    }), raw)
  }
  private show(s: Stmt & { k: 'show' }) {
    const { db } = this
    switch (s.what) {
      case 'TABLES': return this.rows([`Tables_in_${db.name}`], [...db.tables.values(), ...db.views.values()].map((t) => t.name).sort().map((n) => [n]), s.raw)
      case 'DATABASES': case 'SCHEMAS': return this.rows(['Database'], [db.name, 'information_schema', 'mysql', 'performance_schema', 'sys'].sort().map((n) => [n]), s.raw)
      case 'COLUMNS': case 'FIELDS': return this.describe(this.table(s.name!), s.raw)
      case 'WARNINGS': case 'ERRORS': return this.rows(['Level', 'Code', 'Message'], this.warnings.map((w) => [w.level, w.code, w.msg]), s.raw)
      case 'INDEX': case 'INDEXES': case 'KEYS': { const t = this.table(s.name!); return this.rows(['Table', 'Non_unique', 'Key_name', 'Seq_in_index', 'Column_name', 'Cardinality', 'Null', 'Index_type'], t.indexes.flatMap((i) => i.cols.map((c, n) => [t.name, i.unique ? 0 : 1, i.name, n + 1, c, new Set([...t.rows.values()].filter((r) => r.v[0]!.data).map((r) => i.at.slice(0, n + 1).map((k) => keyOf(r.v[0]!.data![k]!)).join('|'))).size, t.cols[i.at[n]!]!.notNull ? '' : 'YES', 'BTREE'] as Val[])), s.raw) }
      case 'CREATE TABLE': { const v = db.views.get(lc(s.name!)); if (v) return this.rows(['View', 'Create View'], [[v.name, `CREATE VIEW \`${v.name}\` AS ${v.text}`]], s.raw); const t = this.table(s.name!); return this.rows(['Table', 'Create Table'], [[t.name, createSql(t)]], s.raw) }
      case 'CREATE VIEW': { const v = db.views.get(lc(s.name!)); if (!v) throw new SqlError(1146, '42S02', `Table '${db.name}.${s.name}' doesn't exist`); return this.rows(['View', 'Create View'], [[v.name, `CREATE VIEW \`${v.name}\` AS ${v.text}`]], s.raw) }
      case 'CREATE PROCEDURE': case 'CREATE FUNCTION': { const r = db.routines.get((s.what.endsWith('FUNCTION') ? 'f:' : 'p:') + lc(s.name!)); if (!r) throw new SqlError(1305, '42000', `${s.what.slice(7)} ${s.name} does not exist`); return this.rows([r.fn ? 'Function' : 'Procedure', 'Create'], [[r.name, r.stmt.raw]], s.raw) }
      case 'TRIGGERS': return this.rows(['Trigger', 'Event', 'Table', 'Timing', 'Statement'], [...db.tables.values()].flatMap((t) => t.triggers.map((g) => [g.name, g.event, t.name, g.time, g.raw.replace(/^[\s\S]*?for\s+each\s+row\s+/i, '')])), s.raw)
      case 'PROCEDURE STATUS': case 'FUNCTION STATUS': return this.rows(['Db', 'Name', 'Type'], [...db.routines.values()].filter((r) => r.fn === s.what.startsWith('F')).map((r) => [db.name, r.name, r.fn ? 'FUNCTION' : 'PROCEDURE']), s.raw)
      case 'PROCESSLIST': return this.rows(['Id', 'User', 'db', 'Command', 'State'], db.sessions.map((x) => [x.id, 'learner', db.name, x.pending ? 'Query' : 'Sleep', x.pending ? 'updating' : '']), s.raw)
      case 'ENGINES': return this.rows(['Engine', 'Support', 'Comment'], [['InnoDB', 'DEFAULT', 'Supports transactions, row-level locking, and foreign keys'], ['MyISAM', 'YES', 'MyISAM storage engine'], ['MEMORY', 'YES', 'Hash based, stored in memory, useful for temporary tables']], s.raw)
      case 'GRANTS': return this.rows(['Grants for learner@localhost'], [['GRANT ALL PRIVILEGES ON `' + db.name + '`.* TO `learner`@`localhost`']], s.raw)
      case 'VARIABLES': return this.rows(['Variable_name', 'Value'], ['autocommit', 'transaction_isolation', 'innodb_lock_wait_timeout', 'innodb_buffer_pool_size', 'max_connections'].filter((v) => !s.like || v.includes(s.like.replace(/%/g, ''))).map((v) => [v, show(this.sysVar(v))]), s.raw)
    }
  }

  // ---- stored programs ----
  private assign(n: string, v: Val, frame?: Frame) {
    const k = lc(n)
    if (k.startsWith('@')) { this.vars.set(k, v); return }
    for (let f = frame; f; f = f.parent) {
      const x = f.vars.get(k)
      if (x) { x.v = x.type ? coerce(v, { name: n, type: x.type, notNull: false }, 1) : v; return }
      const m = /^(new|old)\.(.+)$/.exec(k)
      if (m && f.table) { const i = f.table.col(m[2]!); if (i < 0) throw new SqlError(1054, '42S22', `Unknown column '${m[2]}' in 'NEW'`); if (m[1] === 'old') throw new SqlError(1362, 'HY000', 'Updating of OLD row is not allowed in trigger'); f.now![i] = coerce(v, f.table.cols[i]!, 1); return }
    }
    throw new SqlError(1193, 'HY000', `Unknown system variable '${n}'`)
  }
  private set(s: Stmt & { k: 'set' }, frame?: Frame) {
    for (const [n, e] of s.sets) {
      const v = compile(e, undefined, this.ctx(frame))(EMPTY), k = lc(n).replace(/^@@(session\.|global\.)?/, '')
      if (n.startsWith('@') && !n.startsWith('@@')) { this.vars.set(lc(n), v); continue }
      if (frame) { try { this.assign(n, v, frame); continue } catch (e2) { if (!(e2 instanceof SqlError && e2.code === 1193)) throw e2 } }
      if (k === 'autocommit') { this.autocommit = truth(v) === true; if (this.autocommit) this.end(true) }
      else if (k === 'foreign_key_checks') this.fkChecks = truth(v) === true
      else if (k === 'transaction_isolation') this.level = String(v).toUpperCase().replace('-', ' ') as Level
      else this.sysVar(k)
    }
    if (!frame) this.ok(s.raw)
  }
  private call(s: Stmt & { k: 'call' }, frame?: Frame) {
    const r = this.db.routines.get('p:' + lc(s.name))
    if (!r) throw new SqlError(1305, '42000', `PROCEDURE ${this.db.name}.${s.name} does not exist`)
    const { params } = r.stmt
    if (params.length !== s.args.length) throw new SqlError(1318, '42000', `Incorrect number of arguments for PROCEDURE ${this.db.name}.${r.name}; expected ${params.length}, got ${s.args.length}`)
    const f: Frame = { vars: new Map() }
    params.forEach((p, i) => { const a = s.args[i]!; if (p.mode !== 'IN' && a.k !== 'var' && a.k !== 'col') throw new SqlError(1414, '42000', `OUT or INOUT argument ${i + 1} for routine ${this.db.name}.${r.name} is not a variable or NEW pseudo-variable in BEFORE trigger`); f.vars.set(lc(p.name), { type: p.type, v: p.mode === 'OUT' ? null : coerce(compile(a, undefined, this.ctx(frame))(EMPTY), { name: p.name, type: p.type, notNull: false }, 1) }) })
    const before = this.out.length
    this.program(r.stmt.body, f)
    this.out = [...this.out.slice(0, before), ...this.out.slice(before).filter((x) => x.k === 'rows')]
    params.forEach((p, i) => { if (p.mode !== 'IN') { const a = s.args[i]!; this.assign(a.k === 'var' ? a.v : (a as { c: string }).c, f.vars.get(lc(p.name))!.v, frame) } })
    this.ok(s.raw, Math.max(0, this.rowCount))
  }
  private callFunction(r: Routine, args: Val[]): Val {
    const f: Frame = { vars: new Map(r.stmt.params.map((p, i) => [lc(p.name), { type: p.type, v: coerce(args[i] ?? null, { name: p.name, type: p.type, notNull: false }, 1) }])) }
    const hold = this.out
    this.depth += 2
    try { this.program(r.stmt.body, f) } catch (e) { if (e instanceof Return) return coerce(e.v, { name: r.name, type: r.stmt.returns!, notNull: false }, 1); throw e } finally { this.depth -= 2; this.out = hold }
    throw new SqlError(1321, '2F005', `FUNCTION ${r.name} ended without RETURN`)
  }
  private notFound(frame: Frame) { this.handle(new SqlError(1329, '02000', 'No data - zero rows fetched, selected, or processed'), frame, true) }
  private handle(e: SqlError, frame: Frame, soft = false): void {
    for (let f: ProgFrame | undefined = frame as ProgFrame; f; f = f.parent as ProgFrame | undefined) {
      const h = f.handlers?.find((x) => x.on.some((o) => o === String(e.code) || o === e.state || (o === 'NOT FOUND' && e.state.startsWith('02')) || (o === 'SQLEXCEPTION' && !/^0[012]/.test(e.state))))
      if (!h) continue
      this.program(h.body, f)
      if (h.action === 'EXIT') throw new Leave('%' + f.serial)
      return
    }
    if (!soft) throw e
  }
  private program(s: Stmt, frame: Frame): void {
    const val = (e: Expr) => compile(e, undefined, this.ctx(frame))(EMPTY)
    const body = (list: Stmt[], f = frame) => { for (const x of list) { if (++steps > 200000) { steps = 0; throw new SqlError(3024, 'HY000', 'Query execution was interrupted, maximum statement execution time exceeded') } this.program(x, f) } }
    const loop = (label: string | undefined, once: () => boolean) => { for (;;) { try { if (!once()) return } catch (e) { if (e instanceof Leave && label && lc(e.label) === lc(label)) { if (e.again) continue; return } throw e } } }
    switch (s.k) {
      case 'block': {
        const f: ProgFrame = { vars: new Map(), parent: frame, handlers: [], cursors: new Map(), serial: ++serial }
        try { body(s.body, f) } catch (e) { if (e instanceof Leave && (e.label === '%' + f.serial || (s.label && lc(e.label) === lc(s.label)))) return; throw e }
        return
      }
      case 'declare': for (const n of s.names) frame.vars.set(lc(n), { type: s.type, v: s.def ? coerce(val(s.def), { name: n, type: s.type, notNull: false }, 1) : null }); return
      case 'cursor': (frame as ProgFrame).cursors.set(lc(s.name), { q: s.q }); return
      case 'handler': (frame as ProgFrame).handlers.unshift({ action: s.action, on: s.on, body: s.body }); return
      case 'if': for (const [c, b] of s.arms) if (truth(val(c))) return body(b); return body(s.else ?? [])
      case 'caseStmt': { const on = s.on && val(s.on); for (const [c, b] of s.arms) { const v = val(c); if (s.on ? on != null && v !== null && cmp(on, v) === 0 : truth(v)) return body(b) } if (s.else) return body(s.else); throw new SqlError(1339, '20000', 'Case not found for CASE statement') }
      case 'while': return loop(s.label, () => { if (!truth(val(s.cond))) return false; body(s.body); return true })
      case 'repeat': return loop(s.label, () => { body(s.body); return !truth(val(s.cond)) })
      case 'loop': return loop(s.label, () => { body(s.body); if (++steps > 200000) { steps = 0; throw new SqlError(3024, 'HY000', 'Query execution was interrupted, maximum statement execution time exceeded') } return true })
      case 'leave': throw new Leave(s.label)
      case 'iterate': throw new Leave(s.label, true)
      case 'return': throw new Return(val(s.e))
      case 'open': case 'close': case 'fetch': {
        let c: Cursor | undefined
        for (let f: ProgFrame | undefined = frame as ProgFrame; f && !c; f = f.parent as ProgFrame | undefined) c = f.cursors?.get(lc(s.name))
        if (!c) throw new SqlError(1324, '42000', `Undefined CURSOR: ${s.name}`)
        if (s.k === 'open') { c.rows = this.atomic(() => compileQuery(c!.q, undefined, this.ctx(frame)).run(EMPTY)); c.at = 0 }
        else if (!c.rows) return this.handle(new SqlError(1326, '24000', 'Cursor is not open'), frame)
        else if (s.k === 'close') c.rows = undefined
        else { const row = c.rows[c.at!++]; if (row) s.into.forEach((n, i) => this.assign(n, row[i]!, frame)); else this.handle(new SqlError(1329, '02000', 'No data - zero rows fetched, selected, or processed'), frame) }
        return
      }
      case 'signal': return this.handle(new SqlError(1644, s.state, s.msg ? String(show(val(s.msg))) : 'Unhandled user-defined exception condition'), frame)
      default:
        try { this.exec(s, frame) } catch (e) { if (e instanceof SqlError) this.handle(e, frame); else throw e }
    }
  }
}
interface Cursor { q: Query; rows?: Val[][]; at?: number }
interface ProgFrame extends Frame { handlers: { action: string; on: string[]; body: Stmt }[]; cursors: Map<string, Cursor>; serial: number }
let serial = 0, steps = 0
function guess(vals: Val[]): Type {
  const v = vals.find((x) => x !== null)
  if (typeof v === 'number') return { name: 'BIGINT' }
  if (v instanceof Dec) return { name: 'DECIMAL', a: 30, b: Math.max(...vals.map((x) => (x instanceof Dec ? x.s : 0))) }
  if (v instanceof Flt) return { name: 'DOUBLE' }
  if (v instanceof Tm) return { name: v.k.toUpperCase() }
  if (v instanceof Js) return { name: 'JSON' }
  return { name: 'VARCHAR', a: Math.max(1, ...vals.map((x) => (x === null ? 0 : String(x).length))) }
}
export type { PlanRow, TraceStep }
