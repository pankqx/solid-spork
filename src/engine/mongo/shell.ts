// A small, safe JavaScript interpreter: enough to type what you would type into mongosh, and nothing more.
// Nothing here uses eval, so a lab can never run code outside the lab.
import { Collection, type FindOpts, MongoDb, type StageTrace } from './engine'
import { matcher, project } from './match'
import { clone, compare, Decimal, type Doc, isDoc, keyOf, MongoError, ObjectId, reach, show, regExp } from './values'

export type MResult =
  | { k: 'docs'; docs: Doc[]; sql: string; stats?: { keys: number; docs: number }; more?: boolean }
  | { k: 'value'; v: any; sql: string }
  | { k: 'print'; text: string }
  | { k: 'err'; type: string; msg: string; sql: string; details?: string[] }

type Node = any
interface T { t: 'id' | 'num' | 'str' | 'op' | 're' | 'tpl' | 'end'; v: any; at: number; end: number; nl: boolean }
const syntax = (src: string, at: number, m = 'Unexpected token') => new MongoError('SyntaxError', `${m} (${src.slice(0, at).split('\n').length}:${at - src.lastIndexOf('\n', at - 1) - 1})`)
const OPS = ['===', '!==', '...', '=>', '==', '!=', '<=', '>=', '&&', '||', '??', '?.', '++', '--', '+=', '-=', '*=', '**']

function lex(s: string): T[] {
  const out: T[] = []
  let i = 0, nl = false
  const push = (t: T['t'], v: any, at: number) => { out.push({ t, v, at, end: i, nl }); nl = false }
  while (i < s.length) {
    const c = s[i]!, at = i
    if (c === '\n') { nl = true; i++; continue }
    if (/\s/.test(c)) { i++; continue }
    if (s.startsWith('//', i)) { while (i < s.length && s[i] !== '\n') i++; continue }
    if (s.startsWith('/*', i)) { const e = s.indexOf('*/', i); i = e < 0 ? s.length : e + 2; continue }
    if (c === '"' || c === "'") { let v = ''; i++; for (;;) { if (i >= s.length || s[i] === '\n') throw syntax(s, at, 'Unterminated string constant.'); if (s[i] === '\\') { const n = s[i + 1]!; v += ({ n: '\n', t: '\t' } as Doc)[n] ?? n; i += 2 } else if (s[i] === c) { i++; break } else v += s[i++] } push('str', v, at); continue }
    if (c === '`') { const parts: any[] = []; let v = ''; i++; for (;;) { if (i >= s.length) throw syntax(s, at, 'Unterminated template.'); if (s[i] === '`') { i++; break } if (s.startsWith('${', i)) { let d = 1, j = i + 2; while (d && j < s.length) { if (s[j] === '{') d++; if (s[j] === '}') d--; j++ } parts.push(v, new P(s.slice(i + 2, j - 1)).expr()); v = ''; i = j } else v += s[i++] } parts.push(v); push('tpl', parts, at); continue }
    const n = /^(0x[\da-f]+|\d[\d_]*\.?\d*(e[+-]?\d+)?|\.\d+)/i.exec(s.slice(i, i + 40))
    if (n) { i += n[0].length; push('num', Number(n[0].replace(/_/g, '')), at); continue }
    const w = /^[\p{L}_$][\p{L}\p{N}_$]*/u.exec(s.slice(i, i + 200))
    if (w) { i += w[0].length; push('id', w[0], at); continue }
    const prev = out.at(-1)
    if (c === '/' && (!prev || (prev.t === 'op' && ![')', ']', '}'].includes(prev.v)))) { const m = /^\/((?:\\.|\[(?:\\.|[^\]])*\]|[^/\\\n[])+)\/([a-z]*)/.exec(s.slice(i)); if (!m) throw syntax(s, at, 'Unterminated regular expression.'); i += m[0].length; try { push('re', regExp(m[1]!, m[2]), at) } catch (e) { if (e instanceof MongoError) throw e; throw syntax(s, at, 'Invalid regular expression') } continue }
    const op = OPS.find((o) => s.startsWith(o, i)) ?? c
    if (!'{}[]().,;:?=+-*/%<>!&|'.includes(op[0]!)) throw syntax(s, at, `Unexpected character '${c}'.`)
    i += op.length; push('op', op, at)
  }
  out.push({ t: 'end', v: '', at: s.length, end: s.length, nl })
  return out
}

class P {
  ts: T[]; i = 0
  constructor(public s: string) { this.ts = lex(s) }
  get t() { return this.ts[this.i]! }
  is(v: string) { const t = this.t; return (t.t === 'op' || t.t === 'id') && t.v === v }
  eat(v: string) { if (this.is(v)) { this.i++; return true } return false }
  need(v: string) { if (!this.eat(v)) this.bad() }
  bad(): never { throw syntax(this.s, this.t.at, this.t.t === 'end' ? 'Unexpected end of input' : `Unexpected token, found "${this.s.slice(this.t.at, this.t.end)}"`) }
  id(): string { if (this.t.t !== 'id') this.bad(); return this.ts[this.i++]!.v }
  program(): { n: Node; src: string }[] {
    const out: { n: Node; src: string }[] = []
    for (;;) {
      while (this.eat(';'));
      if (this.t.t === 'end') return out
      const at = this.t.at
      const cmd = /^(show|use|it)$/.test(this.t.v) && this.t.t === 'id' && !['(', '.', '='].includes(this.ts[this.i + 1]!.v)
      if (cmd) { const w = this.id(); const rest = this.t.t === 'id' && !this.t.nl ? this.id() : ''; out.push({ n: { k: 'cmd', w, rest }, src: `${w} ${rest}`.trim() }); continue }
      const n = this.stmt()
      out.push({ n, src: this.s.slice(at, this.ts[this.i - 1]!.end) })
    }
  }
  end() { if (!this.eat(';') && this.t.t !== 'end' && !this.is('}') && !this.t.nl) this.bad() }
  block(): Node[] { if (!this.eat('{')) return [this.stmt()]; const b: Node[] = []; while (!this.eat('}')) { if (this.eat(';')) continue; b.push(this.stmt()) } return b }
  stmt(): Node {
    if (this.is('let') || this.is('const') || this.is('var')) { const n = this.decl(); this.end(); return n }
    if (this.is('{')) return { k: 'block', b: this.block() }
    if (this.eat('if')) { this.need('('); const c = this.expr(); this.need(')'); const a = this.block(); this.eat(';'); return { k: 'if', c, a, b: this.eat('else') ? this.block() : [] } }
    if (this.eat('while')) { this.need('('); const c = this.expr(); this.need(')'); return { k: 'for', c, b: this.block() } }
    if (this.eat('for')) {
      this.need('(')
      const save = this.i
      if (this.is('let') || this.is('const') || this.is('var')) { this.i++; const v = this.id(); if (this.eat('of')) { const o = this.expr(); this.need(')'); return { k: 'of', v, o, b: this.block() } } this.i = save }
      const a = this.is(';') ? undefined : this.is('let') || this.is('var') ? this.decl() : this.expr(); this.need(';')
      const c = this.is(';') ? undefined : this.expr(); this.need(';')
      const u = this.is(')') ? undefined : this.expr(); this.need(')')
      return { k: 'for', a, c, u, b: this.block() }
    }
    if (this.eat('return')) { const e = this.is(';') || this.is('}') ? undefined : this.expr(); this.end(); return { k: 'ret', e } }
    if (this.eat('break')) { this.end(); return { k: 'brk' } }
    if (this.eat('function')) { const n = this.id(); const p = this.params(); return { k: 'let', d: [[n, { k: 'fn', p, b: this.block() }]] } }
    if (this.eat('try')) { const a = this.block(); let v: string | undefined, b: Node[] = [], f: Node[] = []; if (this.eat('catch')) { if (this.eat('(')) { v = this.id(); this.need(')') } b = this.block() } if (this.eat('finally')) f = this.block(); return { k: 'try', a, v, b, f } }
    if (this.eat('throw')) { const e = this.expr(); this.end(); return { k: 'throw', e } }
    const e = this.expr(); this.end(); return e
  }
  decl(): Node { this.i++; const d: [any, Node][] = []; do { let n: any; if (this.is('{') || this.is('[')) { const arr = this.is('['); this.i++; const names: string[] = []; while (!this.eat(arr ? ']' : '}')) { names.push(this.id()); this.eat(',') } n = { names, arr } } else n = this.id(); d.push([n, this.eat('=') ? this.assign() : undefined]) } while (this.eat(',')); return { k: 'let', d } }
  params(): string[] { this.need('('); const p: string[] = []; while (!this.eat(')')) { p.push(this.id()); this.eat(',') } return p }
  expr(): Node { return this.assign() }
  assign(): Node {
    const arrow = this.arrow(); if (arrow) return arrow
    const a = this.cond()
    for (const o of ['=', '+=', '-=', '*=']) if (this.is(o)) { if (a.k !== 'id' && a.k !== 'mem') this.bad(); this.i++; return { k: 'set', o, a, e: this.assign() } }
    return a
  }
  arrow(): Node | undefined {
    const at = this.i
    let p: string[] | undefined
    if (this.t.t === 'id' && this.ts[this.i + 1]!.v === '=>') p = [this.id()]
    else if (this.is('(')) { let j = this.i, d = 0; do { if (this.ts[j]!.t === 'op') { if (this.ts[j]!.v === '(') d++; if (this.ts[j]!.v === ')') d-- } j++ } while (d && this.ts[j]); if (this.ts[j]?.v === '=>' ) p = this.params() }
    if (!p) { this.i = at; if (this.eat('function')) { if (this.t.t === 'id') this.i++; const q = this.params(); return { k: 'fn', p: q, b: this.block() } } return undefined }
    this.need('=>')
    if (this.is('{')) return { k: 'fn', p, b: this.block() }
    return { k: 'fn', p, e: this.assign() }
  }
  cond(): Node { const c = this.bin(0); if (!this.eat('?')) return c; const a = this.assign(); this.need(':'); return { k: 'if?', c, a, b: this.assign() } }
  bin(l: number): Node {
    const L = [['??', '||'], ['&&'], ['===', '!==', '==', '!='], ['<', '>', '<=', '>='], ['+', '-'], ['*', '/', '%'], ['**']]
    if (l === L.length) return this.un()
    let a = this.bin(l + 1)
    for (;;) { const o = L[l]!.find((x) => this.t.t === 'op' && this.is(x)); if (!o) return a; this.i++; a = { k: 'bin', o, a, b: this.bin(l + 1) } }
  }
  un(): Node { for (const o of ['!', '-', '+', 'typeof']) if (this.is(o)) { this.i++; return { k: 'un', o, e: this.un() } } if (this.is('++') || this.is('--')) { const o = this.t.v; this.i++; const a = this.un(); return { k: 'set', o: o[0] + '=', a, e: { k: 'v', v: 1 } } } const e = this.post(); if (this.is('++') || this.is('--')) { const o = this.t.v; this.i++; return { k: 'inc', o, a: e } } return e }
  args(): Node[] { const a: Node[] = []; while (!this.eat(')')) { a.push(this.eat('...') ? { k: 'spread', e: this.assign() } : this.assign()); if (!this.is(')')) this.need(',') } return a }
  post(): Node {
    let e = this.prim()
    for (;;) {
      if (this.eat('.') || this.eat('?.')) e = { k: 'mem', o: e, p: { k: 'v', v: this.id() }, at: this.t.at }
      else if (this.eat('[')) { const p = this.expr(); this.need(']'); e = { k: 'mem', o: e, p } }
      else if (this.eat('(')) e = { k: 'call', f: e, a: this.args() }
      else return e
    }
  }
  prim(): Node {
    const t = this.t
    if (t.t === 'num' || t.t === 'str' || t.t === 're') { this.i++; return { k: 'v', v: t.v } }
    if (t.t === 'tpl') { this.i++; return { k: 'tpl', p: t.v } }
    if (this.eat('(')) { const e = this.expr(); this.need(')'); return e }
    if (this.eat('[')) { const a: Node[] = []; while (!this.eat(']')) { a.push(this.eat('...') ? { k: 'spread', e: this.assign() } : this.assign()); if (!this.is(']')) this.need(',') } return { k: 'arr', a } }
    if (this.eat('{')) {
      const f: [Node, Node][] = []
      while (!this.eat('}')) {
        if (this.eat('...')) f.push([undefined, this.assign()])
        else if (this.eat('[')) { const n = this.expr(); this.need(']'); this.need(':'); f.push([n, this.assign()]) }
        else { const k = this.t; if (!['id', 'str', 'num'].includes(k.t)) this.bad(); this.i++; const key = { k: 'v', v: String(k.v) }; if (this.eat(':')) f.push([key, this.assign()]); else if (k.t === 'id' && (this.is(',') || this.is('}'))) f.push([key, { k: 'id', v: k.v }]); else this.bad() }
        if (!this.is('}')) this.need(',')
      }
      return { k: 'obj', f }
    }
    if (this.eat('new')) { const n = this.id(); return { k: 'new', n, a: this.eat('(') ? this.args() : [] } }
    if (t.t === 'id') { this.i++; if (t.v === 'true' || t.v === 'false') return { k: 'v', v: t.v === 'true' }; if (t.v === 'null') return { k: 'v', v: null }; if (t.v === 'undefined') return { k: 'v', v: undefined }; return { k: 'id', v: t.v, at: t.at } }
    return this.bad()
  }
}

class Ret { constructor(public v: any) {} }
class Brk {}
class Thrown { constructor(public v: any) {} }
type Env = { v: Map<string, any>; up?: Env }
class Fn { constructor(public run: (...a: any[]) => any) {} }

export class Cursor {
  o: FindOpts = {}
  maps: ((d: any) => any)[] = []
  at = 0
  private memo?: any[]
  stats = { keys: 0, docs: 0, n: 0 }
  constructor(public c: Collection, public filter: Doc, public pipe?: Doc[]) {}
  all(): any[] {
    if (this.memo) return this.memo
    let d: any[]
    if (this.pipe) {
      const first = this.pipe[0]?.$match
      if (first) { const base = this.c.find(first, {}, this.stats); d = this.c.db.pipeline(base.map(clone), this.pipe.slice(1), this.c) } else { this.stats.docs = this.c.docs.length; d = this.c.db.pipeline(this.c.docs.map(clone), this.pipe, this.c) }
    } else d = this.c.find(this.filter, this.o, this.stats).map((x) => clone(project(x, this.o.projection, this.filter)))
    return (this.memo = this.maps.reduce((l, f) => l.map(f), d))
  }
}

const deprecated = (old: string, now: string) => new MongoError('DeprecationError', `${old} was removed. Use ${now}.`)
/** What db.collection offers. */
function collMethod(c: Collection, m: string, a: any[], sh: Shell): any {
  const { db } = c
  const f0 = a[0] ?? {}
  switch (m) {
    case 'insertOne': { if (a[0] === undefined) throw new MongoError('MongoInvalidArgumentError', 'Document must be an object'); return { acknowledged: true, insertedId: c.insert(a[0]) } }
    case 'insertMany': {
      if (!Array.isArray(a[0])) throw new MongoError('MongoInvalidArgumentError', 'Argument "docs" must be an array of documents')
      if (!a[0].length) throw new MongoError('MongoInvalidArgumentError', 'Batch cannot be empty')
      const ids: Doc = {}
      const bad: string[] = []
      a[0].forEach((d: Doc, i: number) => { if (bad.length && a[1]?.ordered !== false) return; try { ids[i] = c.insert(d) } catch (e) { bad.push((e as Error).message) } })
      if (bad.length) throw new MongoError('MongoBulkWriteError', bad[0]! + (bad.length > 1 ? ` (and ${bad.length - 1} more)` : ''), 11000)
      return { acknowledged: true, insertedIds: ids }
    }
    case 'insert': throw deprecated('insert()', 'insertOne or insertMany')
    case 'update': throw deprecated('update()', 'updateOne or updateMany')
    case 'remove': throw deprecated('remove()', 'deleteOne or deleteMany')
    case 'find': { matcher(a[0]); const r = new Cursor(c, f0); if (a[1]) r.o.projection = a[1]; if (a[2]) Object.assign(r.o, a[2]); return r }
    case 'findOne': { const o = { ...(a[2] ?? {}), limit: 1 }; const d = c.find(f0, o)[0]; return d ? clone(project(d, a[1], f0)) : null }
    case 'aggregate': { const p = Array.isArray(a[0]) ? a[0] : a.filter((x) => isDoc(x) && Object.keys(x)[0]?.startsWith('$')); const r = new Cursor(c, {}, p); if (p.some((s: Doc) => isDoc(s) && ('$out' in s || '$merge' in s))) r.all(); return r }
    case 'updateOne': case 'updateMany': return c.update(a[0], a[1], a[2], m === 'updateMany')
    case 'replaceOne': return c.update(a[0], a[1], a[2], false, true)
    case 'deleteOne': case 'deleteMany': { if (!isDoc(a[0])) throw new MongoError('MongoInvalidArgumentError', m === 'deleteMany' ? 'Missing required argument at position 0 (Collection.deleteMany)' : 'Missing required argument at position 0 (Collection.deleteOne)'); const hit = c.find(a[0], m === 'deleteOne' ? { limit: 1 } : {}); c.remove(hit); return { acknowledged: true, deletedCount: hit.length } }
    case 'findOneAndUpdate': case 'findOneAndReplace': { const o = a[2] ?? {}, d = c.find(f0, { sort: o.sort, limit: 1 })[0]; const after = o.returnDocument === 'after' || o.returnNewDocument; if (!d) { if (!o.upsert) return null; c.update(f0, a[1], { upsert: true }, false, m.endsWith('Replace')); return after ? clone(c.docs.at(-1)!) : null } const n = c.changed(d, f0, a[1], o, m.endsWith('Replace')); c.replace(d, n); return clone(project(after ? n : d, o.projection)) }
    case 'findOneAndDelete': { const d = c.find(f0, { sort: a[1]?.sort, limit: 1 })[0]; if (!d) return null; c.remove([d]); return clone(d) }
    case 'countDocuments': return c.find(f0, a[1] ?? {}).length
    case 'count': return c.find(f0).length
    case 'estimatedDocumentCount': return c.docs.length
    case 'distinct': { const p = String(a[0]).split('.'); return [...new Map(c.find(a[1] ?? {}).flatMap((d) => reach(d, p)).flatMap((v) => (Array.isArray(v) ? v : [v])).filter((v) => v !== undefined).map((v) => [keyOf(v), v])).values()].sort(compare) }
    case 'createIndex': case 'ensureIndex': return c.createIndex(a[0], a[1])
    case 'createIndexes': return a[0].map((k: Doc) => c.createIndex(k, a[1]))
    case 'getIndexes': return c.indexes.map((i) => ({ v: 2, key: i.key, name: i.name, ...Object.fromEntries(Object.entries(i.o).filter(([k]) => k !== 'name' && !(i.name === '_id_'))) }))
    case 'dropIndex': { const i = c.indexes.findIndex((x) => (typeof a[0] === 'string' ? x.name === a[0] : show(x.key) === show(a[0]))); if (i < 0) throw new MongoError('MongoServerError', `index not found with name [${typeof a[0] === 'string' ? a[0] : Object.entries(a[0]).map(([k, v]) => k + '_' + v).join('_')}]`, 27); if (i === 0) throw new MongoError('MongoServerError', 'cannot drop _id index', 72); const n = c.indexes.length; c.indexes.splice(i, 1); return { nIndexesWas: n, ok: 1 } }
    case 'dropIndexes': { const n = c.indexes.length; c.indexes = c.indexes.slice(0, 1); return { nIndexesWas: n, ok: 1 } }
    case 'drop': return db.colls.delete(c.name)
    case 'renameCollection': db.colls.delete(c.name); c.name = a[0]; db.colls.set(a[0], c); return { ok: 1 }
    case 'stats': { const size = c.docs.reduce((n, d) => n + JSON.stringify(d).length, 0); return { ns: `${db.name}.${c.name}`, count: c.docs.length, size, avgObjSize: c.docs.length ? Math.round(size / c.docs.length) : 0, nindexes: c.indexes.length } }
    case 'explain': return { __explain: c, verbose: a[0] === 'executionStats' || a[0] === 'allPlansExecution' }
    case 'bulkWrite': { const r = { acknowledged: true, insertedCount: 0, insertedIds: {} as Doc, matchedCount: 0, modifiedCount: 0, deletedCount: 0, upsertedCount: 0, upsertedIds: {} as Doc }; a[0].forEach((op: Doc, i: number) => { const [k, x] = Object.entries(op)[0]!; if (k === 'insertOne') { r.insertedIds[i] = c.insert(x.document); r.insertedCount++ } else if (k.startsWith('update') || k === 'replaceOne') { const u = c.update(x.filter, x.update ?? x.replacement, x, k === 'updateMany', k === 'replaceOne'); r.matchedCount += u.matchedCount; r.modifiedCount += u.modifiedCount; if (u.upsertedCount) { r.upsertedCount++; r.upsertedIds[i] = u.insertedId } } else if (k.startsWith('delete')) r.deletedCount += collMethod(c, k, [x.filter], sh).deletedCount; else throw new MongoError('MongoInvalidArgumentError', `bulkWrite only supports insertOne, updateOne, updateMany, deleteOne, deleteMany`) }); return r }
    case 'getName': return c.name
    case 'watch': throw new MongoError('MongoServerError', 'The $changeStream stage is only supported on replica sets', 40573)
  }
  throw new MongoError('TypeError', `db.${c.name}.${m} is not a function`)
}
function cursorMethod(r: Cursor, m: string, a: any[], sh: Shell): any {
  const call = (f: Fn) => (d: any) => f.run(d)
  switch (m) {
    case 'sort': r.o.sort = a[0]; return r
    case 'limit': r.o.limit = a[0]; return r
    case 'skip': r.o.skip = a[0]; return r
    case 'project': case 'projection': r.o.projection = a[0]; return r
    case 'hint': r.o.hint = a[0]; return r
    case 'map': r.maps.push(call(a[0])); return r
    case 'pretty': case 'comment': case 'collation': case 'allowDiskUse': case 'batchSize': case 'readConcern': case 'maxTimeMS': case 'noCursorTimeout': return r
    case 'toArray': return r.all()
    case 'forEach': r.all().forEach(call(a[0])); return undefined
    case 'count': return r.pipe ? r.all().length : r.c.find(r.filter).length
    case 'itcount': case 'size': return r.all().length
    case 'hasNext': return r.at < r.all().length
    case 'next': { const d = r.all()[r.at++]; if (d === undefined) throw new MongoError('MongoCursorExhaustedError', 'Cursor is exhausted'); return d }
    case 'tryNext': return r.all()[r.at++] ?? null
    case 'explain': return explainCursor(r, a[0] === 'executionStats' || a[0] === 'allPlansExecution')
  }
  void sh
  throw new MongoError('TypeError', `${r.pipe ? 'db.collection.aggregate(...)' : 'db.collection.find(...)'}.${m} is not a function`)
}
function explainCursor(r: Cursor, verbose: boolean): Doc {
  if (!r.pipe) return r.c.explain(r.filter, r.o, verbose)
  const filter = r.pipe[0]?.$match ?? {}, i = r.pipe[0]?.$match ? 1 : 0, sort = r.pipe[i]?.$sort, limit = sort ? r.pipe[i + 1]?.$limit : undefined
  return r.c.explain(filter, { sort, limit }, verbose)
}

const ARR = new Set(['map', 'filter', 'forEach', 'push', 'pop', 'shift', 'unshift', 'join', 'includes', 'reduce', 'slice', 'splice', 'sort', 'find', 'findIndex', 'some', 'every', 'concat', 'indexOf', 'flat', 'flatMap', 'reverse', 'at', 'fill', 'keys', 'entries'])
const STR = new Set(['toUpperCase', 'toLowerCase', 'split', 'includes', 'slice', 'substring', 'padStart', 'padEnd', 'trim', 'replace', 'replaceAll', 'startsWith', 'endsWith', 'repeat', 'indexOf', 'charAt', 'charCodeAt', 'concat', 'toString', 'localeCompare', 'at', 'match'])
const NUM = new Set(['toFixed', 'toString', 'valueOf', 'toPrecision'])
const DATE = new Set(['getTime', 'getFullYear', 'getMonth', 'getDate', 'getDay', 'getHours', 'getMinutes', 'getSeconds', 'toISOString', 'getUTCFullYear', 'getUTCMonth', 'getUTCDate', 'getUTCHours', 'valueOf', 'setDate', 'setMonth', 'setFullYear', 'setHours', 'setMinutes', 'toString', 'toDateString', 'toJSON'])

export class Shell {
  env: Env = { v: new Map() }
  out: MResult[] = []
  steps = 0
  constructor(public db: MongoDb) {}

  run(src: string): MResult[] {
    this.out = []; this.steps = 0
    let prog: { n: Node; src: string }[]
    try { prog = new P(src).program() } catch (e) { return [this.error(e, src.trim())] }
    for (const { n, src: text } of prog) {
      try {
        const v = n.k === 'cmd' ? this.command(n) : this.exec(n, this.env)
        if (n.k === 'let' || n.k === 'for' || n.k === 'of' || n.k === 'if' || n.k === 'try' || v === undefined) continue
        this.out.push(this.result(v, text))
      } catch (e) { this.out.push(this.error(e, text)); return this.out }
    }
    return this.out
  }
  private result(v: any, sql: string): MResult {
    if (v instanceof Cursor) { const d = v.all(); return { k: 'docs', docs: d, sql, stats: { keys: v.stats.keys, docs: v.stats.docs } } }
    if (v instanceof Collection) return { k: 'value', v: `${this.db.name}.${v.name}`, sql }
    if (v === this.db) return { k: 'value', v: this.db.name, sql }
    if (Array.isArray(v) && v.length && v.every(isDoc)) return { k: 'docs', docs: v, sql }
    return { k: 'value', v: v instanceof Fn ? '[Function]' : v, sql }
  }
  private error(e: unknown, sql: string): MResult {
    if (e instanceof Thrown) return { k: 'err', type: 'Error', msg: isDoc(e.v) ? e.v.message ?? show(e.v) : String(e.v), sql }
    if (e instanceof MongoError) return { k: 'err', type: e.type, msg: e.message, sql, details: (e as MongoError & { details?: string[] }).details }
    if (e instanceof RangeError) return { k: 'err', type: 'RangeError', msg: /call stack/.test(e.message) ? 'Maximum call stack size exceeded' : e.message, sql }
    if (e instanceof TypeError) return { k: 'err', type: 'TypeError', msg: e.message, sql }
    throw e
  }
  private command(n: Node): any {
    if (n.w === 'use') return `switched to db ${n.rest}`
    if (n.w === 'it') return 'no cursor'
    if (n.rest === 'dbs' || n.rest === 'databases') return ['admin', 'config', 'local', this.db.name].join('\n')
    if (n.rest === 'collections' || n.rest === 'tables') return [...this.db.colls.keys()].sort().join('\n')
    throw new MongoError('MongoshInvalidInputError', `'${n.rest}' is not a valid argument for "show".`)
  }
  /** The statements of a script, one string each. */
  split(src: string): string[] { return new P(src).program().map((x) => x.src) }
  /** Read one statement as "collection, then these calls". Used to run the same thing on a real server. */
  calls(src: string): { coll: string; steps: { m: string; a: any[] }[] } | null {
    const n = new P(src).program()[0]?.n
    const steps: { m: string; a: any[] }[] = []
    let e = n
    while (e?.k === 'call' && e.f.k === 'mem') { steps.unshift({ m: e.f.p.v, a: this.list(e.a, this.env) }); e = e.f.o }
    return e?.k === 'mem' && e.o.k === 'id' && e.o.v === 'db' ? { coll: e.p.v, steps } : null
  }
  /** The documents after every stage of an aggregation. */
  trace(src: string): StageTrace[] | null {
    try {
      const c = this.calls(src)
      const s = c?.steps[0]
      if (!c || s?.m !== 'aggregate' || !Array.isArray(s.a[0])) return null
      const coll = this.db.coll(c.coll), t: StageTrace[] = [{ stage: c.coll, docs: coll.docs.slice(0, 30), count: coll.docs.length }]
      const pipe = s.a[0].filter((x: Doc) => !('$out' in x || '$merge' in x))
      this.db.pipeline(coll.docs.map(clone), pipe, coll, t)
      return t
    } catch { return null }
  }
  explain(src: string): Doc | null { try { const c = this.calls(src); if (!c) return null; const v = this.exec(new P(src).program()[0]!.n, { v: new Map(), up: this.env }); return v instanceof Cursor ? explainCursor(v, true) : null } catch { return null } }

  private look(n: string, env: Env): any {
    for (let e: Env | undefined = env; e; e = e.up) if (e.v.has(n)) return e.v.get(n)
    if (n === 'db') return this.db
    if (n in GLOBALS) return GLOBALS[n]
    if (n === 'print' || n === 'printjson') return new Fn((...a) => { this.out.push({ k: 'print', text: a.map((x) => (typeof x === 'string' ? x : show(x))).join(' ') }) })
    if (n === 'console') return { log: this.look('print', env) }
    throw new MongoError('ReferenceError', `${n} is not defined`)
  }
  private list(a: Node[], env: Env): any[] { return a.flatMap((x) => (x.k === 'spread' ? this.exec(x.e, env) : [this.exec(x, env)])) }
  private body(b: Node[], up: Env) { const env: Env = { v: new Map(), up }; for (const s of b) this.exec(s, env) }
  exec(n: Node, env: Env): any {
    if (++this.steps > 2e6) throw new MongoError('RangeError', 'This script ran for too long and was stopped')
    switch (n.k) {
      case 'v': return n.v instanceof RegExp ? regExp(n.v.source, n.v.flags) : n.v
      case 'tpl': return n.p.map((x: any, i: number) => (i % 2 ? text(this.exec(x, env)) : x)).join('')
      case 'id': return this.look(n.v, env)
      case 'arr': return this.list(n.a, env)
      case 'obj': { const o: Doc = {}; for (const [k, v] of n.f) { if (!k) Object.assign(o, this.exec(v, env)); else { const key = String(this.exec(k, env)); if (key === '__proto__') continue; o[key] = this.exec(v, env) } } return o }
      case 'fn': return new Fn((...a) => { const e: Env = { v: new Map(n.p.map((p: string, i: number) => [p, a[i]])), up: env }; if (n.e) return this.exec(n.e, e); try { this.body(n.b, e) } catch (x) { if (x instanceof Ret) return x.v; throw x } })
      case 'let': for (const [k, e] of n.d) { const v = e === undefined ? undefined : this.exec(e, env); if (typeof k === 'string') env.v.set(k, v instanceof Cursor ? v : v); else k.names.forEach((x: string, i: number) => env.v.set(x, k.arr ? v[i] : v[x])) } return undefined
      case 'block': return this.body(n.b, env)
      case 'if': return this.body(this.exec(n.c, env) ? n.a : n.b, env)
      case 'if?': return this.exec(n.c, env) ? this.exec(n.a, env) : this.exec(n.b, env)
      case 'for': { const e: Env = { v: new Map(), up: env }; if (n.a) this.exec(n.a, e); try { while (!n.c || this.exec(n.c, e)) { this.body(n.b, e); if (n.u) this.exec(n.u, e) } } catch (x) { if (!(x instanceof Brk)) throw x } return undefined }
      case 'of': { let o = this.exec(n.o, env); if (o instanceof Cursor) o = o.all(); try { for (const x of o) this.body(n.b, { v: new Map([[n.v, x]]), up: env }) } catch (x) { if (!(x instanceof Brk)) throw x } return undefined }
      case 'ret': throw new Ret(n.e && this.exec(n.e, env))
      case 'brk': throw new Brk()
      case 'throw': throw new Thrown(this.exec(n.e, env))
      case 'try': try { this.body(n.a, env) } catch (x) { if (x instanceof Ret || x instanceof Brk) throw x; const v = x instanceof Thrown ? x.v : { name: (x as MongoError).type ?? 'Error', message: (x as Error).message, code: (x as MongoError).code }; this.body(n.b, { v: new Map(n.v ? [[n.v, v]] : []), up: env }) } finally { if (n.f.length) this.body(n.f, env) } return undefined
      case 'un': { const v = n.o === 'typeof' && n.e.k === 'id' && !this.known(n.e.v, env) ? undefined : this.exec(n.e, env); return n.o === '!' ? !v : n.o === '-' ? -v : n.o === '+' ? +v : typeof v }
      case 'bin': return this.binary(n, env)
      case 'set': { const v = this.exec(n.e, env); const next = n.o === '=' ? v : math(n.o[0], this.exec(n.a, env), v); this.store(n.a, next, env); return next }
      case 'inc': { const v = this.exec(n.a, env); this.store(n.a, v + (n.o === '++' ? 1 : -1), env); return v }
      case 'mem': return this.member(this.exec(n.o, env), this.exec(n.p, env), n)
      case 'new': return construct(n.n, this.list(n.a, env))
      case 'call': return this.call(n, env)
      case 'cmd': return this.command(n)
    }
  }
  private known(n: string, env: Env) { try { this.look(n, env); return true } catch { return false } }
  private store(a: Node, v: any, env: Env) {
    if (a.k === 'id') { for (let e: Env | undefined = env; e; e = e.up) if (e.v.has(a.v)) { e.v.set(a.v, v); return } this.env.v.set(a.v, v); return }
    const o = this.exec(a.o, env), k = this.exec(a.p, env)
    if (!isDoc(o) && !Array.isArray(o)) throw new MongoError('TypeError', `Cannot set properties of ${o === null ? 'null' : typeof o}`)
    if (k === '__proto__' || k === 'constructor') return
    ;(o as any)[k] = v
  }
  private binary(n: Node, env: Env): any {
    const a = this.exec(n.a, env)
    if (n.o === '&&') return a ? this.exec(n.b, env) : a
    if (n.o === '||') return a ? a : this.exec(n.b, env)
    if (n.o === '??') return a ?? this.exec(n.b, env)
    return math(n.o, a, this.exec(n.b, env))
  }
  private member(o: any, k: any, n: Node): any {
    if (o === null || o === undefined) throw new MongoError('TypeError', `Cannot read properties of ${o} (reading '${String(k)}')`)
    if (o === this.db) return k in DB ? { __db: k } : this.db.coll(String(k))
    if (o instanceof Collection) return n.call ? undefined : new Collection(this.db, `${o.name}.${k}`)
    if (typeof o === 'string' || Array.isArray(o)) { if (k === 'length') return o.length; if (typeof k === 'number' || /^\d+$/.test(k)) return o[k as number]; return undefined }
    if (o instanceof MongoDb || o instanceof Cursor || o instanceof Fn) return undefined
    return Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined
  }
  private call(n: Node, env: Env): any {
    if (n.f.k === 'mem') {
      const o = this.exec(n.f.o, env), k = String(this.exec(n.f.p, env)), a = this.list(n.a, env)
      if (o === null || o === undefined) throw new MongoError('TypeError', `Cannot read properties of ${o} (reading '${k}')`)
      if (o === this.db) { const f = DB[k]; if (!f) throw new MongoError('TypeError', `db.${k} is not a function`); return f(this.db, a, this) }
      if (o instanceof Collection) return this.collCall(o, k, a)
      if (o instanceof Cursor) return cursorMethod(o, k, a, this)
      if (isDoc(o) && o.__explain) { const c = o.__explain as Collection; const r = collMethod(c, k === 'find' || k === 'aggregate' ? k : 'find', a, this) as Cursor; return new Lazy(r, o.verbose) }
      if (o instanceof Lazy) { cursorMethod(o.r, k, a, this); return o }
      const js = a.map((x) => (x instanceof Fn ? x.run : x))
      if (Array.isArray(o) && ARR.has(k)) return (o as any)[k](...js)
      if (typeof o === 'string' && STR.has(k)) return (o as any)[k](...js)
      if (typeof o === 'number' && NUM.has(k)) return (o as any)[k](...js)
      if (o instanceof Date && DATE.has(k)) return (o as any)[k](...js)
      if (o instanceof ObjectId && ['toString', 'getTimestamp', 'toHexString', 'equals'].includes(k)) return k === 'getTimestamp' ? o.getTimestamp() : k === 'equals' ? o.hex === js[0]?.hex : o.hex
      if (o instanceof RegExp && k === 'test') return o.test(js[0])
      if (o instanceof Map) { const f = o.get(k); if (f) return f(...js) }
      const own = Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined
      if (own instanceof Fn) return own.run(...a)
      if (typeof own === 'function') return own(...js)
      throw new MongoError('TypeError', `${n.f.o.k === 'id' ? n.f.o.v + '.' : ''}${k} is not a function`)
    }
    const f = this.exec(n.f, env), a = this.list(n.a, env)
    if (f instanceof Fn) return f.run(...a)
    if (typeof f === 'function') return f(...a)
    throw new MongoError('TypeError', `${n.f.v ?? 'expression'} is not a function`)
  }
  private collCall(c: Collection, k: string, a: any[]): any {
    // db.a.b.find() is a collection whose name has a dot in it.
    return collMethod(c, k, a, this)
  }
}
/** db.coll.explain().find(...): the plan is shown once the whole line has run. */
class Lazy { constructor(public r: Cursor, public verbose: boolean) {} }

const text = (v: any) => (typeof v === 'string' ? v : v instanceof ObjectId || v instanceof Decimal ? String(v) : typeof v === 'object' && v !== null && !(v instanceof Date) ? '[object Object]' : String(v))
function math(o: string, a: any, b: any): any {
  const x = a instanceof Date && o !== '+' ? a.getTime() : a, y = b instanceof Date && o !== '+' ? b.getTime() : b
  switch (o) { case '+': return typeof a === 'number' && typeof b === 'number' ? a + b : text(a) + text(b); case '-': return x - y; case '*': return x * y; case '/': return x / y; case '%': return x % y; case '**': return x ** y; case '===': case '==': return x === y; case '!==': case '!=': return x !== y; case '<': return x < y; case '>': return x > y; case '<=': return x <= y; case '>=': return x >= y }
}
function construct(n: string, a: any[]): any {
  switch (n) {
    case 'Date': case 'ISODate': { const d = !a.length ? new Date() : a.length > 1 ? new Date(Date.UTC(...(a as [number, number]))) : new Date(typeof a[0] === 'string' && /^\d{4}-\d\d-\d\d(T\d\d:\d\d(:\d\d)?)?$/.test(a[0]) ? a[0] + (a[0].length === 10 ? 'T00:00:00Z' : 'Z') : a[0]); return d }
    case 'ObjectId': return new ObjectId(a[0] instanceof ObjectId ? a[0].hex : a[0])
    case 'NumberDecimal': case 'Decimal128': return new Decimal(String(a[0]))
    case 'NumberInt': case 'NumberLong': case 'Int32': case 'Long': case 'Double': case 'Number': return Number(a[0])
    case 'Set': return [...new Map((a[0] ?? []).map((v: any) => [keyOf(v), v])).values()]
    case 'Error': return { name: 'Error', message: a[0] }
    case 'RegExp': return regExp(a[0], a[1])
    case 'Array': return Array.from({ length: a[0] ?? 0 })
  }
  throw new MongoError('ReferenceError', `${n} is not defined`)
}
const ctor = (n: string) => new Fn((...a) => construct(n, a))
const plain = (o: Record<string, (...a: any[]) => any>) => new Map(Object.entries(o))
const GLOBALS: Record<string, any> = {
  ISODate: ctor('ISODate'), ObjectId: ctor('ObjectId'), NumberDecimal: ctor('NumberDecimal'), NumberInt: ctor('NumberInt'), NumberLong: ctor('NumberLong'), Number: ctor('Number'), Date: new Map<string, any>([['now', () => Date.now()]]),
  String: new Fn((v) => text(v)), parseInt: new Fn((v) => parseInt(v)), parseFloat: new Fn((v) => parseFloat(v)), isNaN: new Fn((v) => Number.isNaN(v)),
  Math: plain({ floor: Math.floor, ceil: Math.ceil, round: Math.round, random: Math.random, max: Math.max, min: Math.min, abs: Math.abs, sqrt: Math.sqrt, pow: Math.pow, trunc: Math.trunc }),
  Object: plain({ keys: (o) => Object.keys(o), values: (o) => Object.values(o), entries: (o) => Object.entries(o), fromEntries: (o) => Object.fromEntries(o), assign: (...o) => Object.assign({}, ...o) }),
  Array: plain({ from: (a, f) => Array.from(isDoc(a) ? { length: a.length } : a, f as never), isArray: Array.isArray }),
  JSON: plain({ stringify: (v, r, s) => JSON.stringify(v, r, s), parse: (s) => JSON.parse(s) }),
}
class Txn { constructor(public db: MongoDb) {} }
const session = (db: MongoDb) => plain({ startTransaction: () => { if (db.txn) throw new MongoError('MongoTransactionError', 'Transaction already in progress'); db.begin() }, commitTransaction: () => { db.txn = undefined }, abortTransaction: () => { db.abort() }, endSession: () => { db.abort() }, getDatabase: () => db, withTransaction: (f: () => void) => { db.begin(); try { f(); db.txn = undefined } catch (e) { db.abort(); throw e } } })
const DB: Record<string, (db: MongoDb, a: any[], sh: Shell) => any> = {
  createCollection: (db, a) => { if (db.colls.has(a[0])) throw new MongoError('MongoServerError', `Collection ${db.name}.${a[0]} already exists.`, 48); const c = new Collection(db, a[0]); c.validator = a[1]?.validator; db.colls.set(a[0], c); return { ok: 1 } },
  getCollection: (db, a) => db.coll(a[0]), getCollectionNames: (db) => [...db.colls.keys()].sort(), dropDatabase: (db) => { db.colls.clear(); return { ok: 1, dropped: db.name } }, getName: (db) => db.name,
  runCommand: (db, a) => { const o = a[0]; if (o?.collMod) { const c = db.coll(o.collMod); if (o.validator) c.validator = o.validator; return { ok: 1 } } if (o?.ping) return { ok: 1 }; throw new MongoError('MongoServerError', `no such command: '${Object.keys(o ?? {})[0]}'`, 59) },
  version: () => '7.0-baori', hello: () => ({ isWritablePrimary: true, ok: 1 }), stats: (db) => ({ db: db.name, collections: db.colls.size, objects: [...db.colls.values()].reduce((n, c) => n + c.docs.length, 0), ok: 1 }),
  getMongo: (db) => plain({ startSession: () => session(db) }), getSiblingDB: (db) => db,
}
void Txn
const wrap = Shell.prototype.run
Shell.prototype.run = function (src) { const r = wrap.call(this, src); return r.map((x) => (x.k === 'value' && x.v instanceof Lazy ? { ...x, v: explainCursor(x.v.r, x.v.verbose) } : x)) }
export { show }
