// Values as MySQL sees them. Whole numbers are plain JS numbers; everything JS would get wrong has its own class.
export class Dec {
  /** Division keeps extra digits behind the ones it shows, so 10/3*3 is 10.0000 and not 9.9999. */
  hi?: Dec
  constructor(public n: bigint, public s: number) {}
  static of(text: string): Dec {
    const m = /^\s*([+-]?)(\d*)\.?(\d*)/.exec(text)!
    const digits = (m[2] || '0') + m[3]
    return new Dec(BigInt(digits) * (m[1] === '-' ? -1n : 1n), m[3]!.length)
  }
  /** Change the number of decimals, rounding halves away from zero like MySQL does for DECIMAL. */
  round(scale: number, truncate = false): Dec {
    if (this.hi) return this.hi.round(scale, truncate)
    if (scale >= this.s) return new Dec(this.n * 10n ** BigInt(scale - this.s), scale)
    const f = 10n ** BigInt(this.s - scale)
    let q = this.n / f
    const r = this.n % f
    if (!truncate && (r < 0n ? -r : r) * 2n >= f) q += this.n < 0n ? -1n : 1n
    return scale < 0 ? new Dec(q * 10n ** BigInt(-scale), 0) : new Dec(q, scale)
  }
  toString(): string {
    const neg = this.n < 0n
    let d = (neg ? -this.n : this.n).toString()
    if (this.s > 0) {
      d = d.padStart(this.s + 1, '0')
      d = d.slice(0, -this.s) + '.' + d.slice(-this.s)
    }
    return (neg ? '-' : '') + d
  }
  num(): number { return Number(this.toString()) }
}
/** A DOUBLE or FLOAT. */
export class Flt { constructor(public f: number) {} }
/** DATE, DATETIME or TIME. `t` is milliseconds in UTC (or milliseconds of the day for TIME). */
export class Tm {
  constructor(public k: 'date' | 'datetime' | 'time', public t: number) {}
  toString(): string {
    if (this.k === 'time') {
      const a = Math.abs(this.t) / 1000 | 0
      return (this.t < 0 ? '-' : '') + [a / 3600 | 0, (a / 60 | 0) % 60, a % 60].map((x) => String(x).padStart(2, '0')).join(':')
    }
    const iso = new Date(this.t).toISOString()
    return this.k === 'date' ? iso.slice(0, 10) : iso.slice(0, 10) + ' ' + iso.slice(11, 19)
  }
}
export type Json = null | boolean | number | string | Json[] | { [k: string]: Json }
export class Js { constructor(public v: Json) {} toString() { return jsonText(this.v) } }
export type Val = null | number | string | Dec | Flt | Tm | Js

/** MySQL prints JSON with a space after each colon and comma, and keeps object keys sorted by length, then by letters. */
export function jsonText(v: Json): string {
  if (Array.isArray(v)) return '[' + v.map(jsonText).join(', ') + ']'
  if (v && typeof v === 'object') return '{' + sortKeys(v).map((k) => JSON.stringify(k) + ': ' + jsonText(v[k]!)).join(', ') + '}'
  return JSON.stringify(v)
}
export const sortKeys = (o: object) => Object.keys(o).sort((a, b) => a.length - b.length || (a < b ? -1 : a > b ? 1 : 0))

export class SqlError extends Error {
  constructor(public code: number, public state: string, message: string) { super(message) }
}

const collator = new Intl.Collator('en', { sensitivity: 'base' })
/** The default collation, utf8mb4_0900_ai_ci, ignores case and accents. */
export const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

export function show(v: Val): string | null {
  if (v === null) return null
  if (v instanceof Flt) return showFloat(v.f)
  return String(v)
}
function showFloat(f: number): string {
  if (f === 0) return '0'
  const a = Math.abs(f)
  if (a >= 1e15 || a < 1e-15) return f.toExponential().replace('e+', 'e')
  return String(f)
}
export function toNum(v: Val): number {
  if (v === null) return NaN
  if (typeof v === 'number') return v
  if (typeof v === 'string') { const m = /^\s*[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(v); return m ? Number(m[0]) : 0 }
  if (v instanceof Dec) return v.num()
  if (v instanceof Flt) return v.f
  if (v instanceof Tm) return Number(v.toString().replace(/\D/g, ''))
  return typeof v.v === 'number' ? v.v : typeof v.v === 'boolean' ? +v.v : typeof v.v === 'string' ? toNum(v.v) : 0
}
export function toDec(v: Val): Dec {
  if (v instanceof Dec) return v
  if (typeof v === 'number') return new Dec(BigInt(Math.trunc(v)), 0)
  const n = toNum(v)
  return Dec.of(Math.abs(n) < 1e-6 || Math.abs(n) >= 1e21 ? n.toFixed(10) : String(n))
}
export const isExact = (v: Val): v is number | Dec => typeof v === 'number' || v instanceof Dec
/** True, false or null (unknown): SQL has three truth values. */
export function truth(v: Val): boolean | null { return v === null ? null : toNum(v) !== 0 }
export const bool = (b: boolean | null): Val => (b === null ? null : b ? 1 : 0)

export function parseTime(text: string): Tm | null {
  let m = /^\s*(\d{4}|\d{2})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T ](\d{1,2}):(\d{1,2})(?::(\d{1,2})(?:\.\d+)?)?)?\s*$/.exec(text)
  if (!m && /^\d{8}$/.test(text)) m = [text, text.slice(0, 4), text.slice(4, 6), text.slice(6)] as unknown as RegExpExecArray
  if (!m) return null
  let y = +m[1]!
  if (m[1]!.length === 2) y += y < 70 ? 2000 : 1900
  const t = Date.UTC(y, +m[2]! - 1, +m[3]!, +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0))
  const d = new Date(t)
  if (d.getUTCMonth() !== +m[2]! - 1 || d.getUTCDate() !== +m[3]! || +(m[4] ?? 0) > 23 || +(m[5] ?? 0) > 59) return null
  return new Tm(m[4] === undefined ? 'date' : 'datetime', t)
}
export function parseClock(text: string): Tm | null {
  const m = /^\s*(-?)(\d{1,3}):(\d{1,2})(?::(\d{1,2}))?\s*$/.exec(text)
  return m ? new Tm('time', (m[1] ? -1 : 1) * ((+m[2]! * 60 + +m[3]!) * 60 + +(m[4] ?? 0)) * 1000) : null
}
export const toTm = (v: Val): Tm | null => v instanceof Tm ? v : v === null || v instanceof Js ? null : parseTime(String(show(v)))

/** Compare two values that are not NULL. */
export function cmp(a: Val, b: Val): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b
  if (typeof a === 'string' && typeof b === 'string') return collator.compare(a, b)
  if (a instanceof Tm || b instanceof Tm) {
    const clock = (a instanceof Tm && a.k === 'time') || (b instanceof Tm && b.k === 'time')
    const conv = (v: Val) => v instanceof Tm ? v : clock ? parseClock(String(v)) : toTm(v)
    const x = conv(a), y = conv(b)
    if (x && y) return x.t - y.t
    return toNum(a) - toNum(b)
  }
  if (isExact(a) && isExact(b)) {
    const x = toDec(a), y = toDec(b), s = Math.max(x.s, y.s)
    const p = x.hi ?? x, q = y.hi ?? y, h = Math.max(s, p.s, q.s)
    const d = p.round(h).n - q.round(h).n
    return d < 0n ? -1 : d > 0n ? 1 : 0
  }
  if (a instanceof Js || b instanceof Js) {
    const x = a instanceof Js ? a.v : scalarJson(a), y = b instanceof Js ? b.v : scalarJson(b)
    if (typeof x === 'number' && typeof y === 'number') return x - y
    const s = jsonText(x), t = jsonText(y)
    return s < t ? -1 : s > t ? 1 : 0
  }
  const x = toNum(a), y = toNum(b)
  return x < y ? -1 : x > y ? 1 : 0
}
export function scalarJson(v: Val): Json {
  if (v === null || typeof v === 'number' || typeof v === 'string') return v
  if (v instanceof Dec || v instanceof Flt) return toNum(v)
  return v instanceof Js ? v.v : v.k === 'datetime' ? v.toString() + '.000000' : v.toString()
}
/** Sort order: NULL comes first. */
export const order = (a: Val, b: Val) => a === null ? (b === null ? 0 : -1) : b === null ? 1 : cmp(a, b)
/** Equal values give equal keys, so rows can be grouped and matched with a Map. */
export function keyOf(v: Val): string {
  if (v === null) return '~'
  if (typeof v === 'string') return 's' + fold(v)
  if (typeof v === 'number') return 'n' + v
  if (v instanceof Dec) { let t = v.toString(); if (v.s) t = t.replace(/\.?0+$/, ''); return 'n' + t }
  if (v instanceof Flt) return 'n' + v.f
  if (v instanceof Tm) return 't' + v.t
  return 'j' + jsonText(v.v)
}

export function arith(op: string, a: Val, b: Val): Val {
  if (a === null || b === null) return null
  if (isExact(a) && isExact(b)) {
    if (typeof a === 'number' && typeof b === 'number') {
      if (op === '+') return a + b
      if (op === '-') return a - b
      if (op === '*') return a * b
      if (op === '%') return b === 0 ? null : a % b
      if (op === 'DIV') return b === 0 ? null : Math.trunc(a / b)
    }
    const x = toDec(a), y = toDec(b), s = Math.max(x.s, y.s)
    if ('+-*'.includes(op)) {
      const p = x.hi ?? x, q = y.hi ?? y, h = Math.max(p.s, q.s)
      const full = op === '*' ? new Dec(p.n * q.n, p.s + q.s) : new Dec(op === '+' ? p.round(h).n + q.round(h).n : p.round(h).n - q.round(h).n, h)
      if (!x.hi && !y.hi) return full
      const shown = full.round(op === '*' ? x.s + y.s : s)
      shown.hi = full
      return shown
    }
    if (y.n === 0n) return null
    if (op === '/') return divide(x, y, x.s + 4)
    if (op === '%') return new Dec(x.round(s).n % y.round(s).n, s)
    return Number(x.round(s).n / y.round(s).n)
  }
  const x = toNum(a), y = toNum(b)
  if (op === '+') return new Flt(x + y)
  if (op === '-') return new Flt(x - y)
  if (op === '*') return new Flt(x * y)
  if (y === 0) return null
  if (op === '/') return new Flt(x / y)
  if (op === '%') return new Flt(x % y)
  return Math.trunc(x / y)
}
export function divide(x: Dec, y: Dec, scale: number): Dec {
  x = x.hi ?? x; y = y.hi ?? y
  // MySQL works out decimals in blocks of nine digits.
  const digits = Math.max(Math.ceil(scale / 9) * 9, x.s)
  const hi = new Dec((x.n * 10n ** BigInt(digits + y.s - Math.min(x.s, digits + y.s))) / y.n / (x.s > digits + y.s ? 10n ** BigInt(x.s - digits - y.s) : 1n), digits)
  const out = hi.round(scale)
  out.hi = hi
  return out
}
