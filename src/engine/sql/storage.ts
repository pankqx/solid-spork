// Tables, rows and indexes. Every row keeps its older versions until no transaction can still need them (MVCC).
import type { Expr, Stmt, Type } from './parser'
import { keyOf, order, type Val } from './values'

export interface Col { name: string; type: Type; notNull: boolean; def?: Expr; auto?: boolean; gen?: Expr; onUpdate?: boolean; comment?: string }
export interface Version { trx: number; data: Val[] | null }
export interface Row { id: number; v: Version[]; t: Table }
export interface Fk { name: string; cols: string[]; table: string; refCols: string[]; onDelete: string; onUpdate: string }
export interface Check { name: string; e: Expr }
export interface Trigger { name: string; time: string; event: string; body: Stmt; raw: string }

/** Which row a data array belongs to. */
export const rowOf = new WeakMap<Val[], Row>()

export class Index {
  map = new Map<string, Row | Set<Row>>()
  sorted: Row[] | null = null
  constructor(public name: string, public cols: string[], public at: number[], public unique: boolean, public primary = false) {}
  key(d: Val[]) { return this.at.map((i) => keyOf(d[i]!)).join('\u0001') }
  add(r: Row, d: Val[]) {
    const k = this.key(d), cur = this.map.get(k)
    if (!cur) this.map.set(k, r); else if (cur instanceof Set) cur.add(r); else this.map.set(k, new Set([cur, r]))
    if (this.sorted) { const last = this.sorted.at(-1); if (!last || this.compare(last.v[0]!.data!, d, last.id, r.id) < 0) this.sorted.push(r); else this.sorted = null }
  }
  remove(r: Row, d: Val[]) {
    const k = this.key(d), cur = this.map.get(k)
    if (cur instanceof Set) { cur.delete(r); if (!cur.size) this.map.delete(k) } else this.map.delete(k)
    this.sorted = null
  }
  find(vals: Val[]): Row[] { const c = this.map.get(vals.map(keyOf).join('\u0001')); return !c ? [] : c instanceof Set ? [...c] : [c] }
  compare(a: Val[], b: Val[], ia = 0, ib = 0) { for (const i of this.at) { const c = order(a[i]!, b[i]!); if (c) return c } return ia - ib }
  all(t: Table): Row[] {
    if (!this.sorted) { this.sorted = []; for (const r of t.rows.values()) if (r.v[0]!.data) this.sorted.push(r); this.sorted.sort((a, b) => this.compare(a.v[0]!.data!, b.v[0]!.data!, a.id, b.id)) }
    return this.sorted
  }
  /** Rows whose first columns equal `eq` and whose next column lies between lo and hi. This is the walk down the B+tree. */
  range(t: Table, eq: Val[], lo?: { v: Val; inc: boolean }, hi?: { v: Val; inc: boolean }): Row[] {
    const s = this.all(t)
    const side = (r: Row): number => {
      const d = r.v[0]!.data!
      for (let i = 0; i < eq.length; i++) { const c = order(d[this.at[i]!]!, eq[i]!); if (c) return c }
      const x = d[this.at[eq.length]!]
      if (x === undefined) return 0
      if (lo) { if (x === null) return -1; const c = order(x, lo.v); if (c < 0 || (c === 0 && !lo.inc)) return -1 }
      if (hi) { if (x === null) return -1; const c = order(x, hi.v); if (c > 0 || (c === 0 && !hi.inc)) return 1 }
      return 0
    }
    let a = 0, b = s.length
    while (a < b) { const m = (a + b) >> 1; if (side(s[m]!) < 0) a = m + 1; else b = m }
    const from = a
    b = s.length
    while (a < b) { const m = (a + b) >> 1; if (side(s[m]!) <= 0) a = m + 1; else b = m }
    return s.slice(from, a)
  }
}

export class Table {
  rows = new Map<number, Row>()
  /** Rows that currently have more than one version. */
  multi = new Set<Row>()
  indexes: Index[] = []
  fks: Fk[] = []
  checks: Check[] = []
  triggers: Trigger[] = []
  auto = 1
  nextId = 1
  constructor(public name: string, public cols: Col[]) {}
  col(name: string) { const n = name.toLowerCase(); return this.cols.findIndex((c) => c.name.toLowerCase() === n) }
  get primary() { return this.indexes.find((i) => i.primary) }
  /** The index that decides the order rows are stored in. */
  get clustered() { return this.primary ?? this.indexes.find((i) => i.unique && i.at.every((c) => this.cols[c]!.notNull)) }
  put(r: Row, trx: number, data: Val[] | null) {
    const old = r.v[0]?.data
    if (old) for (const i of this.indexes) i.remove(r, old)
    r.v.unshift({ trx, data })
    if (data) { rowOf.set(data, r); for (const i of this.indexes) i.add(r, data) }
    if (r.v.length > 1) this.multi.add(r)
  }
  insert(trx: number, data: Val[]): Row { const r: Row = { id: this.nextId++, v: [], t: this }; this.rows.set(r.id, r); this.put(r, trx, data); return r }
  /** Undo the newest version. */
  pop(r: Row) {
    const old = r.v.shift()!
    if (old.data) for (const i of this.indexes) i.remove(r, old.data)
    const d = r.v[0]?.data
    if (d) for (const i of this.indexes) i.add(r, d)
    if (!r.v.length) this.rows.delete(r.id)
    if (r.v.length < 2) this.multi.delete(r)
  }
  /** Forget versions nobody can see any more. */
  purge() { for (const r of this.multi) { r.v.length = 1; if (!r.v[0]!.data) this.rows.delete(r.id) } this.multi.clear() }
  addIndex(i: Index) { this.indexes.push(i); for (const r of this.rows.values()) { const d = r.v[0]!.data; if (d) i.add(r, d) } }
  scan(): Row[] { const c = this.clustered; return c ? c.all(this) : [...this.rows.values()].filter((r) => r.v[0]!.data) }
  count() { let n = 0; for (const r of this.rows.values()) if (r.v[0]!.data) n++; return n }
}

export type Level = 'READ UNCOMMITTED' | 'READ COMMITTED' | 'REPEATABLE READ' | 'SERIALIZABLE'
export interface View { active: Set<number>; max: number }
export interface Trx { id: number; level: Level; explicit: boolean; view?: View; undo: (() => void)[]; saves: { name: string; at: number }[]; readOnly?: boolean }
/** Thrown when a statement needs a lock that another transaction holds. */
export class Wait extends Error { constructor(public on: number) { super('lock wait') } }
export interface RangeLock { trx: number; table: Table; hit: (d: Val[]) => boolean }
