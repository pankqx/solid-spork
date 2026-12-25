// The built-in functions. `nn` functions return NULL when any argument is NULL, like almost all of MySQL's.
import { tooSlow } from '../regex'
import { arith, cmp, Dec, Flt, isExact, Js, type Json, keyOf, parseClock, parseTime, scalarJson, show, SqlError, sortKeys, Tm, toDec, toNum, toTm, type Val } from './values'

export interface FnCtx { now: () => number; insertId: number; db: string; rowCount: number; conn: number }
type F = (a: Val[], c: FnCtx, unit?: string) => Val
const nn = (f: F): F => (a, c, u) => (a.some((x) => x === null) ? null : f(a, c, u))
const str = (v: Val) => show(v) ?? ''
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const DAY = 86400000
const d2 = (n: number) => String(n).padStart(2, '0')
const tm = (v: Val): Tm => { const t = toTm(v) ?? (typeof v === 'string' ? parseClock(v) : null); if (!t) throw new Bad(); return t }
class Bad extends Error {}
const date = (f: (d: Date, t: Tm) => Val): F => nn((a) => { try { const t = tm(a[0]!); return f(new Date(t.t), t) } catch (e) { if (e instanceof Bad) return null; throw e } })
const isoWeek = (d: Date) => { const t = new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * DAY + 3 * DAY); const y = Date.UTC(t.getUTCFullYear(), 0, 1); return Math.floor((t.getTime() - y) / DAY / 7) + 1 }

export function addInterval(v: Val, amount: Val, unit: string, sign: number): Val {
  if (v === null || amount === null) return null
  const base = toTm(v)
  if (!base) return null
  const n = toNum(amount) * sign
  const d = new Date(base.t)
  const months = ({ MONTH: 1, QUARTER: 3, YEAR: 12 } as Record<string, number>)[unit]
  if (months) {
    const day = d.getUTCDate()
    d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + Math.round(n) * months)
    d.setUTCDate(Math.min(day, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()))
    return result(new Tm(base.k, d.getTime()))
  }
  const ms = ({ SECOND: 1000, MINUTE: 60000, HOUR: 3600000, DAY, WEEK: 7 * DAY } as Record<string, number>)[unit]
  if (!ms) throw new SqlError(1064, '42000', `The interval unit ${unit} is not supported here`)
  return result(new Tm(ms < DAY ? 'datetime' : base.k, base.t + (ms < DAY ? n : Math.round(n)) * ms))
  function result(t: Tm): Val { return typeof v === 'string' ? t.toString() : t }
}
export function diffUnits(unit: string, a: Tm, b: Tm): number {
  const ms = b.t - a.t
  const per = ({ SECOND: 1000, MINUTE: 60000, HOUR: 3600000, DAY, WEEK: 7 * DAY } as Record<string, number>)[unit]
  if (per) return Math.trunc(ms / per)
  const x = new Date(Math.min(a.t, b.t)), y = new Date(Math.max(a.t, b.t))
  let m = (y.getUTCFullYear() - x.getUTCFullYear()) * 12 + y.getUTCMonth() - x.getUTCMonth()
  const rest = (d: Date) => d.getUTCDate() * DAY + (d.getTime() % DAY)
  if (rest(y) < rest(x)) m--
  return Math.sign(ms) * Math.trunc(m / ({ MONTH: 1, QUARTER: 3, YEAR: 12 } as Record<string, number>)[unit]!) || 0
}
export function dateFormat(d: Date, f: string): string {
  const h = d.getUTCHours()
  const map: Record<string, () => string> = {
    Y: () => String(d.getUTCFullYear()), y: () => d2(d.getUTCFullYear() % 100), m: () => d2(d.getUTCMonth() + 1), c: () => String(d.getUTCMonth() + 1),
    M: () => MONTHS[d.getUTCMonth()]!, b: () => MONTHS[d.getUTCMonth()]!.slice(0, 3), d: () => d2(d.getUTCDate()), e: () => String(d.getUTCDate()),
    D: () => { const n = d.getUTCDate(); return n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th') },
    W: () => DAYS[d.getUTCDay()]!, a: () => DAYS[d.getUTCDay()]!.slice(0, 3), w: () => String(d.getUTCDay()), H: () => d2(h), k: () => String(h), h: () => d2(h % 12 || 12), I: () => d2(h % 12 || 12), l: () => String(h % 12 || 12),
    i: () => d2(d.getUTCMinutes()), s: () => d2(d.getUTCSeconds()), S: () => d2(d.getUTCSeconds()), p: () => (h < 12 ? 'AM' : 'PM'), T: () => `${d2(h)}:${d2(d.getUTCMinutes())}:${d2(d.getUTCSeconds())}`,
    r: () => `${d2(h % 12 || 12)}:${d2(d.getUTCMinutes())}:${d2(d.getUTCSeconds())} ${h < 12 ? 'AM' : 'PM'}`, j: () => String(Math.floor((d.getTime() - Date.UTC(d.getUTCFullYear(), 0, 1)) / DAY) + 1).padStart(3, '0'), v: () => d2(isoWeek(d)), u: () => d2(isoWeek(d)), f: () => '000000', '%': () => '%',
  }
  return f.replace(/%(.)/g, (_, c: string) => map[c]?.() ?? c)
}
function strToDate(s: string, f: string): Val {
  const names: string[] = []
  const re = f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%(.)/g, (_, c: string) => {
    names.push(c)
    return ({ Y: '(\\d{4})', y: '(\\d{2})', M: '([A-Za-z]+)', b: '([A-Za-z]+)', p: '([AaPp][Mm])', W: '([A-Za-z]+)', a: '([A-Za-z]+)' } as Record<string, string>)[c] ?? '(\\d{1,2})'
  })
  const m = new RegExp('^\\s*' + re).exec(s)
  if (!m) return null
  let y = 0, mo = 1, d = 1, h = 0, mi = 0, se = 0, pm = false, time = false
  names.forEach((c, i) => {
    const t = m[i + 1]!, n = +t
    if (c === 'Y') y = n; else if (c === 'y') y = n + (n < 70 ? 2000 : 1900); else if (c === 'm' || c === 'c') mo = n; else if (c === 'd' || c === 'e') d = n
    else if (c === 'M' || c === 'b') mo = MONTHS.findIndex((x) => x.slice(0, 3).toLowerCase() === t.slice(0, 3).toLowerCase()) + 1
    else if ('HkhIl'.includes(c)) { h = n; time = true } else if (c === 'i') { mi = n; time = true } else if (c === 's' || c === 'S') { se = n; time = true } else if (c === 'p') pm = /p/i.test(t)
  })
  if (pm && h < 12) h += 12
  const t = new Date(Date.UTC(y, mo - 1, d, h, mi, se))
  return t.getUTCDate() === d && t.getUTCMonth() === mo - 1 ? new Tm(time ? 'datetime' : 'date', t.getTime()) : null
}
function round(a: Val[], truncate: boolean): Val {
  const [v, p] = a, s = p === undefined ? 0 : toNum(p)
  if (typeof v === 'number' && s >= 0) return v
  if (isExact(v!)) { const d = toDec(v); if (typeof v === 'number') return Number(d.round(s, truncate).n); return s >= d.s ? d : d.round(s, truncate) }
  const f = toNum(v!), m = 10 ** s
  return new Flt(truncate ? Math.trunc(f * m) / m : Math.sign(f) * Math.round(Math.abs(f) * m) / m)
}
const int = (f: (n: number) => number): F => nn(([v]) => v instanceof Flt || typeof v === 'string' ? new Flt(f(toNum(v))) : f(toNum(v!)))
const math = (f: (...n: number[]) => number): F => nn((a) => { const r = f(...a.map(toNum)); return Number.isFinite(r) ? new Flt(r) : null })
const commas = (s: string) => s.replace(/^(-?\d+)/, (d) => d.replace(/\B(?=(\d{3})+$)/g, ','))

// ---- JSON ----
export function toJson(v: Val): Json { if (v instanceof Js) return v.v; if (typeof v === 'string') { try { return JSON.parse(v) as Json } catch { throw new SqlError(3141, '22032', 'Invalid JSON text in argument 1 to function: "Invalid value." at position 0.') } } return scalarJson(v) }
type Step = string | number | '*' | { any: true }
export function jsonPath(p: string): Step[] {
  if (p[0] !== '$') throw new SqlError(3143, '42000', `Invalid JSON path expression. The error is around character position 1.`)
  const out: Step[] = []
  const re = /\.(?:"([^"]+)"|([\w$]+)|(\*))|\[(\d+|\*|last)\]/y
  re.lastIndex = 1
  while (re.lastIndex < p.length) { const at = re.lastIndex, m = re.exec(p); if (!m) throw new SqlError(3143, '42000', `Invalid JSON path expression. The error is around character position ${at + 1}.`); out.push(m[4] !== undefined ? (m[4] === '*' ? '*' : m[4] === 'last' ? -1 : +m[4]) : m[3] ? { any: true } : (m[1] ?? m[2])!) }
  return out
}
export function jsonGet(doc: Json, path: string): { found: Json[]; multi: boolean } {
  let cur = [doc], multi = false
  for (const s of jsonPath(path)) {
    cur = cur.flatMap((v): Json[] => {
      if (s === '*') { multi = true; return Array.isArray(v) ? v : [] }
      if (typeof s === 'object') { multi = true; return v && typeof v === 'object' && !Array.isArray(v) ? sortKeys(v).map((k) => v[k]!) : [] }
      if (typeof s === 'number') return Array.isArray(v) ? (v.at(s) === undefined ? [] : [v.at(s)!]) : s === 0 ? [v] : []
      return v && typeof v === 'object' && !Array.isArray(v) && s in v ? [v[s]!] : []
    })
  }
  return { found: cur, multi }
}
function jsonEdit(a: Val[], mode: 'set' | 'insert' | 'replace' | 'remove'): Val {
  const doc = structuredClone(toJson(a[0]!)) as Json
  const step = mode === 'remove' ? 1 : 2
  for (let i = 1; i < a.length; i += step) {
    const path = jsonPath(str(a[i]!)), last = path.pop()
    let at: Json | undefined = doc
    for (const s of path) at = at && typeof at === 'object' ? (Array.isArray(at) ? at[s as number] : at[s as string]) : undefined
    if (!at || typeof at !== 'object' || last === undefined) continue
    const o = at as Record<string, Json>, k = last as string
    const has = Array.isArray(at) ? (last as number) < at.length : k in o
    if (mode === 'remove') { if (has) Array.isArray(at) ? at.splice(last as number, 1) : delete o[k]; continue }
    if (has ? mode === 'insert' : mode === 'replace') continue
    if (Array.isArray(at) && !has) at.push(scalarJson(a[i + 1]!)); else o[k] = scalarJson(a[i + 1]!)
  }
  return new Js(doc)
}
const contains = (t: Json, c: Json): boolean => {
  if (Array.isArray(t)) return Array.isArray(c) ? c.every((x) => t.some((y) => contains(y, x))) : t.some((y) => contains(y, c))
  if (t && typeof t === 'object') return !!c && typeof c === 'object' && !Array.isArray(c) && Object.keys(c).every((k) => k in t && contains(t[k]!, c[k]!))
  return t === c
}

export function castTo(v: Val, name: string, a?: number, b?: number): Val {
  if (v === null) return null
  switch (name) {
    case 'SIGNED': case 'UNSIGNED': case 'INT': case 'BIGINT': return isExact(v) ? Number(toDec(v).round(0).n) : typeof v === 'string' ? Math.trunc(toNum(/^\s*[+-]?\d+/.exec(v)?.[0] ?? '0')) : Math.round(toNum(v))
    case 'DECIMAL': return toDec(typeof v === 'string' ? toDec(String(toNum(v))) : v).round(b ?? 0)
    case 'DOUBLE': case 'FLOAT': return new Flt(toNum(v))
    case 'CHAR': case 'VARCHAR': case 'BINARY': case 'TEXT': { const s = str(v); return a === undefined ? s : [...s].slice(0, a).join('') }
    case 'DATE': { const t = toTm(v); return t && new Tm('date', Math.floor(t.t / DAY) * DAY) }
    case 'DATETIME': { const t = toTm(v); return t && new Tm('datetime', t.t) }
    case 'TIME': { const t = v instanceof Tm ? v : parseClock(str(v)) ?? toTm(v); return t && new Tm('time', t.k === 'time' ? t.t : ((t.t % DAY) + DAY) % DAY) }
    case 'YEAR': return toNum(v)
    case 'JSON': return new Js(toJson(v))
  }
  return v
}

const now: F = (_, c) => new Tm('datetime', Math.floor(c.now() / 1000) * 1000)
const today: F = (_, c) => new Tm('date', Math.floor(c.now() / DAY) * DAY)
const clock: F = (_, c) => new Tm('time', Math.floor((c.now() % DAY) / 1000) * 1000)
const len = (s: string) => [...s].length
const sub = nn((a) => { const s = [...str(a[0]!)], p = toNum(a[1]!), n = a.length > 2 ? toNum(a[2]!) : Infinity; if (p === 0 || n <= 0) return ''; const from = p > 0 ? p - 1 : s.length + p; return from < 0 ? '' : s.slice(from, from + n).join('') })
const extreme = (sign: number): F => nn((a) => { let best = a[0]!; for (const x of a) if (cmp(x!, best!) * sign > 0) best = x!; const s = Math.max(...a.map((x) => (x instanceof Dec ? x.s : 0))); return s && isExact(best) ? toDec(best).round(s) : best })
/** Like max_allowed_packet: a longer text becomes NULL. */
const fits = (n: number) => n <= 4_194_304
const rx = (p: Val) => { if (tooSlow(str(p) ?? '')) throw new SqlError(3699, 'HY000', 'Timeout exceeded in regular expression match.'); try { return new RegExp(str(p), 'iu') } catch { throw new SqlError(3692, 'HY000', 'Incorrect description of a {min,max} interval, or another mistake in the regular expression.') } }

export const FUNCS: Record<string, F> = {
  COALESCE: (a) => a.find((x) => x !== null) ?? null,
  IFNULL: (a) => a[0] ?? a[1]!,
  NULLIF: (a) => (a[0] !== null && a[1] !== null && cmp(a[0]!, a[1]!) === 0 ? null : a[0]!),
  ISNULL: (a) => (a[0] === null ? 1 : 0),
  CONCAT: nn((a) => a.map(str).join('')),
  CONCAT_WS: (a) => (a[0] === null ? null : a.slice(1).filter((x) => x !== null).map(str).join(str(a[0]!))),
  LENGTH: nn((a) => new TextEncoder().encode(str(a[0]!)).length), CHAR_LENGTH: nn((a) => len(str(a[0]!))), CHARACTER_LENGTH: nn((a) => len(str(a[0]!))),
  UPPER: nn((a) => str(a[0]!).toUpperCase()), UCASE: nn((a) => str(a[0]!).toUpperCase()), LOWER: nn((a) => str(a[0]!).toLowerCase()), LCASE: nn((a) => str(a[0]!).toLowerCase()),
  SUBSTRING: sub, SUBSTR: sub, MID: sub,
  LEFT: nn((a) => [...str(a[0]!)].slice(0, Math.max(0, toNum(a[1]!))).join('')), RIGHT: nn((a) => { const n = toNum(a[1]!); return n <= 0 ? '' : [...str(a[0]!)].slice(-n).join('') }),
  TRIM: nn((a, _c, u) => { const c = a[1] === undefined ? ' ' : str(a[1]!); let s = str(a[0]!); if (!c) return s; if (u !== 'TRAILING') while (s.startsWith(c)) s = s.slice(c.length); if (u !== 'LEADING') while (s.endsWith(c)) s = s.slice(0, -c.length); return s }),
  LTRIM: nn((a) => str(a[0]!).replace(/^ +/, '')), RTRIM: nn((a) => str(a[0]!).replace(/ +$/, '')),
  REPLACE: nn((a) => (str(a[1]!) === '' ? str(a[0]!) : str(a[0]!).split(str(a[1]!)).join(str(a[2]!)))),
  REVERSE: nn((a) => [...str(a[0]!)].reverse().join('')), REPEAT: nn((a) => { const s = str(a[0]!), n = Math.max(0, toNum(a[1]!)); return fits(s.length * n) ? s.repeat(n) : null }), SPACE: nn((a) => { const n = Math.max(0, toNum(a[0]!)); return fits(n) ? ' '.repeat(n) : null }),
  LPAD: nn((a) => { const n = toNum(a[1]!), s = str(a[0]!); return n < 0 || !fits(n) ? null : s.length >= n ? s.slice(0, n) : s.padStart(n, str(a[2] ?? ' ')) }), RPAD: nn((a) => { const n = toNum(a[1]!), s = str(a[0]!); return n < 0 || !fits(n) ? null : s.length >= n ? s.slice(0, n) : s.padEnd(n, str(a[2] ?? ' ')) }),
  LOCATE: nn((a) => str(a[1]!).toLowerCase().indexOf(str(a[0]!).toLowerCase(), a[2] === undefined ? 0 : toNum(a[2]!) - 1) + 1), INSTR: nn((a) => str(a[0]!).toLowerCase().indexOf(str(a[1]!).toLowerCase()) + 1),
  SUBSTRING_INDEX: nn((a) => { const p = str(a[0]!).split(str(a[1]!)), n = toNum(a[2]!); return n >= 0 ? p.slice(0, n).join(str(a[1]!)) : p.slice(n).join(str(a[1]!)) }),
  FORMAT: nn((a) => { const d = toNum(a[1]!); return commas(isExact(a[0]!) ? toDec(a[0]!).round(d).toString() : toNum(a[0]!).toFixed(d)) }),
  ASCII: nn((a) => str(a[0]!).charCodeAt(0) || 0), CHAR: nn((a) => String.fromCharCode(...a.map(toNum))), HEX: nn((a) => typeof a[0] === 'number' ? a[0].toString(16).toUpperCase() : [...new TextEncoder().encode(str(a[0]!))].map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase()), BIN: nn((a) => toNum(a[0]!).toString(2)),
  FIELD: (a) => a.slice(1).findIndex((x) => x !== null && a[0] !== null && cmp(x, a[0]!) === 0) + 1, ELT: (a) => a[toNum(a[0]!)] ?? null, FIND_IN_SET: nn((a) => str(a[1]!).split(',').indexOf(str(a[0]!)) + 1),
  STRCMP: nn((a) => Math.sign(cmp(str(a[0]!), str(a[1]!)))),
  REGEXP_LIKE: nn((a) => (rx(a[1]!).test(str(a[0]!)) ? 1 : 0)), REGEXP_REPLACE: nn((a) => str(a[0]!).replace(new RegExp(rx(a[1]!).source, 'giu'), str(a[2]!))), REGEXP_SUBSTR: nn((a) => rx(a[1]!).exec(str(a[0]!))?.[0] ?? null),
  ROUND: nn((a) => round(a, false)), TRUNCATE: nn((a) => round(a, true)),
  CEIL: int(Math.ceil), CEILING: int(Math.ceil), FLOOR: int(Math.floor),
  ABS: nn(([v]) => (typeof v === 'number' ? Math.abs(v) : v instanceof Dec ? new Dec(v.n < 0n ? -v.n : v.n, v.s) : new Flt(Math.abs(toNum(v!))))), SIGN: nn((a) => Math.sign(toNum(a[0]!))),
  MOD: nn((a) => arith('%', a[0]!, a[1]!)), POW: math(Math.pow), POWER: math(Math.pow), SQRT: math(Math.sqrt), EXP: math(Math.exp), LN: math(Math.log), LOG10: math(Math.log10), LOG2: math(Math.log2), LOG: math((a, b) => (b === undefined ? Math.log(a!) : Math.log(b) / Math.log(a!))), PI: () => new Flt(3.141593), RAND: () => new Flt(Math.random()), SIN: math(Math.sin), COS: math(Math.cos), RADIANS: math((x) => (x! * Math.PI) / 180), DEGREES: math((x) => (x! * 180) / Math.PI),
  GREATEST: extreme(1), LEAST: extreme(-1),
  NOW: now, CURRENT_TIMESTAMP: now, SYSDATE: now, LOCALTIME: now, CURDATE: today, CURRENT_DATE: today, CURTIME: clock, CURRENT_TIME: clock,
  DATE: date((_, t) => new Tm('date', Math.floor(t.t / DAY) * DAY)), TIME: nn((a) => castTo(a[0]!, 'TIME')), YEAR: date((d) => d.getUTCFullYear()), MONTH: date((d) => d.getUTCMonth() + 1), DAY: date((d) => d.getUTCDate()), DAYOFMONTH: date((d) => d.getUTCDate()),
  HOUR: date((d) => d.getUTCHours()), MINUTE: date((d) => d.getUTCMinutes()), SECOND: date((d) => d.getUTCSeconds()), DAYNAME: date((d) => DAYS[d.getUTCDay()]!), MONTHNAME: date((d) => MONTHS[d.getUTCMonth()]!),
  DAYOFWEEK: date((d) => d.getUTCDay() + 1), WEEKDAY: date((d) => (d.getUTCDay() + 6) % 7), DAYOFYEAR: date((d) => Math.floor((d.getTime() - Date.UTC(d.getUTCFullYear(), 0, 1)) / DAY) + 1), QUARTER: date((d) => Math.floor(d.getUTCMonth() / 3) + 1), WEEKOFYEAR: date(isoWeek), LAST_DAY: date((d) => new Tm('date', Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0))),
  DATEDIFF: nn((a) => { const x = toTm(a[0]!), y = toTm(a[1]!); return x && y ? Math.floor(x.t / DAY) - Math.floor(y.t / DAY) : null }), TIMESTAMPDIFF: nn((a, _c, u) => { const x = toTm(a[0]!), y = toTm(a[1]!); return x && y ? diffUnits(u!, x, y) : null }), TIMESTAMPADD: nn((a, _c, u) => addInterval(a[1]!, a[0]!, u!, 1)),
  DATE_FORMAT: nn((a) => { const t = toTm(a[0]!); return t && dateFormat(new Date(t.t), str(a[1]!)) }), TIME_FORMAT: nn((a) => { const t = castTo(a[0]!, 'TIME') as Tm | null; return t && dateFormat(new Date(t.t), str(a[1]!)) }), STR_TO_DATE: nn((a) => strToDate(str(a[0]!), str(a[1]!))),
  UNIX_TIMESTAMP: (a, c) => (a.length ? (toTm(a[0]!) ? Math.floor(toTm(a[0]!)!.t / 1000) : null) : Math.floor(c.now() / 1000)), FROM_UNIXTIME: nn((a) => new Tm('datetime', toNum(a[0]!) * 1000)),
  MAKEDATE: nn((a) => new Tm('date', Date.UTC(toNum(a[0]!), 0, toNum(a[1]!)))), EXTRACT: nn((a, c, u) => FUNCS[u!]!(a, c)),
  JSON_EXTRACT: nn((a) => { const r = a.slice(1).map((p) => jsonGet(toJson(a[0]!), str(p))); const all = r.flatMap((x) => x.found); if (!all.length) return null; return new Js(r.length > 1 || r[0]!.multi ? all : all[0]!) }),
  JSON_UNQUOTE_EXTRACT: nn((a, c) => { const r = FUNCS.JSON_EXTRACT!(a, c); return r === null ? null : FUNCS.JSON_UNQUOTE!([r], c) }),
  JSON_UNQUOTE: nn(([v]) => (v instanceof Js ? (typeof v.v === 'string' ? v.v : v.toString()) : /^".*"$/.test(str(v!)) ? (JSON.parse(str(v!)) as string) : str(v!))),
  JSON_OBJECT: (a) => { const o: Record<string, Json> = {}; for (let i = 0; i < a.length; i += 2) o[str(a[i]!)] = scalarJson(a[i + 1]!); return new Js(o) }, JSON_ARRAY: (a) => new Js(a.map(scalarJson)),
  JSON_SET: nn((a) => jsonEdit(a, 'set')), JSON_INSERT: nn((a) => jsonEdit(a, 'insert')), JSON_REPLACE: nn((a) => jsonEdit(a, 'replace')), JSON_REMOVE: nn((a) => jsonEdit(a, 'remove')),
  JSON_CONTAINS: nn((a) => { const t = a[2] === undefined ? toJson(a[0]!) : jsonGet(toJson(a[0]!), str(a[2]!)).found[0]; return t === undefined ? null : contains(t, toJson(a[1]!)) ? 1 : 0 }),
  JSON_LENGTH: nn((a) => { const v = a[1] === undefined ? toJson(a[0]!) : jsonGet(toJson(a[0]!), str(a[1]!)).found[0]; return v === undefined ? null : Array.isArray(v) ? v.length : v && typeof v === 'object' ? Object.keys(v).length : 1 }),
  JSON_KEYS: nn((a) => { const v = toJson(a[0]!); return v && typeof v === 'object' && !Array.isArray(v) ? new Js(sortKeys(v)) : null }), JSON_VALID: nn((a) => { try { JSON.parse(str(a[0]!)); return 1 } catch { return 0 } }), JSON_TYPE: nn((a) => { const v = toJson(a[0]!); return v === null ? 'NULL' : Array.isArray(v) ? 'ARRAY' : typeof v === 'object' ? 'OBJECT' : typeof v === 'string' ? 'STRING' : typeof v === 'boolean' ? 'BOOLEAN' : Number.isInteger(v) ? 'INTEGER' : 'DOUBLE' }), JSON_PRETTY: nn((a) => JSON.stringify(toJson(a[0]!), null, 2)),
  VERSION: () => '8.4.0-baori', DATABASE: (_, c) => c.db, SCHEMA: (_, c) => c.db, USER: () => 'learner@localhost', CURRENT_USER: () => 'learner@localhost', CONNECTION_ID: (_, c) => c.conn, LAST_INSERT_ID: (_, c) => c.insertId, ROW_COUNT: (_, c) => c.rowCount,
  UUID: () => (globalThis.crypto?.randomUUID?.() ?? '00000000-0000-4000-8000-000000000000'), SLEEP: () => 0,
  ANY_VALUE: (a) => a[0]!,
}

/** Aggregates take every value in the group. NULLs are already removed. */
export const AGGS = new Set(['COUNT', 'SUM', 'AVG', 'MIN', 'MAX', 'GROUP_CONCAT', 'JSON_ARRAYAGG', 'JSON_OBJECTAGG', 'STDDEV', 'STD', 'STDDEV_POP', 'STDDEV_SAMP', 'VARIANCE', 'VAR_POP', 'VAR_SAMP', 'BIT_OR', 'BIT_AND'])
export function aggregate(f: string, vals: Val[], distinct: boolean): Val {
  if (distinct) { const seen = new Set<string>(); vals = vals.filter((v) => { const k = keyOf(v); return !seen.has(k) && !!seen.add(k) }) }
  if (f === 'COUNT') return vals.length
  if (!vals.length) return null
  if (f === 'MIN' || f === 'MAX') return vals.reduce((a, b) => ((f === 'MIN' ? cmp(b, a) < 0 : cmp(b, a) > 0) ? b : a))
  if (f === 'SUM' || f === 'AVG') {
    if (vals.every(isExact)) {
      let s = 0, h = 0; for (const v of vals) if (v instanceof Dec) { if (v.s > s) s = v.s; h = Math.max(h, (v.hi ?? v).s) }
      let n = 0n; for (const v of vals) n += toDec(v).round(h).n
      let sum = new Dec(n, h)
      if (h > s) { const full = sum; sum = full.round(s); sum.hi = full }
      return f === 'SUM' ? sum : arith('/', sum, vals.length)
    }
    const t = vals.reduce((x: number, v) => x + toNum(v), 0)
    return new Flt(f === 'SUM' ? t : t / vals.length)
  }
  const n = vals.map(toNum)
  if (f === 'BIT_OR') return n.reduce((a, b) => a | b, 0)
  if (f === 'BIT_AND') return n.reduce((a, b) => a & b, -1)
  const mean = n.reduce((a, b) => a + b, 0) / n.length, samp = f.endsWith('SAMP')
  if (samp && n.length < 2) return null
  const v = n.reduce((a, b) => a + (b - mean) ** 2, 0) / (n.length - (samp ? 1 : 0))
  return new Flt(f.startsWith('VAR') ? v : Math.sqrt(v))
}
export { parseTime }
