// Aggregation expressions: everything that can stand where a value is expected in a pipeline.
import { dateFormat } from '../sql/funcs'
import { clone, compare, Decimal, type Doc, equal, getPath, isDoc, isNum, keyOf, MongoError, num, ObjectId, show, typeName, regExp } from './values'

export type Vars = { [k: string]: any }
const nil = (v: any) => v === null || v === undefined
const fail = (m: string, code = 16554) => new MongoError('MongoServerError', m, code)
const need = (op: string, v: any, ok: boolean, what: string) => { if (!ok) throw fail(`${op} only supports ${what}, not ${typeName(v)}`) }
const truthy = (v: any) => !(v === false || nil(v) || v === 0)

export function evaluate(e: any, doc: Doc, vars: Vars = {}): any {
  if (typeof e === 'string') {
    if (!e.startsWith('$')) return e
    if (e.startsWith('$$')) {
      const [name, ...rest] = e.slice(2).split('.')
      if (name === 'REMOVE') return undefined
      const base = name === 'ROOT' || name === 'CURRENT' ? (vars.ROOT ?? doc) : name === 'NOW' ? new Date() : name! in vars ? vars[name!] : (() => { throw fail(`Use of undefined variable: ${name}`, 17276) })()
      return rest.length ? getPath(base, rest) : base
    }
    return getPath(doc, e.slice(1).split('.'))
  }
  if (Array.isArray(e)) return e.map((x) => evaluate(x, doc, vars) ?? null)
  if (!isDoc(e)) return e
  const keys = Object.keys(e)
  if (keys.length && keys[0]!.startsWith('$')) {
    if (keys.length > 1) throw fail(`an expression specification must contain exactly one field, the name of the expression. Found ${keys.length} fields in { ${keys.join(', ')} }`, 15983)
    return operate(keys[0]!, e[keys[0]!], doc, vars)
  }
  const out: Doc = {}
  for (const k of keys) { const v = evaluate(e[k], doc, vars); if (v !== undefined) out[k] = v }
  return out
}
const DAY = 86400000
const UNIT: Record<string, number> = { millisecond: 1, second: 1000, minute: 60000, hour: 3600000, day: DAY, week: 7 * DAY }
export function dateAdd(d: Date, unit: string, n: number): Date {
  if (UNIT[unit]) return new Date(d.getTime() + n * UNIT[unit]!)
  const m = n * ({ month: 1, quarter: 3, year: 12 }[unit] ?? 0), x = new Date(d), day = x.getUTCDate()
  x.setUTCDate(1); x.setUTCMonth(x.getUTCMonth() + m); x.setUTCDate(Math.min(day, new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0)).getUTCDate()))
  return x
}
function trunc(d: Date, unit: string): Date { const y = d.getUTCFullYear(), m = d.getUTCMonth(); if (unit === 'year') return new Date(Date.UTC(y, 0)); if (unit === 'quarter') return new Date(Date.UTC(y, m - (m % 3))); if (unit === 'month') return new Date(Date.UTC(y, m)); if (unit === 'week') return new Date(Math.floor(d.getTime() / DAY) * DAY - d.getUTCDay() * DAY); return new Date(Math.floor(d.getTime() / UNIT[unit]!) * UNIT[unit]!) }

function operate(op: string, arg: any, doc: Doc, vars: Vars): any {
  const ev = (x: any) => evaluate(x, doc, vars)
  const list = (): any[] => (Array.isArray(arg) ? arg.map(ev) : [ev(arg)])
  const one = () => { const v = ev(arg); return Array.isArray(arg) && arg.length === 1 ? v[0] : v }
  const math = (f: (...n: number[]) => number) => { const a = list(); if (a.some(nil)) return null; for (const x of a) if (!isNum(x)) throw fail(`${op} only supports numeric types, not ${typeName(x)}`); return f(...a.map(num)) }
  const cmp = (f: (c: number) => boolean) => { const [a, b] = list(); return f(compare(a, b)) }
  const date = (f: (d: Date) => any) => { const v = isDoc(arg) && 'date' in arg ? ev(arg.date) : one(); if (nil(v)) return null; const d = v instanceof ObjectId ? v.getTimestamp() : v; if (!(d instanceof Date)) throw fail(`can't convert from BSON type ${typeName(v)} to Date`, 16006); return f(d) }
  const str = (v: any) => (v instanceof Date ? v.toISOString() : String(v))
  switch (op) {
    case '$literal': return arg
    case '$add': { const a = list(); if (a.some(nil)) return null; const d = a.find((x) => x instanceof Date); if (d) return new Date(a.reduce((s: number, x) => s + (x instanceof Date ? x.getTime() : num(x)), 0)); for (const x of a) if (!isNum(x)) throw fail(`$add only supports numeric or date types, not ${typeName(x)}`); return a.reduce((s, x) => s + num(x), 0) }
    case '$subtract': { const [a, b] = list(); if (nil(a) || nil(b)) return null; if (a instanceof Date) return b instanceof Date ? a.getTime() - b.getTime() : new Date(a.getTime() - num(b)); if (!isNum(a) || !isNum(b)) throw fail(`can't $subtract ${typeName(b)} from ${typeName(a)}`, 14); return num(a) - num(b) }
    case '$multiply': return math((...n) => n.reduce((a, b) => a * b, 1))
    case '$divide': return math((a, b) => { if (b === 0) throw fail("can't $divide by zero", 2); return a! / b! })
    case '$mod': return math((a, b) => { if (b === 0) throw fail("can't $mod by zero", 16610); return a! % b! })
    case '$abs': return math(Math.abs); case '$ceil': return math(Math.ceil); case '$floor': return math(Math.floor); case '$sqrt': return math(Math.sqrt); case '$pow': return math(Math.pow); case '$exp': return math(Math.exp); case '$ln': return math(Math.log); case '$log10': return math(Math.log10)
    case '$trunc': return math((a, p = 0) => Math.trunc(a! * 10 ** p) / 10 ** p)
    case '$round': return math((a, p = 0) => { const m = 10 ** p, x = a! * m, f = Math.floor(x), diff = x - f; const near = Math.abs(diff - 0.5) < 1e-9 ? (p === 0 ? (f % 2 === 0 ? f : f + 1) : Math.round(x)) : Math.round(x); return near / m })
    case '$sum': case '$avg': case '$min': case '$max': case '$stdDevPop': case '$stdDevSamp': { let a = list(); if (a.length === 1 && Array.isArray(a[0])) a = a[0]; return accumulate(op, a) }
    case '$cmp': { const [a, b] = list(); return Math.sign(compare(a, b)) }
    case '$eq': return cmp((c) => c === 0); case '$ne': return cmp((c) => c !== 0); case '$gt': return cmp((c) => c > 0); case '$gte': return cmp((c) => c >= 0); case '$lt': return cmp((c) => c < 0); case '$lte': return cmp((c) => c <= 0)
    case '$and': return (Array.isArray(arg) ? arg : [arg]).every((x) => truthy(ev(x))); case '$or': return (Array.isArray(arg) ? arg : [arg]).some((x) => truthy(ev(x))); case '$not': return !truthy(one())
    case '$cond': { const [i, t, f] = Array.isArray(arg) ? arg : [arg.if, arg.then, arg.else]; return truthy(ev(i)) ? ev(t) : ev(f) }
    case '$ifNull': { for (const x of arg) { const v = ev(x); if (!nil(v)) return v } return ev(arg.at(-1)) }
    case '$switch': { for (const b of arg.branches) if (truthy(ev(b.case))) return ev(b.then); if (!('default' in arg)) throw fail('$switch could not find a matching branch for an input, and no default was specified.', 40066); return ev(arg.default) }
    case '$concat': { const a = list(); if (a.some(nil)) return null; for (const x of a) need(op, x, typeof x === 'string', 'strings'); return a.join('') }
    case '$toUpper': return (one() ?? '').toString().toUpperCase(); case '$toLower': return (one() ?? '').toString().toLowerCase()
    case '$strLenCP': { const v = one(); if (typeof v !== 'string') throw fail(`$strLenCP requires a string argument, found: ${typeName(v)}`, 34471); return [...v].length }
    case '$substr': case '$substrCP': case '$substrBytes': { const [s, a, n] = list(); const c = [...String(s ?? '')]; return c.slice(a, n < 0 ? undefined : a + n).join('') }
    case '$split': { const [s, d] = list(); return nil(s) ? null : s.split(d) }
    case '$trim': case '$ltrim': case '$rtrim': { const v = ev(arg.input); if (nil(v)) return null; const c = (arg.chars ?? ' \t\n').replace(/[\]\\^-]/g, '\\$&'); return v.replace(new RegExp(op === '$rtrim' ? `[${c}]+$` : op === '$ltrim' ? `^[${c}]+` : `^[${c}]+|[${c}]+$`, 'g'), '') }
    case '$indexOfCP': { const [s, x] = list(); return nil(s) ? null : s.indexOf(x) }
    case '$replaceAll': case '$replaceOne': { const v = ev(arg.input), f = ev(arg.find), r = ev(arg.replacement); return nil(v) || nil(f) || nil(r) ? null : op === '$replaceAll' ? v.split(f).join(r) : v.replace(f, r) }
    case '$regexMatch': { const v = ev(arg.input); if (nil(v)) return false; const r = ev(arg.regex); return regExp(r instanceof RegExp ? r.source : r, arg.options ?? (r instanceof RegExp ? r.flags : '')).test(v) }
    case '$strcasecmp': { const [a, b] = list(); return Math.sign(compare(String(a ?? '').toUpperCase(), String(b ?? '').toUpperCase())) }
    // arrays
    case '$size': { const v = one(); if (!Array.isArray(v)) throw fail(`The argument to $size must be an array, but was of type: ${typeName(v)}`, 17124); return v.length }
    case '$arrayElemAt': { const [a, i] = list(); return nil(a) ? null : a.at(i) }
    case '$first': { const v = one(); return nil(v) ? null : v[0] } case '$last': { const v = one(); return nil(v) ? null : v.at(-1) }
    case '$slice': { const [a, x, n] = list(); return nil(a) ? null : n !== undefined ? (x < 0 ? a.slice(x).slice(0, n) : a.slice(x, x + n)) : x < 0 ? a.slice(x) : a.slice(0, x) }
    case '$in': { const [x, a] = list(); if (!Array.isArray(a)) throw fail(`$in requires an array as a second argument, found: ${typeName(a)}`, 40081); return a.some((y) => equal(x, y)) }
    case '$concatArrays': { const a = list(); return a.some(nil) ? null : a.flat() }
    case '$reverseArray': { const v = one(); return nil(v) ? null : [...v].reverse() }
    case '$range': { const [a, b, s = 1] = list(); const o = []; for (let i = a; s > 0 ? i < b : i > b; i += s) o.push(i); return o }
    case '$isArray': return Array.isArray(one())
    case '$indexOfArray': { const [a, x] = list(); return nil(a) ? null : a.findIndex((y: any) => equal(x, y)) }
    case '$map': { const a = ev(arg.input), n = arg.as ?? 'this'; if (nil(a)) return null; return a.map((x: any) => evaluate(arg.in, doc, { ...vars, [n]: x }) ?? null) }
    case '$filter': { const a = ev(arg.input), n = arg.as ?? 'this'; if (nil(a)) return null; if (!Array.isArray(a)) throw fail(`input to $filter must be an array not ${typeName(a)}`, 28651); const r = a.filter((x: any) => truthy(evaluate(arg.cond, doc, { ...vars, [n]: x }))); return arg.limit ? r.slice(0, ev(arg.limit)) : r }
    case '$reduce': { const a = ev(arg.input); if (nil(a)) return null; let v = ev(arg.initialValue); for (const x of a) v = evaluate(arg.in, doc, { ...vars, this: x, value: v }); return v }
    case '$zip': { const a = arg.inputs.map(ev); return Array.from({ length: Math.min(...a.map((x: any[]) => x.length)) }, (_, i) => a.map((x: any[]) => x[i])) }
    case '$sortArray': { const a = ev(arg.input); if (nil(a)) return null; const s = arg.sortBy; return [...a].sort((x, y) => { if (typeof s === 'number') return compare(x, y) * s; for (const [k, d] of Object.entries(s)) { const c = compare(getPath(x, k.split('.')), getPath(y, k.split('.'))); if (c) return c * (d as number) } return 0 }) }
    case '$setUnion': { const m = new Map(list().flat().map((x) => [keyOf(x), x])); return [...m.values()].sort(compare) } case '$setIntersection': { const a = list(); return [...new Map(a[0].map((x: any) => [keyOf(x), x])).values()].filter((x) => a.every((b) => b.some((y: any) => equal(x, y)))).sort(compare) } case '$setDifference': { const [a, b] = list(); return a.filter((x: any) => !b.some((y: any) => equal(x, y))) } case '$setIsSubset': { const [a, b] = list(); return a.every((x: any) => b.some((y: any) => equal(x, y))) } case '$setEquals': { const [a, b] = list(); return a.every((x: any) => b.some((y: any) => equal(x, y))) && b.every((x: any) => a.some((y: any) => equal(x, y))) }
    case '$anyElementTrue': return list().flat(2).some(truthy); case '$allElementsTrue': return list().flat(2).every(truthy)
    // objects and variables
    case '$let': { const v = { ...vars }; for (const [k, x] of Object.entries(arg.vars)) v[k] = ev(x); return evaluate(arg.in, doc, v) }
    case '$mergeObjects': { let a = list(); if (a.length === 1 && Array.isArray(a[0])) a = a[0]; return Object.assign({}, ...a.filter((x) => !nil(x)).map(clone)) }
    case '$objectToArray': { const v = one(); return nil(v) ? null : Object.entries(v).map(([k, x]) => ({ k, v: x })) } case '$arrayToObject': { let v = ev(arg); if (Array.isArray(arg) && arg.length === 1 && Array.isArray(v[0]) && isDoc(v[0][0])) v = v[0]; return nil(v) ? null : Object.fromEntries(v.map((x: any) => (Array.isArray(x) ? x : [x.k, x.v]))) }
    case '$getField': return typeof arg === 'string' ? doc[arg] : ev(arg.input ?? '$$CURRENT')?.[ev(arg.field)]
    // types
    case '$type': return typeName(one()); case '$isNumber': return isNum(one())
    case '$toString': { const v = one(); return nil(v) ? null : str(v) } case '$toBool': { const v = one(); return nil(v) ? null : typeof v === 'string' ? true : truthy(v) }
    case '$toInt': case '$toLong': case '$toDouble': case '$toDecimal': return convert(op.slice(3).toLowerCase(), one())
    case '$toDate': return convert('date', one()); case '$toObjectId': { const v = one(); return nil(v) ? null : v instanceof ObjectId ? v : new ObjectId(v) }
    case '$convert': { const v = ev(arg.input); if (nil(v)) return 'onNull' in arg ? ev(arg.onNull) : null; try { return arg.to === 'string' ? str(v) : arg.to === 'bool' ? truthy(v) : convert(arg.to, v) } catch (x) { if ('onError' in arg) return ev(arg.onError); throw x } }
    // dates
    case '$year': return date((d) => d.getUTCFullYear()); case '$month': return date((d) => d.getUTCMonth() + 1); case '$dayOfMonth': return date((d) => d.getUTCDate()); case '$hour': return date((d) => d.getUTCHours()); case '$minute': return date((d) => d.getUTCMinutes()); case '$second': return date((d) => d.getUTCSeconds()); case '$dayOfWeek': return date((d) => d.getUTCDay() + 1); case '$dayOfYear': return date((d) => Math.floor((d.getTime() - Date.UTC(d.getUTCFullYear(), 0)) / DAY) + 1)
    case '$dateToString': { const d = ev(arg.date); return nil(d) ? (ev(arg.onNull) ?? null) : dateFormat(d, (arg.format ?? '%Y-%m-%dT%H:%M:%S.%LZ').replace(/%M/g, '%i').replace(/%B/g, '\u0001').replace(/%b/g, '\u0002').replace(/%L/g, String(d.getUTCMilliseconds()).padStart(3, '0'))).replace('\u0001', dateFormat(d, '%M')).replace('\u0002', dateFormat(d, '%b')) }
    case '$dateFromString': { const v = ev(arg.dateString); return nil(v) ? null : convert('date', v) }
    case '$dateTrunc': { const d = ev(arg.date); return nil(d) ? null : trunc(d, arg.unit) }
    case '$dateAdd': case '$dateSubtract': { const d = ev(arg.startDate); return nil(d) ? null : dateAdd(d, ev(arg.unit), ev(arg.amount) * (op === '$dateAdd' ? 1 : -1)) }
    case '$dateDiff': { const a = ev(arg.startDate), b = ev(arg.endDate); if (nil(a) || nil(b)) return null; if (UNIT[arg.unit]) return Math.round((trunc(b, arg.unit).getTime() - trunc(a, arg.unit).getTime()) / UNIT[arg.unit]!); const m = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + b.getUTCMonth() - a.getUTCMonth(); return arg.unit === 'month' ? m : arg.unit === 'year' ? b.getUTCFullYear() - a.getUTCFullYear() : Math.floor(m / 3) }
    case '$rand': return Math.random()
  }
  throw new MongoError('MongoServerError', `Unrecognized expression '${op}'`, 168)
}
function convert(to: string, v: any): any {
  if (nil(v)) return null
  const oops = () => new MongoError('MongoServerError', `Failed to parse ${to === 'date' ? 'date' : 'number'} '${v}' in $convert with no onError value`, 241)
  if (to === 'date') { const d = v instanceof Date ? v : v instanceof ObjectId ? v.getTimestamp() : new Date(typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) ? v + 'T00:00:00Z' : num(v)); if (Number.isNaN(d.getTime())) throw oops(); return d }
  const n = typeof v === 'boolean' ? +v : v instanceof Date ? v.getTime() : typeof v === 'string' ? (v.trim() === '' ? NaN : Number(v)) : num(v)
  if (Number.isNaN(n)) throw oops()
  if (to === 'decimal') return new Decimal(typeof v === 'string' ? v : String(n))
  if ((to === 'int' || to === 'long') && typeof v === 'string' && !Number.isInteger(n)) throw oops()
  return to === 'int' || to === 'long' ? Math.trunc(n) : n
}
/** Fold a list of values into one, skipping anything that is not a number for sums and averages. */
export function accumulate(op: string, vals: any[]): any {
  const nums = vals.filter(isNum).map(num)
  switch (op) {
    case '$sum': return nums.reduce((a, b) => a + b, 0)
    case '$avg': return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null
    case '$min': case '$max': { const v = vals.filter((x) => !nil(x)); return v.length ? v.reduce((a, b) => (compare(b, a) * (op === '$min' ? 1 : -1) < 0 ? b : a)) : null }
    case '$stdDevPop': case '$stdDevSamp': { const n = nums.length - (op === '$stdDevSamp' ? 1 : 0); if (n < 1) return null; const m = nums.reduce((a, b) => a + b, 0) / nums.length; return Math.sqrt(nums.reduce((s, x) => s + (x - m) ** 2, 0) / n) }
  }
  throw new MongoError('MongoServerError', `unknown group operator '${op}'`, 15952)
}
export { show }
