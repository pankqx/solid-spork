// Decides whether an answer is right by running it, never by comparing text.
import { openWorld, type WorldName } from './worlds'
import { openMongo, type MongoWorldName } from './mongo-worlds'
import type { Task } from './types'
import type { Database, Result, Session } from '@/engine/sql/engine'
import { keyOf, show } from '@/engine/sql/values'
import type { MResult, Shell } from '@/engine/mongo/shell'
import { keyOf as mKey, show as mShow } from '@/engine/mongo/values'

export interface Verdict { ok: boolean; why: string }
type Run = Pick<Task, 'answer' | 'must' | 'ban' | 'also'>

const said = (re: string) => re.replace(/\\[bs][*+]?/g, ' ').replace(/\|/g, ' or ').replace(/\\(.)/g, '$1').replace(/\s+/g, ' ').trim()
const words = (t: Run, src: string): Verdict | undefined => {
  const plain = src.replace(/--.*$/gm, ' ').replace(/\/\*[\s\S]*?\*\//g, ' ')
  for (const m of t.must ?? []) if (!new RegExp(m, 'i').test(plain)) return { ok: false, why: `The result may be right, but this task asks you to use ${said(m)}.` }
  for (const m of t.ban ?? []) if (new RegExp(m, 'i').test(plain)) return { ok: false, why: `Try it without ${said(m)}.` }
}
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`

export function checkSql(t: Run, src: string, world: WorldName, setup = '', before = ''): Verdict {
  const once = (extra: string): Verdict => {
    const open = () => { const s = openWorld(world, setup + '\n' + extra).session(); if (before) s.run(before); return s }
    const a = open(), b = open()
    const mine = a.run(src), want = b.run(t.answer)
    const bad = mine.find((r) => r.k === 'err'), wantErr = want.find((r) => r.k === 'err')
    if (bad?.k === 'err' && !(wantErr?.k === 'err' && wantErr.code === bad.code)) return { ok: false, why: `MySQL stopped with error ${bad.code}: ${bad.msg}` }
    if (wantErr && !bad) return { ok: false, why: 'This should end in an error, but it ran without one.' }
    const last = (r: Result[]) => r.findLast((x) => x.k === 'rows')
    const x = last(mine), y = last(want)
    if (y?.k === 'rows') {
      if (x?.k !== 'rows') return { ok: false, why: 'Your statement ran, but it did not return any rows to look at.' }
      const v = sameRows(x, y, /order\s+by[^)]*$/i.test(t.answer))
      if (!v.ok) return v
    }
    return sameState(a.db, b.db)
  }
  const rule = words(t, src)
  const first = once('')
  if (!first.ok) return first
  if (rule) return rule
  if (t.also) { const second = once(t.also); if (!second.ok) return { ok: false, why: 'Right for the rows you can see, but not when the data changes. ' + second.why } }
  return { ok: true, why: '' }
}
function sameRows(x: Result & { k: 'rows' }, y: Result & { k: 'rows' }, ordered: boolean): Verdict {
  if (x.cols.length !== y.cols.length) return { ok: false, why: `Your result has ${plural(x.cols.length, 'column')}. It should have ${y.cols.length}: ${y.cols.join(', ')}.` }
  if (x.rows.length !== y.rows.length) return { ok: false, why: `Your result has ${plural(x.rows.length, 'row')}. It should have ${y.rows.length}.` }
  const key = (r: (typeof x.rows)[number]) => r.map(keyOf).join('\u0001')
  const a = x.rows.map(key), b = y.rows.map(key)
  if (ordered ? a.join('\n') === b.join('\n') : [...a].sort().join('\n') === [...b].sort().join('\n')) return { ok: true, why: '' }
  if ([...a].sort().join('\n') === [...b].sort().join('\n')) return { ok: false, why: 'The right rows, in the wrong order. Check your ORDER BY.' }
  const i = a.findIndex((k) => !b.includes(k))
  return { ok: false, why: `This row does not belong: ${x.rows[i]?.map((v) => show(v) ?? 'NULL').join(', ')}.` }
}
function sameState(a: Database, b: Database): Verdict {
  const text = (d: Database) => new Map([...d.tables.values()].map((t) => [t.name.toLowerCase(), t]))
  const x = text(a), y = text(b)
  for (const [n, t] of y) {
    const m = x.get(n)
    if (!m) return { ok: false, why: `There should be a table called ${t.name}.` }
    const cols = (q: typeof t) => q.cols.map((c) => `${c.name.toLowerCase()} ${c.type.name} ${c.type.a ?? ''} ${c.type.b ?? ''} ${c.notNull}`)
    const cm = cols(m), ct = cols(t)
    for (const [i, c] of t.cols.entries()) { const j = m.col(c.name); if (j < 0) return { ok: false, why: `The table ${t.name} needs a column called ${c.name}.` }; if (cm[j] !== ct[i]) return { ok: false, why: `The column ${t.name}.${c.name} is not defined the way the task asks. Check its type and NOT NULL.` } }
    if (m.cols.length !== t.cols.length) return { ok: false, why: `The table ${t.name} should have ${plural(t.cols.length, 'column')}.` }
    const rows = (q: typeof t) => q.scan().map((r) => t.cols.map((c) => keyOf(r.v[0]!.data![q.col(c.name)]!)).join('\u0001')).sort()
    if (rows(m).join('\n') !== rows(t).join('\n')) return { ok: false, why: `The rows in ${t.name} are not what the task asks for. Look at the table after your statement.` }
    const keys = (q: typeof t) => new Set(q.indexes.map((i) => `${i.primary ? 'primary' : i.unique ? 'unique' : 'index'} (${i.cols.map((c) => c.toLowerCase()).join(', ')})`))
    for (const k of keys(t)) if (!keys(m).has(k)) return { ok: false, why: `The table ${t.name} is missing a key: ${k}.` }
    if (m.fks.length < t.fks.length) return { ok: false, why: `The table ${t.name} is missing a foreign key.` }
    for (const f of t.fks) if (!m.fks.some((g) => g.table.toLowerCase() === f.table.toLowerCase() && g.onDelete === f.onDelete && g.cols.join().toLowerCase() === f.cols.join().toLowerCase())) return { ok: false, why: `The foreign key on ${t.name} (${f.cols.join(', ')}) does not do what the task asks.` }
    if (m.checks.length < t.checks.length) return { ok: false, why: `The table ${t.name} is missing a CHECK rule.` }
    if (m.triggers.length < t.triggers.length) return { ok: false, why: `The table ${t.name} is missing a trigger.` }
  }
  for (const n of x.keys()) if (!y.has(n)) return { ok: false, why: `There is a table called ${n} that should not be there.` }
  for (const v of b.views.keys()) if (!a.views.has(v)) return { ok: false, why: `There should be a view called ${v}.` }
  for (const r of b.routines.values()) if (![...a.routines.values()].some((q) => q.name.toLowerCase() === r.name.toLowerCase() && q.fn === r.fn)) return { ok: false, why: `There should be a ${r.fn ? 'function' : 'procedure'} called ${r.name}.` }
  return { ok: true, why: '' }
}

export function checkMongo(t: Run, src: string, world: MongoWorldName, setup = '', before = ''): Verdict {
  const once = (extra: string): Verdict => {
    const open = () => { const s = openMongo(world, setup + '\n' + extra); if (before) s.run(before); return s }
    const a = open(), b = open()
    const mine = a.run(src), want = b.run(t.answer)
    const bad = mine.find((r) => r.k === 'err')
    if (bad?.k === 'err' && !want.some((r) => r.k === 'err')) return { ok: false, why: `${bad.type}: ${bad.msg}` }
    const last = (r: MResult[]) => r.findLast((x) => x.k === 'docs' || x.k === 'value')
    const x = last(mine), y = last(want)
    const list = (r?: MResult): any[] | undefined => (r?.k === 'docs' ? r.docs : r?.k === 'value' ? (Array.isArray(r.v) ? r.v : r.v && typeof r.v === 'object' && !('acknowledged' in r.v) ? [r.v] : undefined) : undefined)
    const p = list(x), q = list(y)
    if (q) {
      if (!p) { if (!(x?.k === 'value' && y?.k === 'value' && mShow(x.v) === mShow(y.v))) return { ok: false, why: 'Your line ran, but it did not return any documents to look at.' } }
      else {
        if (p.length !== q.length) return { ok: false, why: `You got ${plural(p.length, 'document')}. There should be ${q.length}.` }
        const canon = (v: any): string => (v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype ? '{' + Object.keys(v).sort().map((k) => k + ':' + canon(v[k])).join(',') + '}' : Array.isArray(v) ? '[' + v.map(canon).join(',') + ']' : mKey(v))
        const m = p.map(canon), n = q.map(canon)
        const ordered = /\$sort\b|\.sort\(/.test(t.answer)
        if ([...m].sort().join('\n') !== [...n].sort().join('\n')) { const i = m.findIndex((k) => !n.includes(k)); return { ok: false, why: `This document is not what the task asks for: ${mShow(p[i] ?? p[0])}` } }
        if (ordered && m.join('\n') !== n.join('\n')) return { ok: false, why: 'The right documents, in the wrong order. Check your sort.' }
      }
    } else if (x?.k === 'value' && y?.k === 'value' && typeof y.v !== 'object' && mShow(x.v) !== mShow(y.v)) return { ok: false, why: `You got ${mShow(x.v)}. The answer is something else.` }
    else if (y?.k === 'value' && typeof y.v !== 'object' && !x) return { ok: false, why: 'Your line did not return a value.' }
    return sameColls(a, b)
  }
  const rule = words(t, src)
  const first = once('')
  if (!first.ok) return first
  if (rule) return rule
  if (t.also) { const second = once(t.also); if (!second.ok) return { ok: false, why: 'Right for the documents you can see, but not when the data changes. ' + second.why } }
  return { ok: true, why: '' }
}
function sameColls(a: Shell, b: Shell): Verdict {
  for (const [n, c] of b.db.colls) {
    const m = a.db.colls.get(n)
    if (!m) return { ok: false, why: `There should be a collection called ${n}.` }
    const all = (x: typeof c) => x.docs.map((d) => { const { _id, ...r } = d; return mKey(_id && typeof _id === 'object' && 'hex' in _id ? r : d) }).sort().join('\n')
    if (all(m) !== all(c)) return { ok: false, why: `The documents in ${n} are not what the task asks for. Run db.${n}.find() and look.` }
    const keys = (x: typeof c) => x.indexes.map((i) => mShow(i.key) + !!i.o.unique + mShow(i.o.partialFilterExpression ?? null))
    for (const k of keys(c)) if (!keys(m).includes(k)) return { ok: false, why: `The collection ${n} is missing an index the task asks for.` }
    if (c.validator && !m.validator) return { ok: false, why: `The collection ${n} needs a validator.` }
  }
  return { ok: true, why: '' }
}
export type { Session }
