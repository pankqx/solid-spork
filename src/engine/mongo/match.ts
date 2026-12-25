// Filters, projections and updates.
import { evaluate } from './expr'
import { clone, compare, type Doc, equal, getPath, isDoc, isNum, isType, keyOf, MongoError, num, rank, reach, setPath, show, typeName, unsetPath } from './values'

const bad = (m: string) => new MongoError('MongoServerError', m, 2)
type Test = (doc: Doc) => boolean
export const isOps = (v: any) => isDoc(v) && Object.keys(v).length > 0 && Object.keys(v)[0]!.startsWith('$')

export function matcher(filter: any): Test {
  if (filter === undefined || filter === null) return () => true
  if (!isDoc(filter)) throw new MongoError('MongoInvalidArgumentError', 'Query filter must be a plain object or ObjectId')
  const tests = Object.entries(filter).map(([k, v]): Test => {
    if (k === '$and' || k === '$or' || k === '$nor') {
      if (!Array.isArray(v) || !v.length) throw bad(`${k} argument must be a non-empty array`)
      const t = v.map(matcher)
      return k === '$and' ? (d) => t.every((f) => f(d)) : k === '$or' ? (d) => t.some((f) => f(d)) : (d) => !t.some((f) => f(d))
    }
    if (k === '$expr') return (d) => { const r = evaluate(v, d); return !(r === false || r === null || r === undefined || r === 0) }
    if (k === '$comment') return () => true
    if (k === '$text') { const words = String(v.$search).toLowerCase().match(/"[^"]+"|\S+/g) ?? []; return (d) => { const all = JSON.stringify(d).toLowerCase(); return words.some((w: string) => !w.startsWith('-') && all.includes(w.replace(/"/g, ''))) && !words.some((w: string) => w.startsWith('-') && all.includes(w.slice(1))) } }
    if (k === '$jsonSchema') return (d) => schemaErrors(v, d).length === 0
    if (k.startsWith('$')) throw bad(`unknown top level operator: ${k}. If you have a field name that starts with a '$' symbol, consider using $getField or $setField.`)
    return field(k, v)
  })
  return (d) => tests.every((t) => t(d))
}
function field(path: string, cond: any): Test {
  const p = path.split('.')
  const test = condition(cond)
  return (d) => test(reach(d, p))
}
type ValTest = (vals: any[]) => boolean
/** An array field matches when the whole array matches, or any one element does. */
const some = (f: (v: any) => boolean): ValTest => (vals) => vals.some((v) => f(v) || (Array.isArray(v) && v.some(f)))
function condition(cond: any): ValTest {
  if (cond instanceof RegExp) return some((v) => typeof v === 'string' && new RegExp(cond.source, cond.flags.replace('g', '')).test(v))
  if (!isOps(cond)) return some((v) => rank(v) === rank(cond) && equal(v, cond))
  const tests = Object.entries(cond).map(([op, arg]) => operator(op, arg, cond))
  return (vals) => tests.every((t) => t(vals))
}
function operator(op: string, arg: any, all: Doc): ValTest {
  const same = (f: (c: number) => boolean) => some((v) => rank(v) === rank(arg) && f(compare(v, arg)))
  switch (op) {
    case '$eq': return condition(isOps(arg) ? arg : arg)
    case '$ne': { if (arg instanceof RegExp) throw bad("Can't have regex as arg to $ne."); const t = condition(arg); return (v) => !t(v) }
    case '$gt': return same((c) => c > 0)
    case '$gte': return same((c) => c >= 0)
    case '$lt': return same((c) => c < 0)
    case '$lte': return same((c) => c <= 0)
    case '$in': { if (!Array.isArray(arg)) throw bad('$in needs an array'); const t = arg.map(condition); return (v) => t.some((f) => f(v)) }
    case '$nin': { if (!Array.isArray(arg)) throw bad('$nin needs an array'); const t = arg.map(condition); return (v) => !t.some((f) => f(v)) }
    case '$not': { if (!isOps(arg) && !(arg instanceof RegExp)) throw bad('$not needs a regex or a document'); const t = condition(arg); return (v) => !t(v) }
    case '$exists': return (v) => v.some((x) => x !== undefined) === !!arg
    case '$type': { const ts = Array.isArray(arg) ? arg : [arg]; return some((v) => v !== undefined && ts.some((t) => isType(v, t))) }
    case '$regex': { const flags = (all.$options ?? (arg instanceof RegExp ? arg.flags : '')).replace(/[^ims]/g, ''); let re: RegExp; try { re = new RegExp(arg instanceof RegExp ? arg.source : arg, flags) } catch { throw bad('Regular expression is invalid') } return some((v) => typeof v === 'string' && re.test(v)) }
    case '$options': return () => true
    case '$size': return (v) => v.some((x) => Array.isArray(x) && x.length === arg)
    case '$all': { if (!Array.isArray(arg)) throw bad('$all needs an array'); if (!arg.length) return () => false; const t = arg.map((x) => (isDoc(x) && '$elemMatch' in x ? operator('$elemMatch', x.$elemMatch, x) : condition(x))); return (v) => t.every((f) => f(v)) }
    case '$elemMatch': { if (!isDoc(arg)) throw bad('$elemMatch needs an Object'); const t = isOps(arg) && !['$and', '$or', '$nor'].includes(Object.keys(arg)[0]!) ? ((c) => (x: any) => c([x]))(condition(arg)) : ((m) => (x: any) => isDoc(x) && m(x))(matcher(arg)); return (v) => v.some((x) => Array.isArray(x) && x.some(t)) }
    case '$mod': return some((v) => isNum(v) && Math.trunc(num(v)) % arg[0] === arg[1])
    case '$geoWithin': case '$near': case '$geoIntersects': case '$nearSphere': throw bad(`${op} works in a real MongoDB, but Baori's engine does not have map queries yet`)
  }
  throw bad(`unknown operator: ${op}`)
}

// ---- schema validation ----
export function schemaErrors(s: Doc, v: any, path = ''): string[] {
  const out: string[] = [], at = path || 'document'
  const types = s.bsonType === undefined ? undefined : [s.bsonType].flat()
  if (types && !types.some((t: string) => isType(v, t))) return [`${at}: must be ${types.join(' or ')}, is ${typeName(v)}`]
  if (s.enum && !s.enum.some((x: any) => equal(x, v))) out.push(`${at}: must be one of ${show(s.enum)}`)
  if (isNum(v)) { if (s.minimum !== undefined && num(v) < s.minimum) out.push(`${at}: must be at least ${s.minimum}`); if (s.maximum !== undefined && num(v) > s.maximum) out.push(`${at}: must be at most ${s.maximum}`) }
  if (typeof v === 'string') { if (s.minLength !== undefined && v.length < s.minLength) out.push(`${at}: is too short`); if (s.maxLength !== undefined && v.length > s.maxLength) out.push(`${at}: is too long`); if (s.pattern && !new RegExp(s.pattern).test(v)) out.push(`${at}: does not match ${s.pattern}`) }
  if (Array.isArray(v)) { if (s.minItems !== undefined && v.length < s.minItems) out.push(`${at}: needs at least ${s.minItems} items`); if (s.maxItems !== undefined && v.length > s.maxItems) out.push(`${at}: can hold at most ${s.maxItems} items`); if (s.uniqueItems && new Set(v.map(keyOf)).size < v.length) out.push(`${at}: items must be different`); if (s.items) v.forEach((x, i) => out.push(...schemaErrors(s.items, x, `${path ? path + '.' : ''}${i}`))) }
  if (isDoc(v)) {
    for (const r of s.required ?? []) if (!(r in v)) out.push(`${path ? path + '.' : ''}${r}: is missing`)
    for (const [k, sub] of Object.entries(s.properties ?? {})) if (k in v) out.push(...schemaErrors(sub as Doc, v[k], path ? `${path}.${k}` : k))
    if (s.additionalProperties === false) for (const k of Object.keys(v)) if (!(k in (s.properties ?? {}))) out.push(`${path ? path + '.' : ''}${k}: is not an allowed field`)
  }
  return out
}

// ---- projection ----
export function project(doc: Doc, spec: Doc | undefined, filter?: any): Doc {
  if (!spec || !Object.keys(spec).length) return doc
  const entries = Object.entries(spec)
  const keep = (v: any) => v === 1 || v === true || (typeof v === 'number' && v !== 0)
  const drop = (v: any) => v === 0 || v === false
  const plain = entries.filter(([k, v]) => k !== '_id' && (keep(v) || drop(v)))
  const including = plain.length ? keep(plain[0]![1]) : entries.some(([k, v]) => (k === '_id' && keep(v)) || (!keep(v) && !drop(v) && !(isDoc(v) && ('$slice' in v))))
  for (const [k, v] of plain) if (keep(v) !== including) throw new MongoError('MongoServerError', including ? `Cannot do exclusion on field ${k} in inclusion projection` : `Cannot do inclusion on field ${k} in exclusion projection`, including ? 31254 : 31253)
  let out: Doc
  if (including) {
    const tree: Doc = {}
    for (const [k, v] of entries) if (keep(v)) setPath(tree, k.replace(/\.\$$/, '').split('.'), 1)
    if (!('_id' in spec) || keep(spec._id)) tree._id = 1
    out = pick(doc, tree)
  } else { out = clone(doc); for (const [k, v] of entries) if (drop(v)) prune(out, k.split('.')) }
  for (const [k, v] of entries) {
    if (k.endsWith('.$')) { const p = k.slice(0, -2), arr = getPath(doc, p.split('.')); if (Array.isArray(arr) && filter) { const i = positionOf(doc, p, filter); setPath(out, p.split('.'), i >= 0 ? [arr[i]] : []) } continue }
    if (keep(v) || drop(v)) continue
    if (isDoc(v) && '$slice' in v) { const arr = getPath(doc, k.split('.')); if (Array.isArray(arr)) setPath(out, k.split('.'), slice(arr, v.$slice)); continue }
    if (isDoc(v) && '$elemMatch' in v) { const arr = getPath(doc, k.split('.')); const t = isOps(v.$elemMatch) ? ((c) => (x: any) => c([x]))(condition(v.$elemMatch)) : matcher(v.$elemMatch); const hit = Array.isArray(arr) ? arr.find((x) => t(x)) : undefined; if (hit !== undefined) setPath(out, k.split('.'), [hit]); continue }
    const r = evaluate(v, doc)
    if (r !== undefined) setPath(out, k.split('.'), r)
  }
  return out
}
const slice = (a: any[], s: any) => (Array.isArray(s) ? (s[0] < 0 ? a.slice(s[0]).slice(0, s[1]) : a.slice(s[0], s[0] + s[1])) : s < 0 ? a.slice(s) : a.slice(0, s))
export function pick(v: any, tree: Doc): any {
  if (Array.isArray(v)) return v.filter((x) => typeof x === 'object' && x !== null).map((x) => pick(x, tree))
  if (!isDoc(v)) return undefined
  const out: Doc = {}
  for (const k of Object.keys(v)) if (k in tree) { if (tree[k] === 1) out[k] = clone(v[k]); else { const r = pick(v[k], tree[k]); if (r !== undefined) out[k] = r } }
  return out
}
export function prune(v: any, path: string[], i = 0): void {
  if (Array.isArray(v)) { v.forEach((x) => prune(x, path, i)); return }
  if (!isDoc(v)) return
  if (i === path.length - 1) delete v[path[i]!]; else prune(v[path[i]!], path, i + 1)
}

// ---- updates ----
/** Which array element made the filter match: the meaning of the positional $. */
function positionOf(doc: Doc, path: string, filter: Doc): number {
  const arr = getPath(doc, path.split('.'))
  if (!Array.isArray(arr)) return -1
  const conds = Object.entries(filter).filter(([k]) => k === path || k.startsWith(path + '.'))
  const all = (filter.$and ?? []).flatMap((f: Doc) => Object.entries(f).filter(([k]) => k === path || k.startsWith(path + '.')))
  const tests = [...conds, ...all].map(([k, v]) => { if (k === path) { if (isDoc(v) && '$elemMatch' in v) { const t = isOps(v.$elemMatch) ? ((c) => (x: any) => c([x]))(condition(v.$elemMatch)) : matcher(v.$elemMatch); return (x: any) => t(x) } const t = condition(v); return (x: any) => t([x]) } const t = field(k.slice(path.length + 1), v); return (x: any) => t(x) })
  return tests.length ? arr.findIndex((x) => tests.some((t) => t(x))) : -1
}
export interface UpdateOpts { filter?: Doc; arrayFilters?: Doc[]; inserting?: boolean }
export function applyUpdate(doc: Doc, upd: Doc, o: UpdateOpts = {}): Doc {
  const out = clone(doc)
  const ops = Object.keys(upd)
  if (!ops.length) return out
  const touched: string[] = []
  // The server works through the paths in alphabetical order, which decides where new fields end up.
  const work: { op: string; path: string; arg: any }[] = []
  const filters = new Map<string, Test>()
  for (const f of o.arrayFilters ?? []) { const id = Object.keys(f)[0]!.replace(/^\$(and|or)$/, '').split('.')[0]!; const name = id || Object.keys(Object.values(f)[0][0])[0]!.split('.')[0]!; filters.set(name, (x) => matcher(f)({ [name]: x })) }
  /** Turn a path with $, $[] or $[name] into real paths. */
  const expand = (path: string): string[][] => {
    const parts = path.split('.')
    let list: { p: string[]; v: any }[] = [{ p: [], v: out }]
    for (const [i, k] of parts.entries()) list = list.flatMap(({ p, v }) => {
      if (k === '$') { const at = positionOf(doc, parts.slice(0, i).join('.'), o.filter ?? {}); if (at < 0) throw bad('The positional operator did not find the match needed from the query.'); return [{ p: [...p, String(at)], v: v?.[at] }] }
      const m = /^\$\[(\w*)\]$/.exec(k)
      if (m) { if (!Array.isArray(v)) throw bad(`The path '${parts.slice(0, i).join('.')}' must exist in the document in order to apply array updates.`); if (m[1] && !filters.has(m[1])) throw bad(`No array filter found for identifier '${m[1]}' in path '${path}'`); return v.flatMap((x, n) => (!m[1] || filters.get(m[1]!)!(x) ? [{ p: [...p, String(n)], v: x }] : [])) }
      return [{ p: [...p, k], v: v?.[k] }]
    })
    return list.map((x) => x.p)
  }
  for (const op of ops) {
    const spec = upd[op]
    if (!op.startsWith('$')) throw new MongoError('MongoInvalidArgumentError', 'Update document requires atomic operators')
    if (!isDoc(spec)) throw new MongoError('MongoServerError', `Modifiers operate on fields but we found type ${typeName(spec)} instead. For example: {$mod: {<field>: ...}} not {${op}: ${show(spec)}}`, 9)
    if (op === '$setOnInsert' && !o.inserting) continue
    for (const [path, arg] of Object.entries(spec)) {
      const clash = touched.find((t) => t === path || t.startsWith(path + '.') || path.startsWith(t + '.'))
      if (clash) throw new MongoError('MongoServerError', `Updating the path '${path}' would create a conflict at '${clash.length < path.length ? clash : path}'`, 40)
      touched.push(path)
      work.push({ op, path, arg })
    }
  }
  work.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
  for (const { op, path, arg } of work) for (const p of expand(path)) one(op, p, arg, path)
  if (doc._id !== undefined && !equal(out._id, doc._id)) throw new MongoError('MongoServerError', "Performing an update on the path '_id' would modify the immutable field '_id'", 66)
  return out
  function one(op: string, p: string[], arg: any, name: string) {
    const cur = p.reduce((v, k) => (v === undefined || v === null ? undefined : v[k]), out as any)
    const set = (v: any) => setPath(out, p, v)
    const list = (): any[] | undefined => { if (cur === undefined) return undefined; if (!Array.isArray(cur)) throw new MongoError('MongoServerError', op === '$push' ? `The field '${name}' must be an array but is of type ${typeName(cur)} in document {_id: ${show(doc._id)}}` : `Cannot apply ${op} to a non-array value`, 2); return cur }
    const number = () => { if (!isNum(arg)) throw new MongoError('MongoServerError', `Cannot ${op === '$inc' ? 'increment' : 'multiply'} with non-numeric argument: {${name}: ${show(arg)}}`, 14); if (cur !== undefined && !isNum(cur)) throw new MongoError('MongoServerError', `Cannot apply ${op} to a value of non-numeric type. {_id: ${show(doc._id)}} has the field '${p.at(-1)}' of non-numeric type ${typeName(cur)}`, 14) }
    switch (op) {
      case '$set': case '$setOnInsert': return set(clone(arg))
      case '$unset': return unsetPath(out, p)
      case '$inc': number(); return set(cur === undefined ? arg : tidy(num(cur) + num(arg)))
      case '$mul': number(); return set(cur === undefined ? 0 : tidy(num(cur) * num(arg)))
      case '$min': if (cur === undefined || compare(arg, cur) < 0) set(arg); return
      case '$max': if (cur === undefined || compare(arg, cur) > 0) set(arg); return
      case '$rename': if (cur !== undefined) { unsetPath(out, p); setPath(out, String(arg).split('.'), cur) } return
      case '$currentDate': return set(new Date())
      case '$push': {
        const a = [...(list() ?? [])], many = isDoc(arg) && '$each' in arg
        if (many) { const at = arg.$position ?? a.length; a.splice(at < 0 ? a.length + at : at, 0, ...clone(arg.$each)); if (arg.$sort !== undefined) a.sort(isDoc(arg.$sort) ? sorter(arg.$sort) : (x, y) => compare(x, y) * arg.$sort) } else a.push(clone(arg))
        return set(many && arg.$slice !== undefined ? slice(a, arg.$slice) : a)
      }
      case '$addToSet': { const a = [...(list() ?? [])]; for (const x of isDoc(arg) && '$each' in arg ? arg.$each : [arg]) if (!a.some((y) => equal(x, y))) a.push(clone(x)); return set(a) }
      case '$pop': { const a = list(); if (a) set(arg < 0 ? a.slice(1) : a.slice(0, -1)); return }
      case '$pullAll': { const a = list(); if (a) set(a.filter((x) => !arg.some((y: any) => equal(x, y)))); return }
      case '$pull': { const a = list(); if (!a) return; const t = isDoc(arg) && !isOps(arg) ? ((m) => (x: any) => isDoc(x) && m(x))(matcher(arg)) : ((c) => (x: any) => c([x]))(condition(arg)); return set(a.filter((x) => !t(x))) }
    }
    throw new MongoError('MongoServerError', `Unknown modifier: ${op}. Expected a valid update modifier or pipeline-style update specified as an array`, 9)
  }
}
const tidy = (n: number) => n
/** Sort by several fields. For an array field, the smallest (or largest) element decides. */
export function sorter(spec: Doc): (a: Doc, b: Doc) => number {
  const keys = Object.entries(spec).map(([k, d]) => ({ p: k.split('.'), d: d === -1 ? -1 : 1 }))
  const val = (doc: Doc, k: { p: string[]; d: number }) => { const v = reach(doc, k.p).flatMap((x) => (Array.isArray(x) ? (x.length ? x : [undefined]) : [x])); return v.length < 2 ? v[0] : v.reduce((a, b) => (compare(b, a) * k.d < 0 ? b : a)) }
  return (a, b) => { for (const k of keys) { const c = compare(val(a, k), val(b, k)); if (c) return c * k.d } return 0 }
}
/** The fields an upsert starts from: the equalities in the filter. */
export function seedFrom(filter: Doc): Doc {
  const out: Doc = {}
  const walk = (f: Doc) => { for (const [k, v] of Object.entries(f)) { if (k === '$and') v.forEach(walk); else if (!k.startsWith('$')) { if (!isOps(v) && !(v instanceof RegExp)) setPath(out, k.split('.'), clone(v)); else if (isDoc(v) && '$eq' in v) setPath(out, k.split('.'), clone(v.$eq)) } } }
  walk(filter)
  return out
}
