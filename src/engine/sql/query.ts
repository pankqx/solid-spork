// Compiles a query tree into closures and runs it. The order of work is the order this course teaches:
// FROM and JOIN, WHERE, GROUP BY, HAVING, window functions, SELECT, DISTINCT, ORDER BY, LIMIT.
import { tooSlow } from '../regex'
import { addInterval, AGGS, aggregate, castTo, FUNCS, type FnCtx, toJson } from './funcs'
import type { Expr, From, Order, Query, Select, SetOp, Type, Win } from './parser'
import { type Index, rowOf, type Row, type Table } from './storage'
import { arith, bool, cmp, Dec, Flt, fold, isExact, Js, keyOf, order, scalarJson, show, SqlError, Tm, toNum, toTm, truth, type Json, type Val } from './values'

export interface Env { r: (Val[] | null)[]; p?: Env; agg?: Val[]; win?: Val[]; roll?: number; out?: Val[] }
export type Fn = (e: Env) => Val
export interface OutCol { name: string; type?: Type; from?: string }
export interface Src { as: string; cols: OutCol[]; table?: Table; load?: (e: Env) => Val[][]; hide?: Set<string>; label?: string }
interface RefUse { src: number; col: number; raw: string; item: number }
interface AggSpec { f: string; args: Fn[]; distinct: boolean; order: { f: Fn; desc: boolean }[]; sep: string; star: boolean }
interface WinSpec { f: string; args: Fn[]; part: Fn[]; order: { f: Fn; desc: boolean }[]; w: Win; distinct: boolean; star: boolean }
export interface Scope {
  srcs: Src[]; parent?: Scope; correlated?: boolean
  refs?: RefUse[]; item?: number; quiet?: number
  aggs?: AggSpec[]; wins?: WinSpec[]; inAgg?: boolean
  groupRaw?: Map<string, number>; alias?: Map<string, number>; aliasFirst?: boolean; aliasFns?: Fn[]
}
export interface PlanRow { id: number | null; select: string; table: string | null; type: string | null; possible: string | null; key: string | null; keyLen: string | null; ref: string | null; rows: number | null; filtered: number | null; extra: string }
export interface TraceStep { stage: string; title: string; cols: string[]; rows: (string | null)[][]; kept?: boolean[]; groups?: number[]; count: number; note?: string }
export interface Frame { vars: Map<string, { type?: Type; v: Val }>; parent?: Frame; now?: Val[] | null; old?: Val[] | null; table?: Table }
export interface Ctx {
  fn: FnCtx; db: string
  table(name: string): Table | { view: Query; cols?: string[]; name: string } | undefined
  read(r: Row): Val[] | null
  /** Called for each row a locking read touches. */
  touch?(r: Row): void
  span?(t: Table, hit: (d: Val[]) => boolean): void
  lockTables?: Set<string>
  ctes?: Map<string, { cols: OutCol[]; load: (e: Env) => Val[][] }>
  frame?: Frame
  userVar(n: string): Val; setUserVar(n: string, v: Val): void
  callFn(name: string, args: Val[]): Val | undefined
  plans?: PlanRow[]; planIds?: { n: number }; trace?: TraceStep[]; noIndex?: boolean
  stats: { examined: number; sort: boolean }
  noGroupCheck?: boolean
}
export interface Compiled { cols: OutCol[]; run(e: Env, limit?: number): Val[][]; correlated: boolean; envs?: { rows: Env[] } }

const norm = (s: string) => s.replace(/`/g, '').replace(/\s+/g, ' ').replace(/ ?([(),.*+/=<>-]) ?/g, '$1').trim().toLowerCase()
const isStr = (t?: Type) => !!t && ['CHAR', 'VARCHAR', 'TEXT', 'TINYTEXT', 'MEDIUMTEXT', 'LONGTEXT', 'ENUM', 'SET'].includes(t.name)
const isDate = (t?: Type) => !!t && ['DATE', 'DATETIME', 'TIMESTAMP', 'TIME'].includes(t.name)
const RANKING = new Set(['ROW_NUMBER', 'RANK', 'DENSE_RANK', 'NTILE', 'LAG', 'LEAD', 'FIRST_VALUE', 'LAST_VALUE', 'NTH_VALUE', 'PERCENT_RANK', 'CUME_DIST'])
export const EMPTY: Env = { r: [] }

// ---------------------------------------------------------------- expressions
function resolve(e: Expr & { k: 'col' }, sc: Scope | undefined, cx: Ctx, clause: string): Fn {
  const c = e.c.toLowerCase(), t = e.t?.toLowerCase()
  // Inside stored programs a variable hides a column of the same name.
  for (let f = cx.frame; f && !t; f = f.parent) { const v = f.vars.get(c); if (v) return () => v.v }
  if (t === 'new' || t === 'old') for (let f = cx.frame; f; f = f.parent) if (f.table) { const i = f.table.col(c), row = f; if (i < 0) break; return () => (t === 'new' ? row.now : row.old)?.[i] ?? null }
  let up = 0
  for (let s = sc; s; s = s.parent, up++) {
    const inAlias = !t && s.alias?.has(c)
    if (inAlias && s.aliasFirst && !s.inAgg) return aliasFn(s, c, up)
    let hit = -1, col = -1
    for (let i = 0; i < s.srcs.length; i++) {
      const src = s.srcs[i]!
      if (t && src.as.toLowerCase() !== t) continue
      const j = src.cols.findIndex((x) => x.name.toLowerCase() === c)
      if (j < 0 || (!t && src.hide?.has(c))) continue
      if (hit >= 0) throw new SqlError(1052, '23000', `Column '${e.c}' in ${clause} is ambiguous`)
      hit = i; col = j
    }
    if (hit >= 0) {
      for (let x = sc; x && x !== s; x = x.parent) x.correlated = true
      if (s.refs && !s.inAgg && !(s.quiet && s === sc)) s.refs.push({ src: hit, col, raw: e.raw, item: s.item ?? 0 })
      if (s.groupRaw && s === sc && !s.inAgg) {
        // A rolled-up column is NULL in the subtotal rows.
        const g = s.groupRaw.get(norm(e.raw)) ?? s.groupRaw.get(c) ?? s.groupRaw.get(`${s.srcs[hit]!.as.toLowerCase()}.${c}`)
        if (g !== undefined) return (env) => (env.roll !== undefined && g >= env.roll ? null : env.r[hit]?.[col] ?? null)
      }
      if (up === 0) return (env) => env.r[hit]?.[col] ?? null
      return (env) => { let x = env; for (let k = 0; k < up; k++) x = x.p!; return x.r[hit]?.[col] ?? null }
    }
    if (inAlias && !s.inAgg) return aliasFn(s, c, up)
  }
  throw new SqlError(1054, '42S22', `Unknown column '${e.t ? e.t + '.' : ''}${e.c}' in '${clause}'`)
}
function aliasFn(s: Scope, c: string, up: number): Fn {
  const i = s.alias!.get(c)!
  return (env) => { let x = env; for (let k = 0; k < up; k++) x = x.p!; return x.out ? x.out[i]! : s.aliasFns?.[i]?.(x) ?? null }
}

export function compile(e: Expr, sc: Scope | undefined, cx: Ctx, clause = 'field list'): Fn {
  if (sc?.groupRaw && !sc.inAgg && e.k !== 'col' && e.k !== 'lit') {
    const g = sc.groupRaw.get(norm(e.raw))
    if (g !== undefined) { sc.quiet = (sc.quiet ?? 0) + 1; const f = inner(); sc.quiet--; return (env) => (env.roll !== undefined && g >= env.roll ? null : f(env)) }
  }
  return inner()
  function inner(): Fn {
    const c = (x: Expr) => compile(x, sc, cx, clause)
    switch (e.k) {
      case 'lit': { const v: Val = e.v === null || typeof e.v === 'string' ? e.v : e.dec === 'e' ? new Flt(e.v) : e.dec ? Dec.of(e.dec) : e.v; return () => v }
      case 'col': return resolve(e, sc, cx, clause)
      case 'star': throw new SqlError(1064, '42000', "You have an error in your SQL syntax near '*'")
      case 'var': { const n = e.v; if (n.startsWith('@@')) { const v = cx.userVar(n.toLowerCase()); return () => v } return () => cx.userVar(n.toLowerCase()) }
      case 'un': { const f = c(e.e); return e.op === 'NOT' ? (env) => { const t = truth(f(env)); return t === null ? null : t ? 0 : 1 } : (env) => { const v = f(env); return v === null ? null : arith('-', isExact(v) ? 0 : new Flt(0), v) } }
      case 'bin': return binary(e, sc, cx, clause)
      case 'is': { const f = c(e.e), { what, not } = e; return (env) => { const v = f(env); const r = what === 'NULL' || what === 'UNKNOWN' ? v === null : truth(v) === (what === 'TRUE'); return r !== not ? 1 : 0 } }
      case 'between': { const f = c(e.e), lo = c(e.lo), hi = c(e.hi); return (env) => { const v = f(env), l = lo(env), h = hi(env); const a = v === null || l === null ? null : cmp(v, l) >= 0, b = v === null || h === null ? null : cmp(v, h) <= 0; const r = a === false || b === false ? false : a === null || b === null ? null : true; return r === null ? null : bool(r !== e.not) } }
      case 'like': {
        const f = c(e.e), p = c(e.p)
        let last = '', re: { test: (s: string) => boolean } | undefined
        return (env) => {
          const v = f(env), q = p(env)
          if (v === null || q === null) return null
          const pat = show(q)!
          if (!re || pat !== last) { last = pat; re = e.re ? regex(pat) : likeRe(pat, e.esc) }
          return bool(re!.test(e.re ? show(v)! : fold(show(v)!)) !== e.not)
        }
      }
      case 'in': return inFn(e, sc, cx, clause)
      case 'case': {
        const on = e.on && c(e.on), arms = e.when.map(([a, b]) => [c(a), c(b)] as const), els = e.else && c(e.else)
        return scaled((env) => {
          const v = on ? on(env) : null
          for (const [a, b] of arms) { const x = a(env); if (on ? v !== null && x !== null && cmp(v, x) === 0 : truth(x)) return b(env) }
          return els ? els(env) : null
        }, scaleOf(e, sc))
      }
      case 'cast': { const f = c(e.e), { name, a, b } = e.ty; return (env) => castTo(f(env), name, a, b) }
      case 'interval': throw new SqlError(1064, '42000', 'You have an error in your SQL syntax; INTERVAL can only be used inside a date calculation')
      case 'row': throw new SqlError(1241, '21000', 'Operand should contain 1 column(s)')
      case 'exists': { const q = compileQuery(e.q, sc, cx, 'SUBQUERY'); let memo: Val | undefined; return (env) => { if (!q.correlated && memo !== undefined) return memo; return (memo = q.run({ r: [], p: env }, 1).length ? 1 : 0) } }
      case 'sub': {
        const q = compileQuery(e.q, sc, cx, 'SUBQUERY')
        if (q.cols.length !== 1) throw new SqlError(1241, '21000', 'Operand should contain 1 column(s)')
        let memo: Val | undefined
        return (env) => {
          if (!q.correlated && memo !== undefined) return memo
          const r = q.run({ r: [], p: env }, 2)
          if (r.length > 1) throw new SqlError(1242, '21000', 'Subquery returns more than 1 row')
          return (memo = r[0]?.[0] ?? null)
        }
      }
      case 'quant': {
        const f = c(e.e), q = compileQuery(e.q, sc, cx, 'SUBQUERY'), test = compareOp(e.op)
        let memo: Val[][] | undefined
        return (env) => {
          const rows = q.correlated ? q.run({ r: [], p: env }) : (memo ??= q.run({ r: [], p: env }))
          const v = f(env)
          let unknown = false
          for (const [x] of rows) { const r = v === null || x === null ? null : test(cmp(v, x!)); if (r === null) unknown = true; else if (r !== e.all) return e.all ? 0 : 1 }
          return unknown ? null : e.all ? 1 : 0
        }
      }
      case 'fn': return call(e, sc, cx, clause)
    }
  }
}
export const compareOp = (op: string) => ({ '=': (c: number) => c === 0, '<>': (c: number) => c !== 0, '<': (c: number) => c < 0, '>': (c: number) => c > 0, '<=': (c: number) => c <= 0, '>=': (c: number) => c >= 0 })[op]!
function regex(p: string) { if (tooSlow(p)) throw new SqlError(3699, 'HY000', 'Timeout exceeded in regular expression match.'); try { return new RegExp(p.replace(/\[\[:(\w+):\]\]/g, (_, k: string) => ({ digit: '\\d', alpha: '[a-zA-Z]', alnum: '[a-zA-Z0-9]', space: '\\s' })[k] ?? ''), 'iu') } catch { throw new SqlError(3692, 'HY000', 'The regular expression contains a syntax error.') } }
/** LIKE, matched from left to right in one pass: after a %, only the last one ever needs to be tried again. */
export function likeRe(p: string, esc = '\\'): { test: (s: string) => boolean } {
  const parts: (string | 0 | 1)[] = [] // a letter, 0 for %, 1 for _
  const chars = [...p]
  for (let i = 0; i < chars.length; i++) { const c = chars[i]!; if (c === esc && i + 1 < chars.length) parts.push(fold(chars[++i]!)); else parts.push(c === '%' ? 0 : c === '_' ? 1 : fold(c)) }
  return { test: (text) => {
    const s = [...text]
    let i = 0, k = 0, star = -1, from = 0
    while (i < s.length) {
      if (k < parts.length && (parts[k] === 1 || parts[k] === s[i])) { i++; k++ } else if (k < parts.length && parts[k] === 0) { star = k++; from = i } else if (star >= 0) { k = star + 1; i = ++from } else return false
    }
    while (parts[k] === 0) k++
    return k === parts.length
  } }
}
function binary(e: Expr & { k: 'bin' }, sc: Scope | undefined, cx: Ctx, clause: string): Fn {
  if (e.a.k === 'row' && e.b.k === 'row') {
    const a = e.a.items, b = e.b.items
    if (a.length !== b.length) throw new SqlError(1241, '21000', `Operand should contain ${a.length} column(s)`)
    if (e.op === '=') return compile(a.map((x, i): Expr => ({ k: 'bin', op: '=', a: x, b: b[i]!, raw: '' })).reduce((x, y): Expr => ({ k: 'bin', op: 'AND', a: x, b: y, raw: '' })), sc, cx, clause)
    const fa = a.map((x) => compile(x, sc, cx, clause)), fb = b.map((x) => compile(x, sc, cx, clause)), t = compareOp(e.op)
    return (env) => { for (let i = 0; i < fa.length; i++) { const x = fa[i]!(env), y = fb[i]!(env); if (x === null || y === null) return null; const c = cmp(x, y); if (c || i === fa.length - 1) return bool(t(c)) } return null }
  }
  const a = compile(e.a, sc, cx, clause), b = compile(e.b, sc, cx, clause), { op } = e
  if (op === 'AND') return (env) => { const x = truth(a(env)); if (x === false) return 0; const y = truth(b(env)); return y === false ? 0 : x === null || y === null ? null : 1 }
  if (op === 'OR') return (env) => { const x = truth(a(env)); if (x) return 1; const y = truth(b(env)); return y ? 1 : x === null || y === null ? null : 0 }
  if (op === 'XOR') return (env) => { const x = truth(a(env)), y = truth(b(env)); return x === null || y === null ? null : bool(x !== y) }
  if (op === '<=>') return (env) => { const x = a(env), y = b(env); return bool(x === null || y === null ? x === y : cmp(x, y) === 0) }
  const t = compareOp(op)
  if (t) return (env) => { const x = a(env), y = b(env); return x === null || y === null ? null : t(cmp(x, y)) ? 1 : 0 }
  return (env) => arith(op, a(env), b(env))
}
function inFn(e: Expr & { k: 'in' }, sc: Scope | undefined, cx: Ctx, clause: string): Fn {
  const lhs = e.e.k === 'row' ? e.e.items : [e.e]
  const f = lhs.map((x) => compile(x, sc, cx, clause))
  const decide = (v: Val[], rows: Iterable<Val[]>): Val => {
    let unknown = false
    for (const r of rows) {
      let res: boolean | null = true
      for (let i = 0; i < v.length; i++) { const x = v[i]!, y = r[i]!; if (x === null || y === null) { if (res) res = null } else if (cmp(x, y) !== 0) { res = false; break } }
      if (res) return e.not ? 0 : 1
      if (res === null) unknown = true
    }
    return unknown ? null : e.not ? 1 : 0
  }
  if (e.list) {
    const items = e.list.map((x) => (x.k === 'row' ? x.items : [x]).map((y) => compile(y, sc, cx, clause)))
    if (items.some((x) => x.length !== f.length)) throw new SqlError(1241, '21000', `Operand should contain ${f.length} column(s)`)
    return (env) => decide(f.map((x) => x(env)), items.map((r) => r.map((x) => x(env))))
  }
  const q = compileQuery(e.q!, sc, cx, 'SUBQUERY')
  if (q.cols.length !== f.length) throw new SqlError(1241, '21000', `Operand should contain ${f.length} column(s)`)
  let memo: { rows: Val[][]; set: Set<string>; nulls: boolean; kind: string } | undefined
  const kind = (v: Val) => (v === null ? '' : typeof v === 'string' ? 's' : v instanceof Tm ? 't' : 'n')
  return (env) => {
    const v = f.map((x) => x(env))
    if (q.correlated) return decide(v, q.run({ r: [], p: env }))
    if (!memo) { const rows = q.run({ r: [], p: env }); memo = { rows, set: new Set(rows.map((r) => r.map(keyOf).join('\u0001'))), nulls: rows.some((r) => r.includes(null)), kind: [...new Set(rows.map((r) => kind(r[0]!)))].join('') } }
    if (memo.nulls || v.includes(null) || kind(v[0]!) !== memo.kind) return decide(v, memo.rows)
    return bool(memo.set.has(v.map(keyOf).join('\u0001')) !== e.not)
  }
}
function call(e: Expr & { k: 'fn' }, sc: Scope | undefined, cx: Ctx, clause: string): Fn {
  const { f } = e
  if (f === '@SET') { const n = String((e.args[0] as { v: string }).v).toLowerCase(), v = compile(e.args[1]!, sc, cx, clause); return (env) => { const x = v(env); cx.setUserVar(n, x); return x } }
  if (e.over !== undefined || RANKING.has(f)) {
    if (e.over === undefined) throw new SqlError(1064, '42000', `You have an error in your SQL syntax; ${f} needs an OVER clause`)
    if (!sc?.wins) throw new SqlError(3593, 'HY000', `You cannot use the window function '${f.toLowerCase()}' in this context.`)
    const wins = sc.wins, w = typeof e.over === 'string' ? { ref: e.over, part: [], order: [] } : e.over
    const hold = sc.wins
    sc.wins = undefined
    const star = e.args[0]?.k === 'star'
    const spec: WinSpec = { f, star, distinct: !!e.distinct, args: star ? [] : e.args.map((x) => compile(x, sc, cx, clause)), part: [], order: [], w }
    ;(spec as WinSpec & { late: (win: Win) => void }).late = (win) => {
      const h = sc.wins; sc.wins = undefined
      spec.w = win; spec.part = win.part.map((x) => compile(x, sc, cx, 'window partition by')); spec.order = win.order.map((o) => ({ f: ranked(o.e, compile(o.e, sc, cx, 'window order by'), sc), desc: o.desc }))
      sc.wins = h
    }
    sc.wins = hold
    const at = wins.push(spec) - 1
    return (env) => env.win![at]!
  }
  if (AGGS.has(f)) {
    if (!sc?.aggs || sc.inAgg) throw new SqlError(1111, 'HY000', 'Invalid use of group function')
    const star = e.args[0]?.k === 'star'
    sc.inAgg = true
    const spec: AggSpec = { f, star, distinct: !!e.distinct, sep: e.sep ?? ',', args: star ? [] : e.args.map((x) => compile(x, sc, cx, clause)), order: (e.order ?? []).map((o) => ({ f: compile(o.e, sc, cx, clause), desc: o.desc })) }
    sc.inAgg = false
    const at = sc.aggs.push(spec) - 1
    return (env) => env.agg![at]!
  }
  if (f === 'GROUPING') { const g = sc?.groupRaw?.get(norm(e.args[0]!.raw)); return (env) => (env.roll !== undefined && g !== undefined && g >= env.roll ? 1 : 0) }
  if (f === 'IF') { const [a, b, c] = e.args.map((x) => compile(x, sc, cx, clause)); if (!c) throw new SqlError(1582, '42000', "Incorrect parameter count in the call to native function 'IF'"); return scaled((env) => (truth(a!(env)) ? b!(env) : c(env)), scaleOf(e, sc)) }
  if (f === 'VALUES') { const col = (e.args[0] as { c: string }).c; return compile({ k: 'col', t: '%new%', c: col, raw: col }, sc, cx, clause) }
  if (f === 'DATE_ADD' || f === 'DATE_SUB' || f === 'ADDDATE' || f === 'SUBDATE') {
    const d = compile(e.args[0]!, sc, cx, clause), iv = e.args[1]!
    const n = compile(iv.k === 'interval' ? iv.e : iv, sc, cx, clause), unit = iv.k === 'interval' ? iv.unit : 'DAY', sign = f.includes('SUB') ? -1 : 1
    return (env) => addInterval(d(env), n(env), unit, sign)
  }
  const json = f.startsWith('JSON_')
  const args = e.args.map((x): Fn => { if (json && x.k === 'lit' && /^(true|false)$/i.test(x.raw)) { const v = new Js(/^t/i.test(x.raw)); return () => v } return compile(x, sc, cx, clause) }), fn = FUNCS[f]
  if (!fn) {
    const user = cx.callFn(f, [])
    if (user === undefined) throw new SqlError(1305, '42000', `FUNCTION ${cx.db}.${e.raw.split('(')[0]!.trim()} does not exist`)
    return (env) => cx.callFn(f, args.map((x) => x(env))) as Val
  }
  const run: Fn = (env) => fn(args.map((x) => x(env)), cx.fn, e.unit)
  return f === 'IFNULL' || f === 'COALESCE' ? scaled(run, scaleOf(e, sc)) : run
}
/** A result that mixes whole numbers and decimals is shown with the decimals of its type. */
const scaled = (f: Fn, s: number): Fn => (!s ? f : (env) => { const v = f(env); return typeof v === 'number' ? new Dec(BigInt(v), 0).round(s) : v instanceof Dec && v.s < s ? v.round(s) : v })
function scaleOf(e: Expr, sc?: Scope): number {
  if (e.k === 'lit') return e.dec && e.dec !== 'e' ? (e.dec.split('.')[1] ?? '').length : 0
  if (e.k === 'col') { for (let s = sc; s; s = s.parent) { const l = locate(e, s); if (l) { const t = s.srcs[l[0]]!.cols[l[1]]!.type; return t?.name === 'DECIMAL' ? t.b! : 0 } } return 0 }
  if (e.k === 'un') return scaleOf(e.e, sc)
  if (e.k === 'bin') { const a = scaleOf(e.a, sc), b = scaleOf(e.b, sc); return e.op === '*' ? a + b : e.op === '/' ? a + 4 : '+-%'.includes(e.op) ? Math.max(a, b) : 0 }
  if (e.k === 'case') return Math.max(0, ...e.when.map(([, x]) => scaleOf(x, sc)), e.else ? scaleOf(e.else, sc) : 0)
  if (e.k === 'fn') {
    if (e.f === 'ROUND' || e.f === 'TRUNCATE') return e.args[1]?.k === 'lit' ? Math.min(Number(e.args[1].v), scaleOf(e.args[0]!, sc)) : 0
    if (e.f === 'AVG') return scaleOf(e.args[0]!, sc) + 4
    if (['SUM', 'MIN', 'MAX', 'ABS'].includes(e.f)) return scaleOf(e.args[0]!, sc)
    if (['IFNULL', 'COALESCE', 'GREATEST', 'LEAST'].includes(e.f)) return Math.max(0, ...e.args.map((x) => scaleOf(x, sc)))
    if (e.f === 'IF') return Math.max(scaleOf(e.args[1]!, sc), scaleOf(e.args[2]!, sc))
  }
  return 0
}

// ---------------------------------------------------------------- queries
export function compileQuery(q: Query, parent: Scope | undefined, cx: Ctx, kind = 'PRIMARY'): Compiled {
  if (q.k === 'select') return compileSelect(q, parent, cx, kind)
  if (q.k === 'with') return compileWith(q, parent, cx, kind)
  return compileSetOp(q, parent, cx, kind)
}
function compileWith(q: Query & { k: 'with' }, parent: Scope | undefined, cx: Ctx, kind: string): Compiled {
  const inner: Ctx = { ...cx, ctes: new Map(cx.ctes) }
  Object.defineProperty(inner, 'stats', { value: cx.stats })
  for (const { name, cols, q: body } of q.ctes) {
    const n = name.toLowerCase()
    const rename = (c: OutCol[]) => { if (cols && cols.length !== c.length) throw new SqlError(1353, 'HY000', `In definition of view, derived table or common table expression, SELECT list and column names list have different column counts`); return c.map((x, i) => ({ ...x, name: cols?.[i] ?? x.name })) }
    if (q.recursive && body.k === 'setop' && mentions(body.b, n)) {
      const seed = compileQuery(body.a, parent, inner, 'DERIVED'), outCols = rename(seed.cols)
      let work: Val[][] = []
      const loop: Ctx = { ...inner, ctes: new Map(inner.ctes) }
      loop.ctes!.set(n, { cols: outCols, load: () => work })
      const step = compileQuery(body.b, parent, loop, 'UNION')
      let memo: Val[][] | undefined
      inner.ctes!.set(n, { cols: outCols, load: (env) => {
        if (memo) return memo
        const all: Val[][] = [], seen = new Set<string>()
        const add = (rows: Val[][]) => body.all ? rows : rows.filter((r) => { const k = r.map(keyOf).join('\u0001'); return !seen.has(k) && !!seen.add(k) })
        work = add(seed.run(env)); all.push(...work)
        for (let i = 0; work.length; i++) {
          if (i > 1000) throw new SqlError(3636, 'HY000', 'Recursive query aborted after 1001 iterations. Try increasing @@cte_max_recursion_depth to a larger value.')
          work = add(step.run(env)); all.push(...work)
        }
        return (memo = all)
      } })
    } else {
      const c = compileQuery(body, parent, inner, 'DERIVED')
      let memo: Val[][] | undefined
      inner.ctes!.set(n, { cols: rename(c.cols), load: (env) => (memo ??= c.run(env)) })
    }
  }
  return compileQuery(q.q, parent, inner, kind)
}
function mentions(q: Query, name: string): boolean {
  if (q.k === 'with') return mentions(q.q, name)
  if (q.k === 'setop') return mentions(q.a, name) || mentions(q.b, name)
  const src = (f?: From): boolean => !!f && (f.k === 'table' ? f.name.toLowerCase() === name : mentions(f.q, name))
  return src(q.from) || q.joins.some((j) => src(j.src))
}
function compileSetOp(q: SetOp, parent: Scope | undefined, cx: Ctx, kind: string): Compiled {
  const a = compileQuery(q.a, parent, cx, kind), b = compileQuery(q.b, parent, cx, q.op === 'UNION' ? 'UNION' : q.op)
  if (a.cols.length !== b.cols.length) throw new SqlError(1222, '21000', 'The used SELECT statements have a different number of columns')
  const sc: Scope = { srcs: [{ as: '', cols: a.cols }], parent }
  const ord = q.order.map((o) => ({ desc: o.desc, f: o.e.k === 'lit' && typeof o.e.v === 'number' ? ((i) => (env: Env) => env.r[0]![i]!)(o.e.v - 1) : compile(o.e, sc, cx, 'order clause') }))
  const lim = limits(q, parent, cx)
  const key = (r: Val[]) => r.map(keyOf).join('\u0001')
  if (cx.plans && !(q.op === 'UNION' && q.all)) cx.plans.push({ id: null, select: q.op + ' RESULT', table: '<union>', type: 'ALL', possible: null, key: null, keyLen: null, ref: null, rows: null, filtered: null, extra: 'Using temporary' })
  return {
    cols: a.cols.map((c, i) => ({ name: c.name, type: c.type ?? b.cols[i]!.type })), correlated: a.correlated || b.correlated || !!sc.correlated,
    run(env) {
      const x = a.run(env), y = b.run(env)
      let out: Val[][]
      const dedupe = (rows: Val[][]) => { const s = new Set<string>(); return rows.filter((r) => { const k = key(r); return !s.has(k) && !!s.add(k) }) }
      if (q.op === 'UNION') out = q.all ? [...x, ...y] : dedupe([...x, ...y])
      else {
        const left = new Map<string, number>()
        for (const r of y) left.set(key(r), (left.get(key(r)) ?? 0) + 1)
        const keep = q.op === 'INTERSECT'
        if (q.all) out = x.filter((r) => { const n = left.get(key(r)) ?? 0; if (n) left.set(key(r), n - 1); return keep ? n > 0 : n === 0 })
        else out = dedupe(x).filter((r) => left.has(key(r)) === keep)
      }
      if (ord.length) { const tagged = out.map((r) => ({ r, k: ord.map((o) => o.f({ r: [r], p: env.p })) })); tagged.sort((m, n) => sortBy(m.k, n.k, ord)); out = tagged.map((t) => t.r) }
      const { limit, offset } = lim(env)
      return limit === undefined ? out : out.slice(offset, offset + limit)
    },
  }
}
/** An ENUM sorts by its position in the list, not by its letters. */
function ranked(e: Expr, f: Fn, sc: Scope, q?: Select): Fn {
  const t = q && e.k === 'col' ? aliasTarget(e, q) : e
  const l = t.k === 'col' ? locate(t, sc) : undefined, vals = l && sc.srcs[l[0]]!.cols[l[1]]!.type?.vals
  return vals ? (env) => { const v = f(env); return typeof v === 'string' ? vals.indexOf(v) + 1 : v } : f
}
const sortBy = (a: Val[], b: Val[], o: { desc: boolean }[]) => { for (let i = 0; i < o.length; i++) { const c = order(a[i]!, b[i]!); if (c) return o[i]!.desc ? -c : c } return 0 }
function limits(q: { limit?: Expr; offset?: Expr }, sc: Scope | undefined, cx: Ctx) {
  const l = q.limit && compile(q.limit, sc, cx), o = q.offset && compile(q.offset, sc, cx)
  return (env: Env) => ({ limit: l ? toNum(l(env)) : undefined, offset: o ? toNum(o(env)) : 0 })
}

export const conjuncts = (e?: Expr): Expr[] => !e ? [] : e.k === 'bin' && e.op === 'AND' ? [...conjuncts(e.a), ...conjuncts(e.b)] : [e]

export function makeSource(f: From, parent: Scope | undefined, cx: Ctx): Src {
  if (f.k === 'derived') {
    const c = compileQuery(f.q, parent, cx, 'DERIVED')
    if (f.cols && f.cols.length !== c.cols.length) throw new SqlError(1353, 'HY000', 'Derived table column list does not match its SELECT list')
    const names = new Set<string>()
    const cols = c.cols.map((x, i) => ({ ...x, name: f.cols?.[i] ?? x.name }))
    for (const x of cols) { if (names.has(x.name.toLowerCase())) throw new SqlError(1060, '42S21', `Duplicate column name '${x.name}'`); names.add(x.name.toLowerCase()) }
    let memo: Val[][] | undefined
    return { as: f.as, cols, load: (env) => (memo ??= c.run({ r: [], p: env.p })), label: '<derived>' }
  }
  const cte = cx.ctes?.get(f.name.toLowerCase())
  if (cte) return { as: f.as, cols: cte.cols, load: cte.load, label: f.as }
  const t = cx.table(f.name)
  if (!t) throw new SqlError(1146, '42S02', `Table '${cx.db}.${f.name}' doesn't exist`)
  if ('view' in t) { const c = compileQuery(t.view, undefined, { ...cx, ctes: undefined, frame: undefined, trace: undefined, stats: cx.stats }, 'DERIVED'); let memo: Val[][] | undefined; return { as: f.as, cols: c.cols.map((x, i) => ({ ...x, name: t.cols?.[i] ?? x.name })), load: (env) => (memo ??= c.run(env)), label: f.as } }
  return { as: f.as, table: t, cols: t.cols.map((c) => ({ name: c.name, type: c.type, from: t.name })) }
}

interface Path { type: string; index?: Index; eq: Fn[]; lo?: { f: Fn; inc: boolean }; hi?: { f: Fn; inc: boolean }; points?: Fn[]; est: number; possible: Index[]; ref: string[]; used: Set<Expr>; sorted?: 'asc' | 'desc'; merge?: { index: Index; f: Fn }[] }
interface Stage { src: Src; type: 'FROM' | 'INNER' | 'LEFT' | 'RIGHT'; on: Fn[]; onE: Expr[]; after: Fn[]; afterE: Expr[]; path?: Path; hash?: { col: number; f: Fn; memo?: Map<string, Val[][]> } }
export interface FromPlan { stages: Stage[]; scope: Scope; run(env: Env, stop?: number): Env[] }

/** Plan FROM, JOIN and WHERE: decide how each table is read, and test every condition as early as possible. */
export function planFrom(q: Select, sc: Scope, cx: Ctx, needOrder?: { cols: number[]; desc: boolean; limited: boolean }): FromPlan {
  const stages: Stage[] = []
  const locks = (s: Src) => !!s.table && !!cx.touch && (!cx.lockTables || cx.lockTables.has(s.as.toLowerCase()))
  if (q.from) {
    const seen = new Set<string>()
    const add = (f: From) => { const s = makeSource(f, sc.parent, cx); const k = s.as.toLowerCase(); if (seen.has(k)) throw new SqlError(1066, '42000', `Not unique table/alias: '${s.as}'`); seen.add(k); sc.srcs.push(s); return s }
    stages.push({ src: add(q.from), type: 'FROM', on: [], onE: [], after: [], afterE: [] })
    for (const j of q.joins) {
      const before = sc.srcs.slice(), s = add(j.src)
      const st: Stage = { src: s, type: j.type === 'CROSS' ? 'INNER' : j.type, on: [], onE: conjuncts(j.on), after: [], afterE: [] }
      const shared = j.using ?? (j.natural ? s.cols.map((c) => c.name).filter((n) => before.some((b) => b.cols.some((c) => c.name.toLowerCase() === n.toLowerCase()))) : [])
      for (const n of shared) {
        const left = before.find((b) => b.cols.some((c) => c.name.toLowerCase() === n.toLowerCase()) && !b.hide?.has(n.toLowerCase()))
        if (!left || !s.cols.some((c) => c.name.toLowerCase() === n.toLowerCase())) throw new SqlError(1054, '42S22', `Unknown column '${n}' in 'from clause'`)
        st.onE.push({ k: 'bin', op: '=', a: { k: 'col', t: left.as, c: n, raw: `${left.as}.${n}` }, b: { k: 'col', t: s.as, c: n, raw: `${s.as}.${n}` }, raw: `${left.as}.${n} = ${s.as}.${n}` })
        const hidden = j.type === 'RIGHT' ? left : s
        ;(hidden.hide ??= new Set()).add(n.toLowerCase())
      }
      stages.push(st)
    }
  }
  // Which tables each condition talks about decides how early it can run.
  const refsOf = (e: Expr, clause: string) => { const keep = sc.refs; sc.refs = []; const f = compile(e, sc, cx, clause); const r = sc.refs; sc.refs = keep; keep?.push(...r); return { f, max: Math.max(-1, ...r.map((x) => x.src)), srcs: new Set(r.map((x) => x.src)) } }
  const lastRight = stages.findLastIndex((s) => s.type === 'RIGHT')
  const info = new Map<Expr, { f: Fn; max: number; srcs: Set<number> }>()
  stages.forEach((s, i) => { const all = sc.srcs; sc.srcs = all.slice(0, i + 1); for (const e of s.onE) { const r = refsOf(e, 'on clause'); info.set(e, r); s.on.push(r.f) } sc.srcs = all })
  const loose: Fn[] = []
  for (const e of conjuncts(q.where)) {
    const r = refsOf(e, 'where clause')
    info.set(e, r)
    if (!stages.length || r.max < 0 && !stages.length) { loose.push(r.f); continue }
    const at = cx.trace ? stages.length - 1 : Math.max(r.max, lastRight, 0)
    stages[at]!.after.push(r.f); stages[at]!.afterE.push(e)
  }
  // Pick an access path for each stored table.
  stages.forEach((s, i) => {
    const t = s.src.table
    if (!t) return
    const usable = s.type === 'FROM' ? s.afterE : s.type === 'INNER' ? [...s.onE, ...s.afterE] : s.type === 'LEFT' ? s.onE : []
    s.path = choose(t, i, usable, info, sc, cx, s.type === 'FROM' && stages.length === 1 ? needOrder : undefined)
    if (cx.noIndex) s.path = { type: 'ALL', eq: [], est: t.rows.size, possible: [], ref: [], used: new Set() }
  })
  stages.forEach((s, i) => {
    // Without an index, an equality join builds a hash table once instead of re-reading the table for every row.
    if (i === 0 || (s.path && s.path.type !== 'ALL' && s.path.type !== 'index') || (locks(s.src))) return
    for (const e of s.type === 'INNER' ? [...s.onE, ...s.afterE] : s.type === 'LEFT' ? s.onE : []) {
      const m = side(e, i, info, sc, cx)
      if (m && m.op === '=' && !m.constant) { s.hash = { col: m.col, f: m.f }; return }
    }
  })
  const read = (s: Stage, env: Env): Val[][] => {
    const t = s.src.table
    if (!t) return s.src.load!(env)
    const p = s.path!
    let rows: Row[]
    let hit: (d: Val[]) => boolean = () => true
    if (p.type === 'ALL') rows = t.scan()
    else if (p.merge) { const ids = new Set<Row>(); for (const m of p.merge) for (const r of m.index.range(t, [toColumn(m.f(env), t.cols[m.index.at[0]!]!.type)])) ids.add(r); rows = [...ids]; const c = t.clustered; if (c) rows.sort((a, b) => c.compare(a.v[0]!.data!, b.v[0]!.data!)) }
    else if (p.type === 'index') rows = p.sorted === 'desc' ? [...p.index!.all(t)].reverse() : p.index!.all(t)
    else {
      const ix = p.index!, conv = (v: Val, n: number) => toColumn(v, t.cols[ix.at[n]!]!.type)
      if (p.points) { const vals = p.points.map((f) => conv(f(env), 0)).filter((v) => v !== null); const uniq = [...new Map(vals.map((v) => [keyOf(v), v])).values()].sort(order); rows = uniq.flatMap((v) => ix.range(t, [v])); const ks = new Set(uniq.map(keyOf)); hit = (d) => ks.has(keyOf(d[ix.at[0]!]!)) }
      else {
        const eq = p.eq.map((f, n) => conv(f(env), n))
        if (eq.includes(null) && p.type !== 'ref_null') return []
        const lo = p.lo && { v: conv(p.lo.f(env), eq.length), inc: p.lo.inc }, hi = p.hi && { v: conv(p.hi.f(env), eq.length), inc: p.hi.inc }
        if (lo?.v === null || hi?.v === null) return []
        rows = eq.length === ix.at.length ? ix.find(eq) : ix.range(t, eq, lo, hi)
        hit = (d) => eq.every((v, n) => keyOf(d[ix.at[n]!]!) === keyOf(v)) && (!lo || inside(d[ix.at[eq.length]!]!, lo, 1)) && (!hi || inside(d[ix.at[eq.length]!]!, hi, -1))
      }
      if (p.sorted === 'desc') rows = [...rows].reverse()
    }
    if (t.multi.size) { const extra = [...t.multi].filter((r) => !rows.includes(r)); if (extra.length) { rows = [...rows, ...extra]; const c = p.index ?? t.clustered; if (c) { const d = (r: Row) => cx.read(r) ?? r.v.find((v) => v.data)?.data ?? []; rows.sort((a, b) => c.compare(d(a), d(b), a.id, b.id)) } } }
    if (locks(s.src)) { if (!(p.type === 'const' || p.type === 'eq_ref')) cx.span?.(t, hit); for (const r of rows) if (r.v.some((v) => v.data && hit(v.data))) cx.touch!(r) }
    const out: Val[][] = []
    for (const r of rows) { const d = cx.read(r); if (d) out.push(d) }
    return out
  }
  const run = (env: Env, stop = Infinity): Env[] => {
    if (loose.some((f) => truth(f({ r: [], p: env.p })) !== true)) return []
    if (!stages.length) return [{ r: [], p: env.p }]
    let left: Env[] = [{ r: [], p: env.p }]
    const cached = new Map<Stage, Val[][]>()
    for (const s of stages) if (s.hash && s.src.load) s.hash.memo = undefined
    stages.forEach((s, i) => {
      const width = i, out: Env[] = [], early = stages.length === 1 ? stop : Infinity
      const passes = (r: Env, fns: Fn[]) => fns.every((f) => truth(f(r)) === true)
      const candidates = (l: Env): Val[][] => {
        if (s.hash) {
          if (!s.hash.memo) { const all = read(s, l); cx.stats.examined += all.length; const m = new Map<string, Val[][]>(); for (const d of all) { const v = d[s.hash.col]!; if (v === null) continue; const k = keyOf(v); const b = m.get(k); if (b) b.push(d); else m.set(k, [d]) } s.hash.memo = m }
          const v = s.hash.f(l)
          return v === null ? [] : s.hash.memo.get(keyOf(toColumn(v, s.src.cols[s.hash.col]!.type))) ?? []
        }
        if (i > 0 && (!s.path || s.path.type === 'ALL')) { let c = cached.get(s); if (!c) { c = read(s, l); cached.set(s, c) } return c }
        return read(s, l)
      }
      if (s.type === 'RIGHT') {
        const all = read(s, env); cx.stats.examined += all.length
        for (const d of all) {
          let any = false
          for (const l of left) { const r: Env = { r: [...l.r, d], p: env.p }; if (passes(r, s.on)) { any = true; out.push(r) } }
          if (!any) out.push({ r: [...Array<null>(width).fill(null), d], p: env.p })
        }
      } else for (const l of left) {
        let any = false
        for (const d of candidates(l)) {
          if (!s.hash) cx.stats.examined++
          const r: Env = { r: [...l.r, d], p: env.p }
          if (!passes(r, s.on)) continue
          any = true
          if (cx.trace || s.type === 'LEFT' || passes(r, s.after)) out.push(r)
          if (out.length >= early) break
        }
        if (!any && s.type === 'LEFT') out.push({ r: [...l.r, null], p: env.p })
        if (out.length > 2e6) throw new SqlError(1104, '42000', 'The SELECT would examine too many rows. Check your join conditions.')
      }
      if (cx.trace) traceRows(cx, i === 0 ? 'from' : 'join', i === 0 ? `Read ${s.src.as}` : `${s.type === 'INNER' ? 'Join' : s.type === 'LEFT' ? 'Left join' : 'Right join'} ${s.src.as}`, sc.srcs.slice(0, i + 1), out, undefined, i ? left.length : undefined)
      let next = out
      if (s.after.length && (cx.trace || s.type === 'LEFT' || s.type === 'RIGHT')) {
        const kept = out.map((r) => passes(r, s.after))
        if (cx.trace) traceRows(cx, 'where', 'Keep rows where the condition is true', sc.srcs.slice(0, i + 1), out, kept)
        next = out.filter((_, n) => kept[n])
      }
      left = next
    })
    return left
  }
  return { stages, scope: sc, run }
}
const inside = (v: Val, b: { v: Val; inc: boolean }, sign: number) => { if (v === null) return false; const c = cmp(v, b.v) * sign; return c > 0 || (c === 0 && b.inc) }

/** Give a value the type of the column it is compared with, so that index keys match. */
function toColumn(v: Val, t?: Type): Val {
  if (v === null || !t) return v
  if (isDate(t)) return v instanceof Tm ? v : t.name === 'TIME' ? castTo(v, 'TIME') : toTm(v)
  if (isStr(t)) return typeof v === 'string' ? v : show(v)
  if (t.name === 'JSON') return v
  return typeof v === 'string' ? (Number.isInteger(toNum(v)) ? toNum(v) : new Flt(toNum(v))) : v
}
/** Read a condition as "this column, compared with something known before this table is read". */
function side(e: Expr, i: number, info: Map<Expr, { srcs: Set<number> }>, sc: Scope, cx: Ctx): { col: number; op: string; f: Fn; constant: boolean; ref: string } | undefined {
  if (e.k !== 'bin' || !['=', '<', '>', '<=', '>=', '<=>'].includes(e.op)) return
  const flip: Record<string, string> = { '<': '>', '>': '<', '<=': '>=', '>=': '<=' }
  for (const [a, b, op] of [[e.a, e.b, e.op], [e.b, e.a, flip[e.op] ?? e.op]] as const) {
    if (a.k !== 'col') continue
    const at = locate(a, sc)
    if (!at || at[0] !== i) continue
    const keep = sc.refs; sc.refs = []
    let f: Fn
    try { f = compile(b, sc, cx, 'where clause') } finally { /* restored below */ }
    const refs = sc.refs; sc.refs = keep
    if (refs.some((r) => r.src >= i)) continue
    const t = sc.srcs[i]!.cols[at[1]]!.type
    // Comparing a text column with a number converts every row's text, so an index on it is useless.
    if (isStr(t) && ((b.k === 'lit' && typeof b.v === 'number') || (b.k === 'col' && refs[0] && !isStr(sc.srcs[refs[0].src]!.cols[refs[0].col]!.type)))) continue
    return { col: at[1], op, f, constant: !refs.length, ref: refs[0] && b.k === 'col' ? `${cx.db}.${sc.srcs[refs[0].src]!.as}.${sc.srcs[refs[0].src]!.cols[refs[0].col]!.name}` : refs.length ? 'func' : 'const' }
  }
}
export function locate(e: Expr & { k: 'col' }, sc: Scope): [number, number] | undefined {
  for (let i = 0; i < sc.srcs.length; i++) { const s = sc.srcs[i]!; if (e.t && s.as.toLowerCase() !== e.t.toLowerCase()) continue; const j = s.cols.findIndex((c) => c.name.toLowerCase() === e.c.toLowerCase()); if (j >= 0) return [i, j] }
}
function choose(t: Table, i: number, conds: Expr[], info: Map<Expr, { srcs: Set<number> }>, sc: Scope, cx: Ctx, need?: { cols: number[]; desc: boolean; limited: boolean }): Path {
  const total = Math.max(1, t.rows.size)
  const known = conds.map((e) => ({ e, m: side(e, i, info, sc, cx) }))
  const none: Path = { type: 'ALL', eq: [], est: t.rows.size, possible: [], ref: [], used: new Set() }
  const quietConst = (f: Fn) => { try { return f(EMPTY) } catch { return undefined } }
  let best: Path | undefined
  const possible = new Set<Index>()
  const covering = (ix: Index) => !!sc.refs && ix !== t.clustered && [...new Set((sc as Scope & { need?: Map<number, Set<number>> }).need?.get(i) ?? [])].every((c) => ix.at.includes(c) || !!t.clustered?.at.includes(c))
  for (const ix of t.indexes) {
    const p: Path = { type: 'ref', index: ix, eq: [], est: total, possible: [], ref: [], used: new Set() }
    let constant = true
    for (const [n, col] of ix.at.entries()) {
      const eq = known.find((k) => k.m && k.m.col === col && (k.m.op === '=' || k.m.op === '<=>'))
      const isNull = conds.find((e) => e.k === 'is' && e.what === 'NULL' && !e.not && e.e.k === 'col' && locate(e.e, sc)?.join() === `${i},${col}`)
      if (eq) { p.eq.push(eq.m!.f); p.ref.push(eq.m!.ref); p.used.add(eq.e); constant &&= eq.m!.constant; continue }
      if (isNull && !t.cols[col]!.notNull) { p.eq.push(() => null); p.ref.push('const'); p.used.add(isNull); p.type = 'ref_null'; continue }
      const ranges = known.filter((k) => k.m && k.m.col === col && k.m.op !== '=')
      for (const k of ranges) { const b = { f: k.m!.f, inc: k.m!.op.includes('=') }; if (k.m!.op[0] === '>') p.lo ??= b; else p.hi ??= b; p.used.add(k.e); constant &&= k.m!.constant }
      for (const e of conds) {
        const own = (x: Expr) => x.k === 'col' && locate(x, sc)?.join() === `${i},${col}`
        if (e.k === 'between' && !e.not && own(e.e) && !p.lo && !p.hi) { p.lo = { f: compile(e.lo, sc, cx), inc: true }; p.hi = { f: compile(e.hi, sc, cx), inc: true }; p.used.add(e) }
        else if (e.k === 'like' && !e.not && !e.re && own(e.e) && isStr(t.cols[col]!.type) && e.p.k === 'lit' && typeof e.p.v === 'string' && !p.lo && !p.hi) {
          const pre = /^[^%_\\]*/.exec(e.p.v)![0]
          if (pre) { p.lo = { f: () => pre, inc: true }; p.hi = { f: () => pre + '\uffff', inc: true }; p.used.add(e) }
        } else if (e.k === 'in' && !e.not && e.list && n === 0 && own(e.e) && e.list.every((x) => x.k === 'lit') && !(isStr(t.cols[col]!.type) && e.list.some((x) => x.k === 'lit' && typeof x.v === 'number')) && !p.lo && !p.hi) { p.points = e.list.map((x) => compile(x, sc, cx)); p.used.add(e) }
      }
      break
    }
    if (!p.used.size) continue
    possible.add(ix)
    const full = ix.unique && p.eq.length === ix.at.length && p.type !== 'ref_null'
    if (full) { p.type = constant ? 'const' : 'eq_ref'; p.est = 1 }
    else {
      const conv = (v: Val | undefined, n: number) => (v === undefined ? undefined : toColumn(v, t.cols[ix.at[n]!]!.type))
      if (p.points) p.est = p.points.reduce((s, f) => { const v = conv(quietConst(f), 0); return s + (v === undefined || v === null ? 0 : ix.range(t, [v]).length) }, 0)
      else if (constant) {
        const eq = p.eq.map((f, n) => conv(quietConst(f), n))
        const lo = p.lo && conv(quietConst(p.lo.f), eq.length), hi = p.hi && conv(quietConst(p.hi.f), eq.length)
        p.est = eq.includes(undefined) ? 1 : ix.range(t, eq as Val[], lo != null ? { v: lo, inc: p.lo!.inc } : undefined, hi != null ? { v: hi, inc: p.hi!.inc } : undefined).length
      } else { const heads = new Set<string>(); let n = 0; for (const r of ix.all(t)) { if (n++ > 3000) break; heads.add(ix.at.slice(0, Math.max(1, p.eq.length)).map((c) => keyOf(r.v[0]!.data![c]!)).join('\u0001')) } p.est = Math.max(1, Math.round(Math.min(n, 3000) / Math.max(1, heads.size))) }
      if (p.points && p.points.length === 1) { p.type = ix.unique && ix.at.length === 1 ? 'const' : 'ref'; p.eq = p.points; p.ref = ['const']; p.points = undefined }
      else if (p.lo || p.hi || p.points) p.type = 'range'
    }
    const rank = (x: Path) => (x.type === 'const' || x.type === 'eq_ref' ? 0 : x.est + (x.index!.primary ? 0 : 0.5) + (x.type === 'range' ? 0.2 : 0) - x.used.size * 0.05 - (covering(x.index!) ? 0.3 : 0))
    if (!best || rank(p) < rank(best)) best = p
  }
  let path = best ?? none
  // Reading most of a table through a secondary index costs more than reading the table itself.
  if (best && !['const', 'eq_ref'].includes(best.type) && !best.index!.primary && total > 12 && best.type === 'range' && best.est > total * 0.3 && !covering(best.index!)) path = none
  path = { ...path, possible: [...possible] }
  if (path.type === 'ALL') for (const e of conds) {
    // a = 1 OR b = 2 can use one index per side and merge the answers.
    const arms = ((x: Expr): Expr[] => { const f = (y: Expr): Expr[] => (y.k === 'bin' && y.op === 'OR' ? [...f(y.a), ...f(y.b)] : [y]); return f(x) })(e)
    if (arms.length < 2) continue
    const merge = arms.map((a) => { const m = side(a, i, info, sc, cx); const ix = m && m.constant && m.op === '=' ? t.indexes.find((x) => x.at[0] === m.col) : undefined; return ix && { index: ix, f: m!.f } })
    if (merge.includes(undefined) || new Set(merge.map((m) => m!.index)).size < 2) continue
    const est = merge.reduce((n, m) => n + m!.index.range(t, [toColumn(quietConst(m!.f) ?? null, t.cols[m!.index.at[0]!]!.type)]).length, 0)
    if (est < total * 0.2) { path = { ...path, type: 'index_merge', est, merge: merge as { index: Index; f: Fn }[], possible: merge.map((m) => m!.index) }; break }
  }
  if (need && path.type !== 'const') {
    const provides = (ix: Index, skip: number) => need.cols.every((c, n) => ix.at[skip + n] === c || (ix.at[skip + n] === undefined && t.clustered?.at[skip + n - ix.at.length] === c))
    if (path.type === 'ALL') {
      const c = t.clustered
      if (c && provides(c, 0)) path = { ...path, type: 'index', index: c, sorted: need.desc ? 'desc' : 'asc' }
      else { const ix = t.indexes.find((x) => x !== c && provides(x, 0) && (need.limited || covering(x))); if (ix) path = { ...path, type: 'index', index: ix, sorted: need.desc ? 'desc' : 'asc' } }
    } else if (!path.points && provides(path.index!, path.eq.length)) path.sorted = need.desc ? 'desc' : 'asc'
  } else if (path.type === 'ALL' && !need) { const ix = t.indexes.find((x) => covering(x)); if (ix && (sc as Scope & { need?: unknown }).need) path = { ...path, type: 'index', index: ix } }
  return path
}

function columnsUsed(q: Select, sc: Scope, srcs: Src[]): Map<number, Set<number>> | undefined {
  // Find every column the query mentions, to know when an index alone can answer it.
  const need = new Map<number, Set<number>>(srcs.map((_, i) => [i, new Set<number>()]))
  let deep = false
  const walk = (x: unknown): void => {
    if (!x || typeof x !== 'object') return
    if (Array.isArray(x)) { x.forEach(walk); return }
    const e = x as Expr
    if (e.k === 'star') { if (e.raw === '*' && !(e.t)) srcs.forEach((s, i) => { if (!star) return; s.cols.forEach((_, j) => need.get(i)!.add(j)) }); else srcs.forEach((s, i) => { if (s.as.toLowerCase() === e.t?.toLowerCase()) s.cols.forEach((_, j) => need.get(i)!.add(j)) }); return }
    if (e.k === 'col') { srcs.forEach((s, i) => { if (e.t && s.as.toLowerCase() !== e.t.toLowerCase()) return; const j = s.cols.findIndex((c) => c.name.toLowerCase() === e.c.toLowerCase()); if (j >= 0) need.get(i)!.add(j) }); return }
    if (e.k === 'fn' && e.args[0]?.k === 'star') { walk(e.over); return }
    if ((e as { k?: string }).k === 'select' || (e as { k?: string }).k === 'setop') deep = true
    for (const v of Object.values(x)) walk(v)
  }
  const star = true
  walk(q.items); walk(q.where); walk(q.group); walk(q.having); walk(q.order); walk(q.windows)
  for (const j of q.joins) { walk(j.on); for (const u of j.using ?? []) walk({ k: 'col', c: u, raw: u }) }
  void deep; void sc
  return need
}

function traceRows(cx: Ctx, stage: string, title: string, srcs: Src[], envs: Env[], kept?: boolean[], before?: number) {
  const many = srcs.length > 1
  const cols = srcs.flatMap((s) => s.cols.map((c) => (many ? `${s.as}.${c.name}` : c.name)))
  cx.trace!.push({ stage, title, cols, rows: envs.slice(0, 60).map((e) => srcs.flatMap((s, i) => s.cols.map((_, j) => show(e.r[i]?.[j] ?? null)))), kept: kept?.slice(0, 60), count: kept ? kept.filter(Boolean).length : envs.length, note: before !== undefined ? `${before} rows became ${envs.length}` : undefined })
}

function compileSelect(q: Select, parent: Scope | undefined, cx: Ctx, kind: string): Compiled {
  const planId = cx.planIds ? ++cx.planIds.n : 0
  const planAt = cx.plans?.length ?? 0
  const sc: Scope = { srcs: [], parent, refs: [] }
  // Sources first, so that * and column names can be looked up.
  const probe: Scope = { srcs: [], parent }
  const quiet: Ctx = { ...cx, plans: undefined, planIds: undefined, trace: undefined, stats: { examined: 0, sort: false } }
  if (q.from) for (const f of [q.from, ...q.joins.map((j) => j.src)]) probe.srcs.push(f.k === 'table' && !cx.ctes?.has(f.name.toLowerCase()) ? makeSource(f, parent, quiet) : { as: f.as, cols: [] })
  const simple = !q.group.length && !q.distinct && !hasAgg(q) && !Object.keys(q.windows).length && !hasWin(q)
  let need: { cols: number[]; desc: boolean; limited: boolean } | undefined
  const sortExprs = q.order.length ? q.order : q.group.length ? q.group.map((e): Order => ({ e, desc: false })) : []
  if (q.from?.k === 'table' && !q.joins.length && sortExprs.length && !hasWin(q)) {
    const cols = sortExprs.map((o) => { const e = o.e.k === 'col' ? aliasTarget(o.e, q) : o.e; return e.k === 'col' ? locate(e, probe)?.[1] ?? -1 : -1 })
    if (!cols.includes(-1) && !cols.some((c) => probe.srcs[0]!.cols[c]!.type?.vals) && new Set(sortExprs.map((o) => o.desc)).size === 1 && (simple || q.group.length > 0) && !(q.group.length && q.order.length)) need = { cols, desc: sortExprs[0]!.desc, limited: !!q.limit && simple }
  }
  ;(sc as Scope & { need?: Map<number, Set<number>> }).need = columnsUsed(q, sc, probe.srcs)
  const from = planFrom(q, sc, cx, need)
  const whereRefs = sc.refs!
  // Expand * into real columns.
  const items: { e?: Expr; name: string; at?: [number, number]; type?: Type; from?: string }[] = []
  for (const it of q.items) {
    if (it.e.k !== 'star') { const r = it.e.k === 'col' ? locate(it.e, sc) : undefined; const c = r && sc.srcs[r[0]]!.cols[r[1]]; items.push({ e: it.e, name: it.as ?? (it.e.k === 'col' ? it.e.c : it.e.k === 'lit' && typeof it.e.v === 'string' ? it.e.v : it.raw), type: c ? c.type : typeOf(it.e, sc), from: c?.from }); continue }
    if (!sc.srcs.length) throw new SqlError(1096, 'HY000', 'No tables used')
    const { t } = it.e
    const pick = t ? sc.srcs.filter((s) => s.as.toLowerCase() === t.toLowerCase()) : sc.srcs
    if (!pick.length) throw new SqlError(1051, '42S02', `Unknown table '${t}'`)
    const each = (s: Src, j: number) => items.push({ name: s.cols[j]!.name, at: [sc.srcs.indexOf(s), j], type: s.cols[j]!.type, from: s.cols[j]!.from })
    if (!t) { // USING and NATURAL show the shared columns once, first
      const shared = new Set(pick.flatMap((s) => [...(s.hide ?? [])]))
      for (const n of shared) { const s = pick.find((x) => !x.hide?.has(n) && x.cols.some((c) => c.name.toLowerCase() === n))!; each(s, s.cols.findIndex((c) => c.name.toLowerCase() === n)) }
      for (const s of pick) s.cols.forEach((c, j) => { if (!shared.has(c.name.toLowerCase())) each(s, j) })
    } else for (const s of pick) s.cols.forEach((_, j) => each(s, j))
  }
  const alias = new Map<string, number>()
  items.forEach((it, i) => { if (it.e && !alias.has(it.name.toLowerCase())) alias.set(it.name.toLowerCase(), i) })
  sc.aggs = []; sc.wins = []; sc.refs = []
  // GROUP BY: a column wins over an alias of the same name; a number means "the nth item".
  const groupE = q.group.map((e) => { if (e.k === 'lit' && typeof e.v === 'number') { const it = items[e.v - 1]; if (!it?.e) throw new SqlError(1054, '42S22', `Unknown column '${e.v}' in 'group statement'`); return it.e } if (e.k === 'col' && !e.t && !locate(e, sc) && alias.has(e.c.toLowerCase())) return items[alias.get(e.c.toLowerCase())!]!.e!; return e })
  const holdAggs = sc.aggs, holdWins = sc.wins
  sc.aggs = undefined; sc.wins = undefined
  const groupF = groupE.map((e) => { if (hasAggE(e)) throw new SqlError(1056, '42000', `Can't group on '${e.raw}'`); return compile(e, sc, cx, 'group statement') })
  sc.aggs = holdAggs; sc.wins = holdWins
  const grouped = groupE.length > 0 || hasAgg(q)
  const groupRefs = sc.refs
  sc.refs = []
  if (groupE.length) { sc.groupRaw = new Map(groupE.map((e, i) => [norm(e.raw), i])); groupE.forEach((e, i) => { if (e.k === 'col') { const l = locate(e, sc); if (l) { const s = sc.srcs[l[0]]!; sc.groupRaw!.set(`${s.as.toLowerCase()}.${e.c.toLowerCase()}`, i); if (sc.srcs.filter((x) => x.cols.some((c) => c.name.toLowerCase() === e.c.toLowerCase())).length === 1) sc.groupRaw!.set(e.c.toLowerCase(), i) } } }) }
  const outF = items.map((it, i) => { sc.item = i + 1; if (it.at) { const [s, c] = it.at; sc.refs!.push({ src: s, col: c, raw: it.name, item: i + 1 }); const g = sc.groupRaw?.get(it.name.toLowerCase()); return (env: Env) => (g !== undefined && env.roll !== undefined && g >= env.roll ? null : env.r[s]?.[c] ?? null) } return compile(it.e!, sc, cx, 'field list') })
  const selectRefs = sc.refs
  sc.alias = alias; sc.aliasFns = outF
  sc.refs = []
  const having = q.having && compile(q.having, sc, cx, 'having clause')
  if (q.having && !grouped && !hasAgg(q)) sc.refs = []
  sc.aliasFirst = true
  const orderF = q.order.map((o) => {
    if (o.e.k === 'lit' && typeof o.e.v === 'number') { const i = o.e.v - 1; if (!outF[i]) throw new SqlError(1054, '42S22', `Unknown column '${o.e.v}' in 'order clause'`); return { desc: o.desc, f: ranked(items[i]!.e ?? o.e, (env: Env) => (env.out ? env.out[i]! : outF[i]!(env)), sc) } }
    const same = items.findIndex((it) => it.e && norm(it.e.raw) === norm(o.e.raw))
    if (same >= 0) return { desc: o.desc, f: ranked(o.e, (env: Env) => (env.out ? env.out[same]! : outF[same]!(env)), sc) }
    return { desc: o.desc, f: ranked(o.e, compile(o.e, sc, cx, 'order clause'), sc, q) }
  })
  sc.aliasFirst = false
  const wins = sc.wins!
  for (const w of wins) {
    const chain: Win[] = []
    for (let x: Win | undefined = w.w; x; ) { chain.push(x); if (!x.ref) break; const n: Win | undefined = q.windows[x.ref.toLowerCase()]; if (!n) throw new SqlError(3579, 'HY000', `Window name '${x.ref}' is not defined.`); x = n }
    ;(w as WinSpec & { late: (win: Win) => void }).late({ part: chain.findLast((x) => x.part.length)?.part ?? [], order: chain.find((x) => x.order.length)?.order ?? [], frame: chain.find((x) => x.frame)?.frame })
  }
  const aggs = sc.aggs!
  if (grouped && !cx.noGroupCheck) checkGrouping(q, sc, [...selectRefs], groupRefs, groupE.length > 0, from, cx)
  const lim = limits(q, parent, cx)
  if (q.distinct && q.order.length) for (const [i, o] of q.order.entries()) if (o.e.k === 'col' && !items.some((it) => norm(it.e?.raw ?? it.name) === norm(o.e.raw) || it.name.toLowerCase() === (o.e as { c: string }).c.toLowerCase())) throw new SqlError(3065, 'HY000', `Expression #${i + 1} of ORDER BY clause is not in SELECT list, references column '${cx.db}.${sc.srcs[locate(o.e, sc)?.[0] ?? 0]?.as}.${o.e.c}' which is not in SELECT list; this is incompatible with DISTINCT`)
  const inOrder = !!from.stages[0]?.path?.sorted && from.stages.length === 1
  const filesort = q.order.length > 0 && !(inOrder && !q.group.length) && from.stages[0]?.path?.type !== 'const'
  if (cx.plans) explainSelect(q, sc, from, cx, planId, planAt, kind, { filesort, temp: (q.group.length > 0 && !inOrder) || (q.distinct && !(from.stages.length === 1 && from.stages[0]!.path?.type === 'const')) || (wins.length > 0 && false), simple })
  const cols = items.map((it): OutCol => ({ name: it.name, type: it.type, from: it.from }))

  const run = (env: Env, atMost?: number): Val[][] => {
    const { limit, offset } = lim(env)
    const tr = cx.trace
    const enough = simple && !filesort && !having ? Math.min(limit === undefined ? Infinity : limit + offset, atMost === undefined ? Infinity : atMost + offset) : Infinity
    let envs = limit === 0 ? [] : from.run({ r: [], p: env.p }, tr ? Infinity : enough)
    if (grouped) envs = group(envs, env)
    if (having) {
      const kept = envs.map((e) => truth(having(e)) === true)
      if (tr) tr.push({ stage: 'having', title: 'Keep groups that pass HAVING', cols: cols.map((c) => c.name), rows: envs.slice(0, 60).map((e) => outF.map((f) => { try { return show(f(e)) } catch { return '…' } })), kept: kept.slice(0, 60), count: kept.filter(Boolean).length })
      envs = envs.filter((_, i) => kept[i])
    }
    if (wins.length) { for (const e of envs) e.win = []; let sorted: Env[] | undefined; wins.forEach((w, i) => { const o = windowed(w, envs, i); if (w.part.length || w.order.length) sorted = o }); if (sorted && !orderF.length) envs = sorted }
    for (const e of envs) e.out = outF.map((f) => f(e))
    const snap = (stage: string, title: string, list: Env[], kept?: boolean[]) => tr?.push({ stage, title, cols: cols.map((c) => c.name), rows: list.slice(0, 60).map((e) => e.out!.map(show)), kept: kept?.slice(0, 60), count: kept ? kept.filter(Boolean).length : list.length })
    snap('select', wins.length ? 'Work out the columns, including window functions' : 'Work out the columns you asked for', envs)
    if (q.distinct) { const seen = new Set<string>(); const kept = envs.map((e) => { const k = e.out!.map(keyOf).join('\u0001'); return !seen.has(k) && !!seen.add(k) }); snap('distinct', 'Drop repeated rows', envs, kept); envs = envs.filter((_, i) => kept[i]) }
    if (orderF.length) {
      if (filesort) { cx.stats.sort = true; const tagged = envs.map((e) => ({ e, k: orderF.map((o) => o.f(e)) })); tagged.sort((a, b) => sortBy(a.k, b.k, orderF)); envs = tagged.map((t) => t.e) }
      snap('order', 'Sort', envs)
    }
    if (limit !== undefined) { const kept = envs.map((_, i) => i >= offset && i < offset + limit); snap('limit', 'Cut to LIMIT', envs, kept); envs = envs.filter((_, i) => kept[i]) }
    if (compiled.envs) compiled.envs.rows = envs
    return envs.map((e) => e.out!)
  }
  const evalAgg = (a: AggSpec, rows: Env[]): Val => {
    if (a.star) return rows.length
    if (a.f === 'COUNT' && a.args.length > 1) return aggregate('COUNT', rows.map((e) => a.args.map((f) => f(e))).filter((v) => !v.includes(null)).map((v) => v.map(keyOf).join('\u0001')), true)
    if (a.f === 'JSON_ARRAYAGG') return rows.length ? new Js(rows.map((e) => scalarJson(a.args[0]!(e)))) : null
    if (a.f === 'JSON_OBJECTAGG') { const o: Record<string, Json> = {}; for (const e of rows) o[show(a.args[0]!(e))!] = scalarJson(a.args[1]!(e)); return rows.length ? new Js(o) : null }
    if (a.f === 'GROUP_CONCAT') {
      let list = rows.map((e) => ({ e, v: a.args.map((f) => f(e)) })).filter((x) => !x.v.includes(null))
      if (a.order.length) { const k = new Map(list.map((x) => [x, a.order.map((o) => o.f(x.e))])); list.sort((x, y) => sortBy(k.get(x)!, k.get(y)!, a.order)) }
      let s = list.map((x) => x.v.map(show).join(''))
      if (a.distinct) { if (!a.order.length) s.sort((x, y) => cmp(x, y)); const seen = new Set<string>(); s = s.filter((x) => !seen.has(fold(x)) && !!seen.add(fold(x))) }
      return s.length ? s.join(a.sep).slice(0, 1024) : null
    }
    const f = a.args[0]!
    const vals: Val[] = []
    for (const e of rows) { const v = f(e); if (v !== null) vals.push(v) }
    return aggregate(a.f, vals, a.distinct)
  }
  const group = (envs: Env[], env: Env): Env[] => {
    const make = (rows: Env[], roll?: number): Env => ({ r: rows[0]?.r ?? [], p: env.p, agg: aggs.map((a) => evalAgg(a, rows)), roll })
    if (!groupE.length) { if (cx.trace) traceGroups(cx, [envs], ['all rows'], sc.srcs); return [make(envs)] }
    const m = new Map<string, Env[]>()
    const keys = new Map<Env[], Val[]>()
    for (const e of envs) { const k = groupF.map((f) => f(e)), s = k.map(keyOf).join('\u0001'); const g = m.get(s); if (g) g.push(e); else { const n = [e]; m.set(s, n); keys.set(n, k) } }
    let groups = [...m.values()]
    if (cx.trace) traceGroups(cx, groups, groups.map((g) => keys.get(g)!.map((v) => show(v) ?? 'NULL').join(', ')), sc.srcs)
    if (!q.rollup) return groups.map((g) => make(g))
    groups = groups.sort((a, b) => sortBy(keys.get(a)!, keys.get(b)!, groupE.map(() => ({ desc: false }))))
    const out: Env[] = []
    const walk = (list: Env[][], depth: number) => {
      if (depth === groupE.length) { out.push(make(list[0]!)); return }
      let at = 0
      while (at < list.length) { const k = keyOf(keys.get(list[at]!)![depth]!); let to = at; while (to < list.length && keyOf(keys.get(list[to]!)![depth]!) === k) to++; walk(list.slice(at, to), depth + 1); at = to }
      out.push(make(list.flat(), depth))
    }
    if (groups.length) walk(groups, 0)
    return out
  }
  const correlated = !!sc.correlated
  void whereRefs
  const compiled: Compiled = { cols, run, correlated }
  return compiled
}
function traceGroups(cx: Ctx, groups: Env[][], names: string[], srcs: Src[]) {
  const all = groups.flat()
  traceRows(cx, 'group', names.length === 1 && names[0] === 'all rows' ? 'Treat all rows as one group' : 'Put rows into groups', srcs, all)
  const step = cx.trace!.at(-1)!
  step.groups = groups.flatMap((g, i) => g.map(() => i)).slice(0, 60)
  step.count = groups.length
  step.note = names.slice(0, 12).join(' | ')
}
function typeOf(e: Expr, sc: Scope): Type | undefined {
  if (e.k === 'fn') { if (e.f === 'COUNT') return { name: 'BIGINT' }; if (['MIN', 'MAX', 'COALESCE', 'IFNULL', 'LAG', 'LEAD'].includes(e.f) && e.args[0]?.k === 'col') { const l = locate(e.args[0], sc); return l && sc.srcs[l[0]]!.cols[l[1]]!.type } if (['CONCAT', 'UPPER', 'LOWER', 'GROUP_CONCAT', 'SUBSTRING', 'LEFT', 'DATE_FORMAT', 'MONTHNAME', 'DAYNAME'].includes(e.f)) return { name: 'VARCHAR', a: 255 } }
  if (e.k === 'lit' && typeof e.v === 'string') return { name: 'VARCHAR', a: Math.max(1, e.v.length) }
  if (e.k === 'bin' || (e.k === 'fn' && ['SUM', 'AVG', 'ROUND'].includes(e.f))) { const b = scaleOf(e, sc); if (b) return { name: 'DECIMAL', a: Math.min(65, b + 26), b } }
  return undefined
}
const aliasTarget = (e: Expr & { k: 'col' }, q: Select): Expr => (e.t ? e : q.items.find((i) => i.as?.toLowerCase() === e.c.toLowerCase())?.e ?? e)
function hasAggE(x: unknown): boolean {
  if (!x || typeof x !== 'object') return false
  if (Array.isArray(x)) return x.some(hasAggE)
  const e = x as Expr
  if ((e as { k: string }).k === 'select' || (e as { k: string }).k === 'setop' || (e as { k: string }).k === 'with') return false
  if (e.k === 'fn' && AGGS.has(e.f) && e.over === undefined) return true
  return Object.values(x).some(hasAggE)
}
const hasAgg = (q: Select) => hasAggE(q.items.map((i) => i.e)) || hasAggE(q.having) || hasAggE(q.order)
function hasWinE(x: unknown): boolean { if (!x || typeof x !== 'object') return false; if (Array.isArray(x)) return x.some(hasWinE); const e = x as Expr; if ((e as { k: string }).k === 'select') return false; return (e.k === 'fn' && e.over !== undefined) || Object.values(x).some(hasWinE) }
const hasWin = (q: Select) => hasWinE(q.items.map((i) => i.e)) || hasWinE(q.order)

/** ONLY_FULL_GROUP_BY: every plain column must be decided by the grouping columns. */
function checkGrouping(q: Select, sc: Scope, refs: RefUse[], groupRefs: RefUse[], explicit: boolean, from: FromPlan, cx: Ctx) {
  const fixed = new Set(q.group.some((g) => g.k !== 'col' && g.k !== 'lit') ? groupRefs.filter((r) => q.group.some((g) => g.k === 'col' && norm(g.raw) === norm(r.raw))).map((r) => `${r.src}.${r.col}`) : groupRefs.map((r) => `${r.src}.${r.col}`))
  const eqs: [string | undefined, string | undefined][] = []
  const conds = [...conjuncts(q.where), ...from.stages.flatMap((s) => s.onE)]
  for (const e of conds) if (e.k === 'bin' && e.op === '=') { const id = (x: Expr) => { if (x.k !== 'col') return undefined; const l = locate(x, sc); return l && l.join('.') }; const a = id(e.a), b = id(e.b); if (a && b) eqs.push([a, b]); else if (a && e.b.k === 'lit') fixed.add(a); else if (b && e.a.k === 'lit') fixed.add(b) }
  for (let grew = true; grew; ) {
    grew = false
    const add = (k: string) => { if (!fixed.has(k)) { fixed.add(k); grew = true } }
    for (const [a, b] of eqs) { if (fixed.has(a!)) add(b!); if (fixed.has(b!)) add(a!) }
    sc.srcs.forEach((s, i) => { const t = s.table; if (t?.indexes.some((x) => x.unique && x.at.every((c) => fixed.has(`${i}.${c}`) && (t.cols[c]!.notNull)))) s.cols.forEach((_, c) => add(`${i}.${c}`)) })
  }
  const bad = refs.find((r) => !fixed.has(`${r.src}.${r.col}`) && !(sc.srcs[r.src]!.load && explicit && false))
  if (!bad) return
  const s = sc.srcs[bad.src]!, name = `${s.table ? cx.db + '.' : ''}${s.as}.${s.cols[bad.col]!.name}`
  if (!explicit) throw new SqlError(1140, '42000', `In aggregated query without GROUP BY, expression #${bad.item} of SELECT list contains nonaggregated column '${name}'; this is incompatible with sql_mode=only_full_group_by`)
  throw new SqlError(1055, '42000', `Expression #${bad.item} of SELECT list is not in GROUP BY clause and contains nonaggregated column '${name}' which is not functionally dependent on columns in GROUP BY clause; this is incompatible with sql_mode=only_full_group_by`)
}

/** Fills in one window function and returns the rows in the order the window sorted them, which is how MySQL hands them back. */
function windowed(w: WinSpec, envs: Env[], at: number): Env[] {
  const parts = new Map<string, { e: Env; k: Val[] }[]>(), heads = new Map<string, Val[]>()
  for (const e of envs) { const pv = w.part.map((f) => f(e)), k = pv.map(keyOf).join('\u0001'); if (!heads.has(k)) heads.set(k, pv); const x = { e, k: w.order.map((o) => o.f(e)) }; const p = parts.get(k); if (p) p.push(x); else parts.set(k, [x]) }
  for (const p of parts.values()) {
    if (w.order.length) p.sort((a, b) => sortBy(a.k, b.k, w.order))
    const n = p.length, same = (a: number, b: number) => !w.order.length || sortBy(p[a]!.k, p[b]!.k, w.order) === 0
    const firstPeer: number[] = [], lastPeer: number[] = []
    for (let i = 0; i < n; i++) firstPeer[i] = i && same(i, i - 1) ? firstPeer[i - 1]! : i
    for (let i = n - 1; i >= 0; i--) lastPeer[i] = i < n - 1 && same(i, i + 1) ? lastPeer[i + 1]! : i
    let dense = 0
    for (let i = 0; i < n; i++) {
      const { e } = p[i]!
      if (firstPeer[i] === i) dense++
      const arg = (j: number, a = 0) => w.args[a]!(p[j]!.e)
      const fr = w.w.frame
      const bound = (b: { k: string; n?: number }, end: boolean) => b.k === 'up' ? 0 : b.k === 'uf' ? n - 1 : b.k === 'cur' ? (fr!.unit === 'ROWS' ? i : end ? lastPeer[i]! : firstPeer[i]!) : b.k === 'p' ? i - b.n! : i + b.n!
      let lo = 0, hi = w.order.length ? lastPeer[i]! : n - 1
      if (fr) {
        if (fr.unit === 'RANGE' && (fr.from.n !== undefined || fr.to.n !== undefined)) { const v = toNum(p[i]!.k[0]!), sg = w.order[0]!.desc ? -1 : 1; const d = p.map((x) => (toNum(x.k[0]!) - v) * sg); const a = fr.from.k === 'up' ? -Infinity : fr.from.k === 'cur' ? 0 : fr.from.k === 'p' ? -fr.from.n! : fr.from.n!, b = fr.to.k === 'uf' ? Infinity : fr.to.k === 'cur' ? 0 : fr.to.k === 'p' ? -fr.to.n! : fr.to.n!; lo = d.findIndex((x) => x >= a); hi = d.findLastIndex((x) => x <= b); if (lo < 0) lo = n }
        else { lo = Math.max(0, bound(fr.from, false)); hi = Math.min(n - 1, bound(fr.to, true)) }
      }
      let v: Val = null
      switch (w.f) {
        case 'ROW_NUMBER': v = i + 1; break
        case 'RANK': v = firstPeer[i]! + 1; break
        case 'DENSE_RANK': v = dense; break
        case 'PERCENT_RANK': v = new Flt(n === 1 ? 0 : firstPeer[i]! / (n - 1)); break
        case 'CUME_DIST': v = new Flt((lastPeer[i]! + 1) / n); break
        case 'NTILE': { const k = toNum(w.args[0]!(e)), big = n % k, size = Math.floor(n / k); v = i < big * (size + 1) ? Math.floor(i / (size + 1)) + 1 : big + Math.floor((i - big * (size + 1)) / Math.max(1, size)) + 1; break }
        case 'LAG': case 'LEAD': { const off = w.args[1] ? toNum(w.args[1](e)) : 1, j = w.f === 'LAG' ? i - off : i + off; v = j >= 0 && j < n ? arg(j) : w.args[2] ? w.args[2](e) : null; break }
        case 'FIRST_VALUE': v = lo <= hi ? arg(lo) : null; break
        case 'LAST_VALUE': v = lo <= hi ? arg(hi) : null; break
        case 'NTH_VALUE': { const k = lo + toNum(w.args[1]!(e)) - 1; v = k <= hi ? arg(k) : null; break }
        default: { const vals: Val[] = []; for (let j = lo; j <= hi; j++) { if (w.star) vals.push(1); else { const x = arg(j); if (x !== null) vals.push(x) } } v = aggregate(w.f, vals, w.distinct) }
      }
      e.win![at] = v
    }
  }
  return [...parts].sort((a, b) => sortBy(heads.get(a[0])!, heads.get(b[0])!, w.part.map(() => ({ desc: false })))).flatMap(([, p]) => p.map((x) => x.e))
}

const KEYLEN: Record<string, number> = { INT: 4, BIGINT: 8, SMALLINT: 2, TINYINT: 1, MEDIUMINT: 3, DATE: 3, DATETIME: 5, TIMESTAMP: 4, TIME: 3, YEAR: 1, DOUBLE: 8, FLOAT: 4, ENUM: 1 }
function explainSelect(q: Select, sc: Scope, from: FromPlan, cx: Ctx, id: number, at: number, kind: string, x: { filesort: boolean; temp: boolean; simple: boolean }) {
  const rows: PlanRow[] = []
  const base = { possible: null, key: null, keyLen: null, ref: null }
  if (!from.stages.length) rows.push({ id, select: kind, table: null, type: null, ...base, rows: null, filtered: null, extra: 'No tables used' })
  from.stages.forEach((s, i) => {
    const t = s.src.table, p = s.path
    const extra: string[] = []
    if (!t || !p) { rows.push({ id, select: kind, table: s.src.label ?? s.src.as, type: 'ALL', ...base, rows: s.src.load && !sc.correlated ? tryCount(s.src) : null, filtered: 100, extra: s.afterE.length ? 'Using where' : '' }); return }
    const keyParts = p.type === 'index' ? p.index!.at.length : p.eq.length + (p.lo || p.hi || p.points ? 1 : 0)
    const len = p.index?.at.slice(0, keyParts).reduce((n, c) => { const col = t.cols[c]!; const b = KEYLEN[col.type.name] ?? (col.type.name === 'DECIMAL' ? Math.ceil((col.type.a ?? 10) / 2) : (col.type.a ?? 255) * 4 + (col.type.name === 'CHAR' ? 0 : 2)); return n + b + (col.notNull ? 0 : 1) }, 0)
    const conds = [...s.afterE, ...(s.type === 'INNER' ? s.onE : s.type === 'LEFT' ? s.onE : [])]
    const rest = conds.filter((e) => !p.used.has(e))
    const needed = (sc as Scope & { need?: Map<number, Set<number>> }).need?.get(i)
    const covering = !!p.index && !!needed && p.index !== t.clustered && [...needed].every((c) => p.index!.at.includes(c) || !!t.clustered?.at.includes(c))
    if (p.type === 'range' && !covering && p.index !== t.clustered) { extra.push('Using index condition'); if (rest.length) extra.push('Using where') }
    else if (rest.length || (p.type === 'range') || (['ALL', 'index'].includes(p.type) && conds.length)) extra.push('Using where')
    if (p.sorted === 'desc') extra.push('Backward index scan')
    if (covering) extra.push('Using index')
    if (p.merge) extra.unshift(`Using union(${p.merge.map((m) => m.index.name).join(',')})`)
    if (i === 0 && x.temp) extra.push('Using temporary')
    if (i === 0 && x.filesort) extra.push('Using filesort')
    if (s.hash && i > 0) extra.push('Using join buffer (hash join)')
    const sel = rest.reduce((n, e) => n * (e.k === 'bin' && e.op === '=' ? 0.1 : 0.3333), 1)
    const limited = p.type === 'index' && x.simple && q.limit?.k === 'lit' ? Number(q.limit.v) + (q.offset?.k === 'lit' ? Number(q.offset.v) : 0) : Infinity
    const name = p.type === 'ref_null' ? 'ref' : p.type
    rows.push({ id, select: kind, table: s.src.as, type: name, possible: p.possible.length ? p.possible.map((k) => k.name).join(',') : null, key: p.merge ? p.merge.map((m) => m.index.name).join(',') : p.index?.name ?? null, keyLen: p.index ? String(len) : null, ref: ['ref', 'eq_ref', 'const', 'ref_null'].includes(p.type) ? p.ref.join(',') : null, rows: Math.min(Math.max(1, p.est), limited), filtered: Math.round(Math.max(0.01, sel) * 10000) / 100, extra: extra.join('; ') })
  })
  cx.plans!.splice(at, 0, ...rows)
}
function tryCount(s: Src) { try { return s.load!(EMPTY).length } catch { return null } }
export { toJson }
