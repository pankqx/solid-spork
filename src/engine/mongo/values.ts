// BSON values. Plain JS covers most of them; the rest have small classes.
import { tooSlow } from '../regex'
export class ObjectId {
  static n = 0
  constructor(public hex: string = ObjectId.make()) { if (!/^[0-9a-f]{24}$/i.test(hex)) throw new MongoError('BSONError', 'input must be a 24 character hex string, 12 byte Uint8Array, or an integer') }
  static make() { return Math.floor(Date.now() / 1000).toString(16).padStart(8, '0') + 'ba0f1e2d3c' + (++ObjectId.n).toString(16).padStart(6, '0') }
  toString() { return this.hex }
  getTimestamp() { return new Date(parseInt(this.hex.slice(0, 8), 16) * 1000) }
}
export class Decimal { constructor(public text: string) {} toString() { return this.text } }
export type Doc = { [k: string]: any }
export class MongoError extends Error { constructor(public type: string, message: string, public code?: number) { super(message) } }

export const isDoc = (v: any): v is Doc => !!v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype
export const num = (v: any): number => (v instanceof Decimal ? Number(v.text) : v)
export const isNum = (v: any) => typeof v === 'number' || v instanceof Decimal

/** Different types never mix in a comparison: each has its own place in the order. */
export function rank(v: any): number {
  if (v === undefined || v === null) return 2
  if (isNum(v)) return 3
  if (typeof v === 'string') return 4
  if (Array.isArray(v)) return 6
  if (v instanceof ObjectId) return 8
  if (typeof v === 'boolean') return 9
  if (v instanceof Date) return 10
  if (v instanceof RegExp) return 12
  return 5
}
export function compare(a: any, b: any): number {
  const r = rank(a), s = rank(b)
  if (r !== s) return r - s
  switch (r) {
    case 2: return 0
    case 3: { const x = num(a), y = num(b); return x < y ? -1 : x > y ? 1 : 0 }
    case 4: return a < b ? -1 : a > b ? 1 : 0
    case 5: {
      const x = Object.entries(a), y = Object.entries(b)
      for (let i = 0; i < Math.min(x.length, y.length); i++) { const c = rank(x[i]![1]) - rank(y[i]![1]) || compare(x[i]![0], y[i]![0]) || compare(x[i]![1], y[i]![1]); if (c) return c }
      return x.length - y.length
    }
    case 6: { for (let i = 0; i < Math.min(a.length, b.length); i++) { const c = compare(a[i], b[i]); if (c) return c } return a.length - b.length }
    case 8: return a.hex < b.hex ? -1 : a.hex > b.hex ? 1 : 0
    case 9: return +a - +b
    case 10: return a.getTime() - b.getTime()
  }
  return String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0
}
export const equal = (a: any, b: any) => compare(a, b) === 0
export const keyOf = (v: any): string => {
  if (v === undefined || v === null) return '~'
  if (isNum(v)) return 'n' + num(v)
  if (typeof v === 'string') return 's' + v
  if (Array.isArray(v)) return '[' + v.map(keyOf).join(',') + ']'
  if (v instanceof ObjectId) return 'o' + v.hex
  if (v instanceof Date) return 'd' + v.getTime()
  if (typeof v === 'boolean') return 'b' + v
  if (v instanceof RegExp) return 'r' + v
  return '{' + Object.entries(v).map(([k, x]) => k + ':' + keyOf(x)).join(',') + '}'
}
export function clone<T>(v: T): T {
  if (Array.isArray(v)) return v.map(clone) as T
  if (isDoc(v)) { const o: Doc = {}; for (const k of Object.keys(v)) o[k] = clone(v[k]); return o as T }
  if (v instanceof Date) return new Date(v.getTime()) as T
  return v
}
export function typeName(v: any): string {
  if (v === undefined) return 'missing'
  if (v === null) return 'null'
  if (typeof v === 'number') return Number.isInteger(v) && Math.abs(v) < 2147483648 ? 'int' : Number.isInteger(v) && Math.abs(v) < 2 ** 53 && !Object.is(v, -0) ? 'long' : 'double'
  if (v instanceof Decimal) return 'decimal'
  if (typeof v === 'string') return 'string'
  if (typeof v === 'boolean') return 'bool'
  if (Array.isArray(v)) return 'array'
  if (v instanceof ObjectId) return 'objectId'
  if (v instanceof Date) return 'date'
  if (v instanceof RegExp) return 'regex'
  return 'object'
}
export const TYPE_CODES: Record<number, string> = { 1: 'double', 2: 'string', 3: 'object', 4: 'array', 7: 'objectId', 8: 'bool', 9: 'date', 10: 'null', 11: 'regex', 16: 'int', 18: 'long', 19: 'decimal' }
export const isType = (v: any, t: string | number): boolean => { const n = typeof t === 'number' ? TYPE_CODES[t] : t, a = typeName(v); return n === 'number' ? ['int', 'long', 'double', 'decimal'].includes(a) : a === n || (n === 'double' && a === 'int' && false) }

/** Print a value the way mongosh does. */
export function show(v: any, indent = 0, width = 78): string {
  if (v === undefined) return 'undefined'
  if (v === null) return 'null'
  if (typeof v === 'string') return v.includes("'") && !v.includes('"') ? `"${v}"` : `'${v.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n')}'`
  if (typeof v === 'number' || typeof v === 'boolean') return Object.is(v, -0) ? '-0' : String(v)
  if (v instanceof ObjectId) return `ObjectId('${v.hex}')`
  if (v instanceof Decimal) return `Decimal128('${v.text}')`
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? 'Invalid Date' : `ISODate('${v.toISOString()}')`
  if (v instanceof RegExp) return String(v)
  if (typeof v === 'function') return '[Function]'
  const list = Array.isArray(v)
  const parts = list ? v.map((x) => show(x, indent + 2, width)) : Object.keys(v).map((k) => (/^[A-Za-z_$][\w$]*$/.test(k) ? k : `'${k}'`) + ': ' + show(v[k], indent + 2, width))
  if (!parts.length) return list ? '[]' : '{}'
  const flat = parts.join(', ')
  if (!flat.includes('\n') && flat.length + indent < width - 4 && !(list && v.some((x: any) => isDoc(x)) && v.length > 1)) return list ? `[ ${flat} ]` : `{ ${flat} }`
  const pad = ' '.repeat(indent + 2)
  return (list ? '[' : '{') + '\n' + parts.map((p) => pad + p).join(',\n') + '\n' + ' '.repeat(indent) + (list ? ']' : '}')
}

// ---- paths such as "address.city" or "items.0.name" ----
/** Every value a path can reach, looking inside arrays on the way. */
export function reach(v: any, path: string[], i = 0): any[] {
  if (i === path.length) return [v]
  const k = path[i]!
  if (Array.isArray(v)) {
    const out: any[] = []
    if (/^\d+$/.test(k) && +k < v.length) out.push(...reach(v[+k], path, i + 1))
    for (const x of v) if (isDoc(x)) out.push(...reach(x, path, i))
    return out
  }
  if (isDoc(v)) return k in v ? reach(v[k], path, i + 1) : [undefined]
  return [undefined]
}
/** The value of "$a.b" in an aggregation: arrays give arrays. */
export function getPath(v: any, path: string[], i = 0): any {
  if (i === path.length) return v
  if (Array.isArray(v)) return v.map((x) => getPath(x, path, i)).filter((x) => x !== undefined)
  return isDoc(v) ? getPath(v[path[i]!], path, i + 1) : undefined
}
export function setPath(o: any, path: string[], v: any): void {
  let at: any = o
  path.forEach((k, i) => {
    const last = i === path.length - 1
    if (Array.isArray(at)) { if (!/^\d+$/.test(k)) throw new MongoError('MongoServerError', `Cannot create field '${k}' in element {${path[i - 1]}: ${show(at)}}`, 28); while (at.length < +k) at.push(null) }
    else if (!isDoc(at)) throw new MongoError('MongoServerError', `Cannot create field '${k}' in element {${path[i - 1]}: ${show(at)}}`, 28)
    const box = at as any
    if (last) box[k] = v
    else { if (box[k] === undefined) box[k] = {}; at = box[k] }
  })
}
export function unsetPath(o: any, path: string[]): void {
  let at: any = o
  for (const k of path.slice(0, -1)) { at = at?.[k]; if (at === undefined || at === null || typeof at !== 'object') return }
  const k = path.at(-1)!
  if (Array.isArray(at)) { if (+k < at.length) at[+k] = null } else delete at[k]
}

/** Every regular expression goes through here, so that one bad pattern cannot freeze the page. */
export function regExp(src: string, flags = ''): RegExp {
  if (tooSlow(String(src))) throw new MongoError('MongoServerError', 'Executor error during find command :: caused by :: Regular expression is too complex: it repeats a group that already repeats', 51091)
  return new RegExp(src, flags)
}
