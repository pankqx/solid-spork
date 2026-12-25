// Collections, indexes, the query planner and the aggregation pipeline.
import { accumulate, dateAdd, evaluate, type Vars } from './expr'
import { applyUpdate, isOps, matcher, prune, project, schemaErrors, seedFrom, sorter } from './match'
import { clone, compare, type Doc, equal, getPath, isDoc, isNum, keyOf, MongoError, num, ObjectId, rank, reach, regExp, setPath, show } from './values'

const err = (m: string, code = 2) => new MongoError('MongoServerError', m, code)
interface Entry { k: any[]; d: Doc }
interface Bound { lo?: any; loInc?: boolean; hi?: any; hiInc?: boolean; pts?: any[]; type?: number; re?: string }
export interface Stats { keys: number; docs: number; n: number }
export interface StageTrace { stage: string; docs: Doc[]; count: number }

export class MIndex {
  entries: Entry[] | null = null
  multi = false
  constructor(public name: string, public key: Doc, public o: { unique?: boolean; sparse?: boolean; partialFilterExpression?: Doc; expireAfterSeconds?: number } = {}) {}
  get fields() { return Object.keys(this.key) }
  covers(d: Doc) { if (this.o.partialFilterExpression && !matcher(this.o.partialFilterExpression)(d)) return false; return !this.o.sparse || this.fields.some((f) => reach(d, f.split('.')).some((v) => v !== undefined)) }
  keysOf(d: Doc): any[][] {
    let out: any[][] = [[]]
    let arrays = 0
    for (const f of this.fields) {
      if (f === '$**') return [[JSON.stringify(d)]]
      const raw = reach(d, f.split('.'))
      let vals = raw.flatMap((v) => (Array.isArray(v) ? (v.length ? v : [undefined]) : [v]))
      if (raw.length > 1 || raw.some(Array.isArray)) { this.multi = true; arrays++; vals = [...new Map(vals.map((v) => [keyOf(v), v])).values()] }
      if (arrays > 1 && raw.some(Array.isArray)) throw err(`cannot index parallel arrays [${this.fields.join('] [')}]`, 171)
      out = out.flatMap((k) => vals.map((v) => [...k, v ?? null]))
    }
    return out
  }
  compare(a: any[], b: any[]) { const f = this.fields; for (let i = 0; i < f.length; i++) { const c = compare(a[i], b[i]) * (this.key[f[i]!] === -1 ? -1 : 1); if (c) return c } return 0 }
  list(docs: Doc[]): Entry[] {
    if (!this.entries) { this.multi = false; this.entries = docs.filter((d) => this.covers(d)).flatMap((d) => this.keysOf(d).map((k) => ({ k, d }))); const at = new Map(docs.map((d, i) => [d, i])); this.entries.sort((a, b) => this.compare(a.k, b.k) || at.get(a.d)! - at.get(b.d)!) }
    return this.entries
  }
}

interface Plan { index?: MIndex; reverse?: boolean; bounds: Bound[]; entries?: Entry[]; sorted: boolean; keys: number; covered?: boolean }

export class Collection {
  docs: Doc[] = []
  indexes: MIndex[] = [new MIndex('_id_', { _id: 1 }, { unique: true })]
  validator?: Doc
  constructor(public db: MongoDb, public name: string) {}
  private ids?: { docs: Doc[]; n: number; set: Set<string> }
  dirty() { for (const i of this.indexes) i.entries = null }
  private check(d: Doc, self?: Doc) {
    if (this.validator) { const f = this.validator; if (!matcher(f)(d)) { const e = err('Document failed validation', 121); (e as MongoError & { details?: string[] }).details = f.$jsonSchema ? schemaErrors(f.$jsonSchema, d) : undefined; throw e } }
    if (!self) { // a quick way for the common case, a new document with a new _id
      if (this.ids?.docs !== this.docs || this.ids.n !== this.docs.length) this.ids = { docs: this.docs, n: this.docs.length, set: new Set(this.docs.map((x) => keyOf(x._id))) }
    }
    for (const ix of this.indexes) if (ix.o.unique && ix.covers(d) && !(!self && ix.name === '_id_' && !this.ids!.set.has(keyOf(d._id)))) for (const k of ix.keysOf(d)) { const hit = this.docs.find((x) => x !== self && ix.covers(x) && ix.keysOf(x).some((y) => ix.compare(k, y) === 0)); if (hit) throw err(`E11000 duplicate key error collection: ${this.db.name}.${this.name} index: ${ix.name} dup key: { ${ix.fields.map((f, i) => `${f}: ${dupText(k[i])}`).join(', ')} }`, 11000) }
  }
  insert(d: Doc): any {
    if (!isDoc(d)) throw new MongoError('MongoInvalidArgumentError', 'Document must be an object')
    if (Array.isArray(d._id)) throw err("The '_id' value cannot be of type array", 53)
    const doc: Doc = '_id' in d ? clone(d) : { _id: new ObjectId(), ...clone(d) }
    this.check(doc)
    this.docs.push(doc); if (this.ids?.docs === this.docs) { this.ids.set.add(keyOf(doc._id)); this.ids.n++ } this.dirty(); this.db.touch(this)
    return doc._id
  }
  replace(old: Doc, next: Doc): boolean { if (show(old) === show(next)) return false; this.check(next, old); this.docs[this.docs.indexOf(old)] = next; this.dirty(); return true }
  remove(list: Doc[]) { const s = new Set(list); this.docs = this.docs.filter((d) => !s.has(d)); this.dirty() }

  // ---- planning ----
  private bounds(filter: Doc, field: string): Bound | undefined {
    const conds: any[] = []
    const walk = (f: Doc) => { for (const [k, v] of Object.entries(f)) { if (k === field) conds.push(v); else if (k === '$and') v.forEach(walk) } }
    walk(filter)
    const b: Bound = {}
    for (const c of conds) {
      if (c instanceof RegExp) { const m = /^\^([\w \-@]+)/.exec(c.source); if (m && !c.flags.includes('i')) { b.lo = m[1]; b.loInc = true; b.hi = m[1] + '\uffff'; b.hiInc = false; b.re = c.source } else { b.type = 4; b.re = c.source } continue }
      if (!isOps(c)) { b.pts = [c]; continue }
      for (const [op, v] of Object.entries(c)) {
        if (op === '$eq') b.pts = [v]
        else if (op === '$in' && !(v as any[]).some((x) => x instanceof RegExp)) b.pts ??= [...v as any[]].sort(compare)
        else if (op === '$gt' || op === '$gte') { b.lo = v; b.loInc = op === '$gte'; b.type = rank(v) }
        else if (op === '$lt' || op === '$lte') { b.hi = v; b.hiInc = op === '$lte'; b.type = rank(v) }
        else if (op === '$elemMatch' && isOps(v)) Object.assign(b, this.bounds({ [field]: v }, field))
        else if (op === '$all' && (v as any[]).length) b.pts = [(v as any[])[0]]
        else if (op === '$regex') Object.assign(b, this.bounds({ [field]: v instanceof RegExp ? v : regExp(v as string, (c as Doc).$options ?? '') }, field))
        else if (op === '$exists' && v) b.type ??= -1
      }
    }
    return Object.keys(b).length ? b : undefined
  }
  plan(filter: Doc, sort?: Doc, hint?: any, limit?: number): Plan {
    const none: Plan = { bounds: [], sorted: !sort || !Object.keys(sort).length, keys: 0 }
    const wantSort = sort && Object.keys(sort).length ? Object.entries(sort) : undefined
    if (hint) {
      if (isDoc(hint) && '$natural' in hint) return none
      const ix = this.indexes.find((i) => (typeof hint === 'string' ? i.name === hint : show(i.key) === show(hint)))
      if (!ix) throw err('error processing query: planner returned error :: caused by :: hint provided does not correspond to an existing index', 2)
      return this.scan(ix, filter, wantSort)
    }
    let best: Plan | undefined, cost = Infinity
    for (const ix of this.indexes) {
      if (ix.o.partialFilterExpression && !Object.entries(ix.o.partialFilterExpression).every(([k, v]) => k in filter && show(filter[k]) === show(v))) continue
      if (ix.o.sparse && !this.bounds(filter, ix.fields[0]!)) continue
      const p = this.scan(ix, filter, wantSort)
      if (!p.bounds[0] && !(wantSort && p.sorted)) continue
      const sortCost = p.sorted ? 0 : p.keys * 0.3 + 1
      const c = (p.sorted && limit ? Math.min(p.keys, limit * 4) : p.keys) * (p.bounds[0] ? 1 : 1.5) + sortCost - ix.fields.filter((_, i) => p.bounds[i]).length * 0.01
      if (c < cost) { best = p; cost = c }
    }
    return best ?? none
  }
  private scan(ix: MIndex, filter: Doc, wantSort?: [string, any][]): Plan {
    const bounds = ix.fields.map((f) => this.bounds(filter, f)) as Bound[]
    let points = 0
    while (bounds[points]?.pts?.length === 1) points++
    const list = ix.list(this.docs)
    const entries = list.filter((e) => bounds.every((b, i) => !b || inside(e.k[i], b)))
    let sorted = !wantSort, reverse = false
    if (wantSort) for (const flip of [1, -1]) {
      let at = 0
      const ok = wantSort.every(([k, d]) => { while (at < points && ix.fields[at] !== k) at++; const f = ix.fields[at]; const good = f === k && ix.key[f] === d * flip; at++; return good || ix.fields.slice(0, points).includes(k) })
      if (ok && !(ix.multi && bounds.some(Boolean))) { sorted = true; reverse = flip === -1; break }
    }
    return { index: ix, bounds, entries: reverse ? [...entries].reverse() : entries, sorted, reverse, keys: entries.length }
  }
  find(filter: Doc = {}, o: FindOpts = {}, stats?: Stats): Doc[] {
    const test = matcher(filter)
    const plan = this.plan(filter, o.sort, o.hint, o.limit)
    const s = stats ?? { keys: 0, docs: 0, n: 0 }
    const stop = plan.sorted && o.limit ? o.limit + (o.skip ?? 0) : Infinity
    let out: Doc[] = []
    const covered = plan.index && this.isCovered(plan.index, filter, o.projection) && !plan.index.multi
    // Every separate value in an $in costs one more key: the one that shows its run has ended.
    if (plan.bounds[0]?.pts && plan.bounds[0].pts.length > 1 && stop === Infinity) s.keys += plan.bounds[0].pts.length
    if (plan.entries) { const seen = new Set<Doc>(); for (const e of plan.entries) { if (out.length >= stop) break; s.keys++; if (seen.has(e.d)) continue; seen.add(e.d); if (!covered) s.docs++; if (test(e.d)) out.push(e.d) } }
    else for (const d of this.docs) { if (out.length >= stop) break; s.docs++; if (test(d)) out.push(d) }
    if (!plan.sorted) out = [...out].sort(sorter(o.sort!))
    if (o.skip || o.limit) out = out.slice(o.skip ?? 0, o.limit ? (o.skip ?? 0) + Math.abs(o.limit) : undefined)
    s.n = out.length
    return out
  }
  private isCovered(ix: MIndex, filter: Doc, p?: Doc) {
    if (!p) return false
    const keep = Object.entries(p).filter(([, v]) => v === 1 || v === true).map(([k]) => k)
    if (!keep.length || (p._id !== 0 && p._id !== false && !ix.fields.includes('_id'))) return false
    return [...keep, ...Object.keys(filter)].every((f) => ix.fields.includes(f))
  }
  explain(filter: Doc, o: FindOpts, verbose: boolean): Doc {
    const plan = this.plan(filter, o.sort, o.hint, o.limit), s: Stats = { keys: 0, docs: 0, n: 0 }
    this.find(filter, o, s)
    let w: Doc
    const byId = plan.index?.name === '_id_' && plan.bounds[0]?.pts?.length === 1 && Object.keys(filter).length === 1 && !o.sort && !isOps(filter._id)
    if (byId) w = { stage: 'IDHACK' }
    else if (plan.index) {
      const ix = plan.index, scan: Doc = { stage: 'IXSCAN', keyPattern: ix.key, indexName: ix.name, isMultiKey: ix.multi, direction: plan.reverse ? 'backward' : 'forward', indexBounds: Object.fromEntries(ix.fields.map((f, i) => [f, boundText(plan.bounds[i], (ix.key[f] === -1) !== !!plan.reverse)])) }
      const rest = Object.keys(filter).some((k) => !ix.fields.includes(k))
      w = this.isCovered(ix, filter, o.projection) && !ix.multi ? { stage: 'PROJECTION_COVERED', transformBy: o.projection, inputStage: scan } : { stage: 'FETCH', ...(rest ? { filter: Object.fromEntries(Object.entries(filter).filter(([k]) => !ix.fields.includes(k))) } : {}), inputStage: scan }
    } else w = { stage: 'COLLSCAN', ...(Object.keys(filter).length ? { filter } : {}), direction: 'forward' }
    if (!plan.sorted) w = { stage: 'SORT', sortPattern: o.sort, inputStage: w }
    if (o.limit && plan.sorted) w = { stage: 'LIMIT', limitAmount: o.limit, inputStage: w }
    return { queryPlanner: { namespace: `${this.db.name}.${this.name}`, winningPlan: w, rejectedPlans: [] }, ...(verbose ? { executionStats: { executionSuccess: true, nReturned: s.n, totalKeysExamined: s.keys, totalDocsExamined: s.docs } } : {}), ok: 1 }
  }

  // ---- writing ----
  update(filter: Doc, upd: any, o: Doc = {}, many = false, replacing = false): Doc {
    if (!isDoc(filter)) throw new MongoError('MongoInvalidArgumentError', 'Selector must be a plain object')
    if (replacing ? isOps(upd) : !Array.isArray(upd) && !isOps(upd)) throw new MongoError('MongoInvalidArgumentError', replacing ? 'Replacement document must not contain atomic operators' : 'Update document requires atomic operators')
    const hits = this.find(filter, { ...(o.sort ? { sort: o.sort } : {}), ...(many ? {} : { limit: 1 }) })
    let modified = 0
    for (const d of hits) { const n = this.changed(d, filter, upd, o, replacing); if (this.replace(d, n)) modified++ }
    let upsertedId: any = null
    if (!hits.length && o.upsert) { const base = seedFrom(filter); const n = replacing ? { ...('_id' in base ? { _id: base._id } : {}), ...upd } : Array.isArray(upd) ? this.changed(base, filter, upd, o, false) : applyUpdate(base, upd, { filter, arrayFilters: o.arrayFilters, inserting: true }); upsertedId = this.insert(n) }
    return { acknowledged: true, insertedId: upsertedId, matchedCount: hits.length, modifiedCount: modified, upsertedCount: upsertedId === null ? 0 : 1 }
  }
  changed(d: Doc, filter: Doc, upd: any, o: Doc, replacing: boolean): Doc {
    if (replacing) { if ('_id' in upd && !equal(upd._id, d._id)) throw err("After applying the update, the (immutable) field '_id' was found to have been altered to _id: " + show(upd._id), 66); return { _id: d._id, ...clone(upd) } }
    if (Array.isArray(upd)) return this.db.pipeline([clone(d)], upd, this)[0]!
    return applyUpdate(d, upd, { filter, arrayFilters: o.arrayFilters })
  }
  createIndex(key: Doc, o: Doc = {}): string {
    if (!isDoc(key) || !Object.keys(key).length) throw new MongoError('MongoInvalidArgumentError', 'Index keys cannot be empty')
    const name = o.name ?? Object.entries(key).map(([k, v]) => `${k}_${v}`).join('_')
    const same = this.indexes.find((i) => show(i.key) === show(key))
    if (same) { if (!!same.o.unique !== !!o.unique && !(key._id && Object.keys(key).length === 1)) throw err(`An equivalent index already exists with the same name but different options. Requested index: { v: 2, unique: ${!!o.unique}, key: ${show(key)}, name: "${name}" }`, 85); return same.name }
    const ix = new MIndex(name, key, o as MIndex['o'])
    if (o.unique) { const seen = new Set<string>(); for (const d of this.docs) if (ix.covers(d)) for (const k of ix.keysOf(d)) { const s = k.map(keyOf).join('|'); if (seen.has(s)) throw err(`E11000 duplicate key error collection: ${this.db.name}.${this.name} index: ${name} dup key: { ${ix.fields.map((f, i) => `${f}: ${dupText(k[i])}`).join(', ')} }`, 11000); seen.add(s) } }
    ix.list(this.docs)
    this.indexes.push(ix); this.db.touch(this)
    return name
  }
}
export interface FindOpts { sort?: Doc; limit?: number; skip?: number; projection?: Doc; hint?: any }
const dupText = (v: any) => (typeof v === 'string' ? `"${v}"` : show(v))
function inside(v: any, b: Bound): boolean {
  if (b.pts) return b.pts.some((p) => rank(p) === rank(v) && equal(p, v))
  if (b.type === -1) return true
  if (b.type !== undefined && rank(v) !== b.type) return false
  if (b.lo !== undefined) { if (rank(v) !== rank(b.lo)) return false; const c = compare(v, b.lo); if (c < 0 || (c === 0 && !b.loInc)) return false }
  if (b.hi !== undefined) { if (rank(v) !== rank(b.hi)) return false; const c = compare(v, b.hi); if (c > 0 || (c === 0 && !b.hiInc)) return false }
  return true
}
function boundText(b: Bound | undefined, desc: boolean): string[] {
  const t = (v: any) => (typeof v === 'string' ? `"${v.replace('\uffff', '')}"` : v instanceof Date ? `new Date(${v.getTime()})` : isNum(v) && Number.isInteger(num(v)) ? `${num(v)}` : show(v))
  if (!b || b.type === -1) return [desc ? '[MaxKey, MinKey]' : '[MinKey, MaxKey]']
  if (b.pts) { const p = b.pts.map((x) => `[${t(x)}, ${t(x)}]`); return desc ? p.reverse() : p }
  const ends: Record<number, [string, string]> = { 3: ['-inf', 'inf'], 4: ['""', '{}'], 10: ['new Date(-9223372036854775808)', 'new Date(9223372036854775807)'] }
  const e = ends[b.type ?? rank(b.lo)] ?? ['MinKey', 'MaxKey']
  const isStr = (b.type ?? rank(b.lo)) === 4
  const lo = b.lo === undefined ? '[' + e[0] : (b.loInc ? '[' : '(') + t(b.lo), hi = b.hi === undefined ? e[1] + (isStr ? ')' : ']') : t(b.re ? b.hi.replace('\uffff', '').replace(/.$/, (c: string) => String.fromCharCode(c.charCodeAt(0) + 1)) : b.hi) + (b.hiInc ? ']' : ')')
  const out = [desc ? `${hi.at(-1) === ']' ? '[' : '('}${hi.slice(0, -1)}, ${lo.slice(1)}${lo[0] === '[' ? ']' : ')'}` : `${lo}, ${hi}`]
  if (b.re) out.push(`[/${b.re}/, /${b.re}/]`)
  return out
}

export class MongoDb {
  colls = new Map<string, Collection>()
  txn?: Map<string, { docs: Doc[]; indexes: MIndex[] }>
  constructor(public name = 'test') {}
  coll(n: string): Collection { return this.colls.get(n) ?? new Collection(this, n) }
  /** A collection comes into being with its first document or index. */
  touch(c: Collection) { if (!this.colls.has(c.name)) this.colls.set(c.name, c) }
  begin() { this.txn = new Map([...this.colls].map(([n, c]) => [n, { docs: [...c.docs], indexes: [...c.indexes] }])) }
  abort() { if (!this.txn) return; for (const [n, c] of this.colls) { const s = this.txn.get(n); if (!s) this.colls.delete(n); else { c.docs = s.docs; c.indexes = s.indexes; c.dirty() } } this.txn = undefined }

  /** Run a pipeline over some documents. `trace` collects what comes out of every stage. */
  pipeline(docs: Doc[], stages: Doc[], from: Collection, trace?: StageTrace[], vars: Vars = {}): Doc[] {
    if (!Array.isArray(stages)) throw new MongoError('MongoInvalidArgumentError', 'Argument "pipeline" must be an array of aggregation stages')
    let cur = docs
    stages.forEach((s, i) => {
      const ks = isDoc(s) ? Object.keys(s) : []
      if (ks.length !== 1) throw err('A pipeline stage specification object must contain exactly one field.', 40323)
      cur = this.stage(ks[0]!, s[ks[0]!], cur, from, vars, i)
      trace?.push({ stage: ks[0]!, docs: cur.slice(0, 30), count: cur.length })
    })
    return cur
  }
  private stage(op: string, a: any, docs: Doc[], from: Collection, vars: Vars, at: number): Doc[] {
    const ev = (e: any, d: Doc) => evaluate(e, d, vars)
    switch (op) {
      case '$match': { if (!isDoc(a)) throw err('the match filter must be an expression in an object', 15959); const t = matcher(bind(a, vars)); return docs.filter(t) }
      case '$project': { if (!isDoc(a) || !Object.keys(a).length) throw err('Invalid $project :: caused by :: projection specification must have at least one field', 51272); return docs.map((d) => shape(d, a, vars)) }
      case '$addFields': case '$set': return docs.map((d) => { const o = clone(d); for (const [k, e] of Object.entries(a)) { const v = nested(e, d, vars, getPath(d, k.split('.'))); if (v === undefined) prune(o, k.split('.')); else deepSet(o, k.split('.'), v) } return o })
      case '$unset': return docs.map((d) => { const o = clone(d); for (const k of [a].flat()) prune(o, k.split('.')); return o })
      case '$sort': return [...docs].sort(sorter(a))
      case '$limit': if (!(a > 0)) throw err('the limit must be positive', 15958); return docs.slice(0, a)
      case '$skip': return docs.slice(a)
      case '$count': return docs.length ? [{ [a]: docs.length }] : []
      case '$sample': return [...docs].sort(() => Math.random() - 0.5).slice(0, a.size)
      case '$unwind': {
        const o = typeof a === 'string' ? { path: a } as Doc : a
        if (!String(o.path).startsWith('$')) throw err(`path option to $unwind stage should be prefixed with a '$': ${o.path}`, 28818)
        const p = o.path.slice(1).split('.')
        return docs.flatMap((d) => {
          const v = getPath(d, p)
          const put = (x: any, i: number | null) => { const n = clone(d); if (x === undefined) prune(n, p); else setPath(n, p, x); if (o.includeArrayIndex) n[o.includeArrayIndex] = i; return n }
          if (Array.isArray(v)) return v.length ? v.map((x, i) => put(x, i)) : o.preserveNullAndEmptyArrays ? [put(undefined, null)] : []
          return v === undefined || v === null ? (o.preserveNullAndEmptyArrays ? [put(v, null)] : []) : [put(v, null)]
        })
      }
      case '$group': return this.group(a, docs, vars)
      case '$sortByCount': return this.group({ _id: a, count: { $sum: 1 } }, docs, vars).sort((x, y) => y.count - x.count)
      case '$replaceRoot': case '$replaceWith': return docs.map((d) => { const v = ev(op === '$replaceRoot' ? a.newRoot : a, d); if (!isDoc(v)) throw err(`'newRoot' expression must evaluate to an object, but resulting value was: ${show(v)}`, 40228); return v })
      case '$facet': return [Object.fromEntries(Object.entries(a).map(([k, p]) => [k, this.pipeline(docs, p as Doc[], from, undefined, vars)]))]
      case '$bucket': { const b = a.boundaries, out = a.output ?? { count: { $sum: 1 } }; const find = (d: Doc) => { const v = ev(a.groupBy, d); for (let i = 0; i < b.length - 1; i++) if (compare(v, b[i]) >= 0 && compare(v, b[i + 1]) < 0) return b[i]; if (!('default' in a)) throw err('$switch could not find a matching branch for an input, and no default was specified.', 40066); return a.default }; const g = new Map<string, { id: any; docs: Doc[] }>(); for (const d of docs) { const id = find(d), k = keyOf(id); if (!g.has(k)) g.set(k, { id, docs: [] }); g.get(k)!.docs.push(d) } return [...g.values()].sort((x, y) => compare(x.id, y.id)).map((x) => ({ _id: x.id, ...this.fold(out, x.docs, vars) })) }
      case '$bucketAuto': { const s = docs.map((d) => ({ d, v: ev(a.groupBy, d) })).sort((x, y) => compare(x.v, y.v)), size = Math.max(1, Math.round(s.length / a.buckets)), out: Doc[] = []; for (let i = 0; i < s.length && out.length < a.buckets;) { let j = out.length === a.buckets - 1 ? s.length : Math.min(s.length, i + size); while (j < s.length && equal(s[j]!.v, s[j - 1]!.v)) j++; out.push({ _id: { min: s[i]!.v, max: s[Math.min(j, s.length - 1)]!.v }, ...this.fold(a.output ?? { count: { $sum: 1 } }, s.slice(i, j).map((x) => x.d), vars) }); i = j } return out }
      case '$lookup': {
        const other = this.coll(a.from)
        if (a.localField !== undefined && !a.pipeline) { const lp = a.localField.split('.'), fp = a.foreignField.split('.'); const idx = new Map<string, Doc[]>(); for (const d of other.docs) for (const k of new Set(reach(d, fp).flatMap((v) => (Array.isArray(v) ? v : [v])).map(keyOf))) { const l = idx.get(k); if (l) l.push(d); else idx.set(k, [d]) } return docs.map((d) => { const seen = new Set<Doc>(); for (const v of reach(d, lp).flatMap((x) => (Array.isArray(x) ? x : [x]))) for (const m of idx.get(keyOf(v)) ?? []) seen.add(m); const o = clone(d); deepSet(o, a.as.split('.'), other.docs.filter((x) => seen.has(x)).map(clone)); return o }) }
        return docs.map((d) => { const v: Vars = { ...vars }; for (const [k, e] of Object.entries(a.let ?? {})) v[k] = ev(e, d) ?? null; let base = other.docs; if (a.localField !== undefined) { const mine = reach(d, a.localField.split('.')).flatMap((x) => (Array.isArray(x) ? x : [x])); base = base.filter((x) => reach(x, a.foreignField.split('.')).flatMap((y) => (Array.isArray(y) ? y : [y])).some((y) => mine.some((m) => equal(m, y)))) } const o = clone(d); deepSet(o, a.as.split('.'), this.pipeline(base.map(clone), a.pipeline, other, undefined, v)); return o })
      }
      case '$graphLookup': { const other = this.coll(a.from); return docs.map((d) => { let front = [ev(a.startWith, d)].flat(); const found = new Map<string, Doc>(); for (let depth = 0; front.length && depth <= (a.maxDepth ?? 100); depth++) { const next: any[] = []; for (const x of other.docs) if (!found.has(keyOf(x._id)) && (!a.restrictSearchWithMatch || matcher(a.restrictSearchWithMatch)(x)) && reach(x, a.connectToField.split('.')).flatMap((y) => (Array.isArray(y) ? y : [y])).some((y) => front.some((f) => equal(f, y)))) { found.set(keyOf(x._id), { ...clone(x), ...(a.depthField ? { [a.depthField]: depth } : {}) }); next.push(...[getPath(x, a.connectFromField.split('.'))].flat()) } front = next.filter((v) => v !== undefined && v !== null) } return { ...clone(d), [a.as]: [...found.values()] } }) }
      case '$unionWith': { const c = this.coll(typeof a === 'string' ? a : a.coll); return [...docs, ...this.pipeline(c.docs.map(clone), typeof a === 'string' ? [] : a.pipeline ?? [], c)] }
      case '$setWindowFields': return this.windows(a, docs, vars)
      case '$out': { const c = new Collection(this, typeof a === 'string' ? a : a.coll); for (const d of docs) c.insert(d); this.colls.set(c.name, c); return [] }
      case '$merge': { const c = this.coll(typeof a === 'string' ? a : isDoc(a.into) ? a.into.coll : a.into ?? a); this.touch(c); const on = [a.on ?? '_id'].flat() as string[]; for (const d of docs) { const f = Object.fromEntries(on.map((k) => [k, getPath(d, k.split('.'))])); const hit = c.find(f)[0]; const m = a.whenMatched ?? 'merge'; if (!hit) { if ((a.whenNotMatched ?? 'insert') === 'insert') c.insert(d); else if (a.whenNotMatched === 'fail') throw err('$merge could not find a matching document in the target collection', 13113) } else if (Array.isArray(m)) c.replace(hit, this.pipeline([clone(hit)], m, c, undefined, { new: d })[0]!); else if (m === 'merge') c.replace(hit, { ...clone(hit), ...clone(d), _id: hit._id }); else if (m === 'replace') c.replace(hit, { ...clone(d), _id: hit._id }); else if (m === 'fail') throw err('E11000 duplicate key error', 11000) } return [] }
      case '$densify': case '$fill': case '$geoNear': case '$search': case '$vectorSearch': throw err(`${op} works in a real MongoDB, but not in Baori's engine yet`)
    }
    void at
    throw err(`Unrecognized pipeline stage name: '${op}'`, 40324)
  }
  private group(a: Doc, docs: Doc[], vars: Vars): Doc[] {
    if (!isDoc(a) || !('_id' in a)) throw err('a group specification must include an _id', 15955)
    const g = new Map<string, { id: any; docs: Doc[] }>()
    for (const d of docs) { const id = evaluate(a._id, d, vars) ?? null, k = keyOf(id); const x = g.get(k); if (x) x.docs.push(d); else g.set(k, { id, docs: [d] }) }
    const spec = Object.fromEntries(Object.entries(a).filter(([k]) => k !== '_id'))
    return [...g.values()].map((x) => ({ _id: x.id, ...this.fold(spec, x.docs, vars) }))
  }
  private fold(spec: Doc, docs: Doc[], vars: Vars): Doc {
    const out: Doc = {}
    for (const [k, s] of Object.entries(spec)) {
      if (!isOps(s)) throw err(`The field '${k}' must be an accumulator object`, 40234)
      out[k] = this.acc(Object.keys(s)[0]!, Object.values(s)[0], docs, vars)
    }
    return out
  }
  private acc(op: string, e: any, docs: Doc[], vars: Vars): any {
    const vals = () => docs.map((d) => evaluate(e, d, vars))
    const nth = (list: Doc[], out: any, n?: any) => { const r = list.map((d) => evaluate(out, d, vars) ?? null); return n === undefined ? r[0] ?? null : r.slice(0, evaluate(n, {}, vars)) }
    switch (op) {
      case '$push': return vals().filter((v) => v !== undefined)
      case '$addToSet': return [...new Map(vals().filter((v) => v !== undefined).map((v) => [keyOf(v), v])).values()]
      case '$first': return vals()[0] ?? null
      case '$last': return vals().at(-1) ?? null
      case '$count': return docs.length
      case '$mergeObjects': return Object.assign({}, ...vals())
      case '$top': return nth([...docs].sort(sorter(e.sortBy)), e.output); case '$topN': return nth([...docs].sort(sorter(e.sortBy)), e.output, e.n)
      case '$bottom': return nth([...docs].sort(sorter(e.sortBy)).reverse(), e.output); case '$bottomN': return nth([...docs].sort(sorter(e.sortBy)).slice(-evaluate(e.n, {})), e.output, e.n)
      case '$firstN': return nth(docs, e.input, e.n); case '$lastN': return docs.slice(-e.n).map((d) => evaluate(e.input, d, vars))
      case '$maxN': return docs.map((d) => evaluate(e.input, d, vars)).filter((v) => v != null).sort((x, y) => compare(y, x)).slice(0, e.n); case '$minN': return docs.map((d) => evaluate(e.input, d, vars)).filter((v) => v != null).sort(compare).slice(0, e.n)
      case '$median': { const n = docs.map((d) => evaluate(e.input, d, vars)).filter(isNum).map(num).sort((x, y) => x - y); return n.length ? n[Math.ceil(n.length / 2) - 1] : null }
    }
    return accumulate(op, vals())
  }
  private windows(a: Doc, docs: Doc[], vars: Vars): Doc[] {
    const parts = new Map<string, Doc[]>()
    for (const d of docs) { const k = keyOf(a.partitionBy === undefined ? null : evaluate(a.partitionBy, d, vars)); const p = parts.get(k); if (p) p.push(d); else parts.set(k, [d]) }
    const out: Doc[] = []
    const keyField = a.sortBy && Object.keys(a.sortBy)[0]
    for (const [, p0] of [...parts].sort((x, y) => (x[0] < y[0] ? -1 : 1))) {
      const p = a.sortBy ? [...p0].sort(sorter(a.sortBy)) : p0
      const same = (i: number, j: number) => !a.sortBy || sorter(a.sortBy)(p[i]!, p[j]!) === 0
      let rk = 1, dense = 1
      p.forEach((d, i) => {
        if (i && !same(i, i - 1)) { rk = i + 1; dense++ }
        const o = clone(d)
        for (const [k, s] of Object.entries(a.output as Doc)) {
          const op = Object.keys(s).find((x) => x !== 'window')!, w = s.window
          let v: any
          if (op === '$rank') v = rk; else if (op === '$denseRank') v = dense; else if (op === '$documentNumber') v = i + 1
          else if (op === '$shift') { const t = p[i + s.$shift.by]; v = t ? evaluate(s.$shift.output, t, vars) : s.$shift.default ?? null }
          else {
            let list = p
            if (w?.documents) { const [lo, hi] = w.documents.map((b: any, n: number) => (b === 'unbounded' ? (n ? p.length - 1 : 0) : b === 'current' ? i : i + b)); list = p.slice(Math.max(0, lo), Math.max(0, hi + 1)) }
            else if (w?.range) { const base = getPath(d, keyField!.split('.')); const edge = (b: any, n: number) => (b === 'unbounded' ? (n ? Infinity : -Infinity) : b === 'current' ? 0 : b); const [lo, hi] = w.range.map(edge); list = p.filter((x) => { const y = getPath(x, keyField!.split('.')); if (w.unit) { const t = y.getTime(); return t >= (lo === -Infinity ? lo : dateAdd(base, w.unit, lo).getTime()) && t <= (hi === Infinity ? hi : dateAdd(base, w.unit, hi).getTime()) } return num(y) - num(base) >= lo && num(y) - num(base) <= hi }) }
            v = this.acc(op, s[op], list, vars)
          }
          deepSet(o, k.split('.'), v)
        }
        out.push(o)
      })
    }
    return out
  }
}
/** $match inside a $lookup pipeline can use the variables from "let" through $expr. */
function bind(f: Doc, vars: Vars): Doc { if (!('$expr' in f) || !Object.keys(vars).length) return f; const swap = (e: any): any => (typeof e === 'string' && e.startsWith('$$') && e.slice(2).split('.')[0]! in vars ? { $literal: getPath(vars, e.slice(2).split('.')) } : Array.isArray(e) ? e.map(swap) : isDoc(e) ? Object.fromEntries(Object.entries(e).map(([k, v]) => [k, swap(v)])) : e); return { ...f, $expr: swap(f.$expr) } }
function deepSet(o: any, path: string[], v: any): void { const k = path[0]!; if (Array.isArray(o)) { o.forEach((x) => isDoc(x) && deepSet(x, path, v)); return } if (path.length === 1) { o[k] = v; return } if (!isDoc(o[k]) && !Array.isArray(o[k])) o[k] = {}; deepSet(o[k], path.slice(1), v) }
function nested(e: any, d: Doc, vars: Vars, cur: any): any { if (isDoc(e) && !isOps(e) && Object.keys(e).length) { const o = isDoc(cur) ? clone(cur) : {}; for (const [k, x] of Object.entries(e)) { const v = nested(x, d, vars, isDoc(cur) ? cur[k] : undefined); if (v !== undefined) deepSet(o, k.split('.'), v) } return o } return evaluate(e, d, vars) }
function shape(d: Doc, spec: Doc, vars: Vars): Doc {
  const flat: Doc = {}
  const walk = (s: Doc, pre: string) => { for (const [k, v] of Object.entries(s)) if (isDoc(v) && !isOps(v) && Object.keys(v).length) walk(v, pre + k + '.'); else flat[pre + k] = v }
  walk(spec, '')
  const inc = (v: any) => v === 1 || v === true || (typeof v === 'number' && v !== 0), exc = (v: any) => v === 0 || v === false
  const computed = Object.fromEntries(Object.entries(flat).filter(([, v]) => !inc(v) && !exc(v)))
  const rest = Object.fromEntries(Object.entries(flat).filter(([, v]) => inc(v) || exc(v)))
  const onlyDrop = Object.entries(rest).every(([k, v]) => exc(v) && (k !== '_id' || !Object.keys(computed).length)) && !Object.keys(computed).length
  const out = onlyDrop ? project(d, rest) : Object.keys(rest).some((k) => inc(rest[k])) ? project(d, rest) : exc(rest._id) ? {} : { ...('_id' in d ? { _id: clone(d._id) } : {}) }
  for (const [k, e] of Object.entries(computed)) { const v = evaluate(e, d, vars); if (v !== undefined) deepSet(out, k.split('.'), v) }
  return out
}
