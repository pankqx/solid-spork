import { memo, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { PlanRow, Result, TraceStep } from '@/engine/sql/engine'
import { show, type Val } from '@/engine/sql/values'
import type { MResult } from '@/engine/mongo/shell'
import type { StageTrace } from '@/engine/mongo/engine'
import { show as mshow, type Doc } from '@/engine/mongo/values'
import { hintFor } from './hints'

const n = (x: number, w: string) => `${x.toLocaleString('en-IN')} ${w}${x === 1 ? '' : 's'}`
export function Grid({ cols, rows, num = [], limit = 200 }: { cols: string[]; rows: (string | null)[][]; num?: boolean[]; limit?: number }) {
  return (
    <div className="grid-wrap" tabIndex={0} role="region" aria-label="Result table">
      <table className="grid"><thead><tr>{cols.map((c, i) => <th key={i} className={num[i] ? 'r' : ''} scope="col">{c}</th>)}</tr></thead>
        <tbody>{rows.slice(0, limit).map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j} className={v === null ? 'nul' : num[j] ? 'r' : ''}>{v === null ? 'NULL' : v}</td>)}</tr>)}</tbody></table>
      {rows.length > limit && <div className="say soft">Showing the first {limit} of {n(rows.length, 'row')}.</div>}
    </div>
  )
}
const text = (rows: Val[][]) => rows.map((r) => r.map(show))

/** Everything one run gave back. */
export function SqlResults({ results, trace, plan, who }: { results: Result[]; trace?: (sql: string) => TraceStep[] | null; plan?: (sql: string) => PlanRow[] | null; who?: string }) {
  if (!results.length) return <div className="res"><div className="say soft">Nothing to run yet. Type a statement first.</div></div>
  const shown = results.length > 12 ? results.slice(-12) : results
  return <>{shown.map((r, i) => <OneSql key={i + r.sql} r={r} trace={trace} plan={plan} who={who} />)}</>
}
function OneSql({ r, trace, plan, who }: { r: Result; trace?: (sql: string) => TraceStep[] | null; plan?: (sql: string) => PlanRow[] | null; who?: string }) {
  const [tab, setTab] = useState<'rows' | 'steps' | 'plan'>('rows')
  const select = r.k === 'rows' && /^\s*(select|with|\()/i.test(r.sql)
  const steps = useMemo(() => (tab === 'steps' && trace ? trace(r.sql) : null), [tab, r, trace])
  const plans = useMemo(() => (tab === 'plan' && plan ? plan(r.sql) : null), [tab, r, plan])
  if (r.k === 'err') { const h = hintFor(r.code, r.msg, r.sql); return <div className="res" role="alert"><div className="say err"><b>{r.code ? `Error ${r.code}` : 'Not now'}</b> {r.msg}{h && <div className="small" style={{ marginTop: 5 }}>{h}</div>}</div></div> }
  if (r.k === 'wait') return <div className="res" role="status"><div className="say wait"><b>Waiting.</b> {who === 'A' ? 'B' : who === 'B' ? 'A' : 'Another session'} holds a lock this statement needs. It will carry on by itself when that transaction ends.</div></div>
  if (r.k === 'ok') return <div className="res" role="status"><div className="say ok">{r.note ?? (/^\s*(insert|update|delete|replace)/i.test(r.sql) ? `${n(r.affected, 'row')} affected.` : 'Done.')} {r.info && <span className="soft small">{r.info}</span>}{r.insertId ? <span className="soft small"> New id: {r.insertId}</span> : null}{r.warnings?.map((w, i) => <div key={i} className="small">Note: {w}</div>)}</div></div>
  if (r.cols.length === 1 && r.rows.length === 1 && typeof r.rows[0]![0] === 'string' && r.rows[0]![0].includes('\n')) return <div className="res"><pre className="codeblock" style={{ margin: 0 }}>{r.rows[0]![0]}</pre></div>
  if (r.cols.length === 2 && /^Create /.test(r.cols[1]!)) return <div className="res"><pre className="codeblock" style={{ margin: 0 }} tabIndex={0}>{show(r.rows[0]![1]!)}</pre></div>
  return (
    <div className="res">
      <div className="tabs" role="tablist">
        {select && (trace || plan) ? <>{(['rows', 'steps', 'plan'] as const).map((t) => <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>{{ rows: 'Result', steps: 'Step by step', plan: 'Plan' }[t]}</button>)}</> : null}
        <span className="meta num">{n(r.rows.length, 'row')}{select && r.examined ? `, ${r.examined.toLocaleString('en-IN')} read` : ''}</span>
      </div>
      {tab === 'rows' && (r.rows.length ? <Grid cols={r.cols} rows={text(r.rows)} num={r.num} /> : <div className="say soft">No rows. The query ran, but nothing matched.</div>)}
      {tab === 'steps' && (steps ? <Xray steps={steps} /> : <div className="say soft">Step by step works for a single SELECT without WITH, on small tables.</div>)}
      {tab === 'plan' && (plans?.length ? <Plan rows={plans} /> : <div className="say soft">There is no plan to show for this statement.</div>)}
    </div>
  )
}
const NAMES: Record<string, string> = { from: 'FROM', join: 'JOIN', where: 'WHERE', group: 'GROUP BY', having: 'HAVING', select: 'SELECT', distinct: 'DISTINCT', order: 'ORDER BY', limit: 'LIMIT' }
/** Walk through a query in the order the database works, watching rows fall away. */
export function Xray({ steps, start = 0 }: { steps: TraceStep[]; start?: number }) {
  const [at, go] = useState(Math.min(start, steps.length - 1))
  const s = steps[at]!
  const order = s.groups ? s.rows.map((_, i) => i).sort((a, b) => s.groups![a]! - s.groups![b]! || a - b) : s.rows.map((_, i) => i)
  const names = s.groups ? s.note?.split(' | ') : undefined
  return (
    <div className="xray">
      <div className="stairs" role="group" aria-label="Steps of the query">{steps.map((x, i) => <button key={i} aria-current={i === at ? 'step' : undefined} style={{ marginTop: i * 5 }} onClick={() => go(i)}>{NAMES[x.stage]}<b className="num">{x.stage === 'group' ? n(x.count, 'group') : n(x.count, 'row')}</b></button>)}</div>
      <p className="title">{at + 1}. {s.title}{s.note && !s.groups ? <span className="soft" style={{ fontWeight: 450, fontStretch: '100%' }}>. {s.note}</span> : null}</p>
      <div className="grid-wrap" tabIndex={0} role="region" aria-label="Rows at this step">
        <table className="grid" key={at}><thead><tr>{names && <th scope="col">group</th>}{s.cols.map((c, i) => <th key={i} scope="col">{c}</th>)}</tr></thead>
          <tbody>{order.map((i, p) => { const g = s.groups?.[i], first = g !== undefined && (p === 0 || s.groups![order[p - 1]!] !== g); return <Falling key={i} gone={s.kept ? !s.kept[i] : false} cls={g !== undefined ? `g${g % 4}${first && p ? ' edge' : ''}` : ''}>{names && <td>{first ? names[g!] ?? g! + 1 : ''}</td>}{s.rows[i]!.map((v, j) => <td key={j} className={v === null ? 'nul' : ''}>{v === null ? 'NULL' : v}</td>)}</Falling> })}</tbody></table>
      </div>
      <div className="row" style={{ marginTop: 10 }}><button className="btn sm quiet" disabled={!at} onClick={() => go(at - 1)}>Back</button><button className="btn sm" disabled={at === steps.length - 1} onClick={() => go(at + 1)}>Next step</button><span className="soft small">{s.kept ? `${s.kept.filter((k) => !k).length} fell away here` : ''}</span></div>
    </div>
  )
}
function Falling({ gone, cls, children }: { gone: boolean; cls: string; children: ReactNode }) {
  const [now, set] = useState(false)
  useEffect(() => { if (!gone) return; const t = setTimeout(() => set(true), 260); return () => clearTimeout(t) }, [gone])
  return <tr className={`${cls}${gone && now ? ' gone' : ''}`}>{children}{gone && <td className="sr">removed</td>}</tr>
}
const WAY: Record<string, string> = { const: 'finds one row by its unique key', eq_ref: 'finds one row per earlier row, by unique key', ref: 'follows an index to the matching rows', range: 'walks part of an index', index: 'reads a whole index', ALL: 'reads the whole table', index_merge: 'uses several indexes and merges them' }
function Plan({ rows }: { rows: PlanRow[] }) {
  return <div style={{ padding: '12px 14px' }}><ul style={{ margin: '0 0 10px', paddingLeft: 18 }}>{rows.filter((r) => r.table).map((r, i) => <li key={i}><b>{r.table}</b>: {WAY[r.type ?? ''] ?? r.type}{r.key ? <> (<code>{r.key}</code>)</> : null}, about {n(r.rows ?? 0, 'row')}{/filesort/.test(r.extra) ? ', then sorts' : ''}{/temporary/.test(r.extra) ? ', using a temporary table' : ''}{/Using index(;|$)/.test(r.extra) ? ', without touching the table' : ''}.</li>)}</ul>
    <Grid cols={['table', 'type', 'possible_keys', 'key', 'key_len', 'ref', 'rows', 'Extra']} rows={rows.map((r) => [r.table, r.type, r.possible, r.key, r.keyLen, r.ref, r.rows === null ? null : String(r.rows), r.extra])} /></div>
}

// ---- documents ----
const DOC = /('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*")|(\b(?:ObjectId|ISODate|Decimal128)\b)|(-?\b\d+(?:\.\d+)?\b)|(\b(?:true|false|null|undefined)\b)|([A-Za-z_$][\w$]*)(?=:)/g
export function paintDoc(t: string): ReactNode[] { const out: ReactNode[] = []; let at = 0, i = 0; for (const m of t.matchAll(DOC)) { out.push(t.slice(at, m.index)); out.push(<span key={i++} className={m[1] ? 'ds' : m[2] ? 'db' : m[3] ? 'dn' : m[4] ? 'db' : 'dk'}>{m[0]}</span>); at = m.index + m[0].length } out.push(t.slice(at)); return out }
export const DocText = memo(({ v, width }: { v: unknown; width?: number }) => <pre>{paintDoc(mshow(v, 0, width ?? 74))}</pre>)
export function Docs({ docs, limit = 20, width }: { docs: Doc[]; limit?: number; width?: number }) { return <div className="docs" tabIndex={0} role="region" aria-label="Documents">{docs.slice(0, limit).map((d, i) => <DocText key={i} v={d} width={width} />)}{docs.length > limit && <div className="soft">…and {docs.length - limit} more. Add .limit() or a filter to see less.</div>}</div> }
export function MongoResults({ results, trace, explain }: { results: MResult[]; trace?: (s: string) => StageTrace[] | null; explain?: (s: string) => Doc | null }) {
  if (!results.length) return <div className="res"><div className="say soft">Done. This line has nothing to print.</div></div>
  return <>{(results.length > 14 ? results.slice(-14) : results).map((r, i) => <OneMongo key={i} r={r} trace={trace} explain={explain} />)}</>
}
function OneMongo({ r, trace, explain }: { r: MResult; trace?: (s: string) => StageTrace[] | null; explain?: (s: string) => Doc | null }) {
  const [tab, setTab] = useState<'docs' | 'steps' | 'plan'>('docs')
  const agg = r.k === 'docs' && /\.aggregate\s*\(/.test(r.sql)
  const steps = useMemo(() => (tab === 'steps' && trace && r.k === 'docs' ? trace(r.sql) : null), [tab, r, trace])
  const ex = useMemo(() => (tab === 'plan' && explain && r.k === 'docs' ? explain(r.sql) : null), [tab, r, explain])
  if (r.k === 'err') return <div className="res" role="alert"><div className="say err"><b>{r.type}:</b> {r.msg}{r.details?.length ? <ul style={{ margin: '6px 0 0' }}>{r.details.map((d) => <li key={d}>{d}</li>)}</ul> : null}</div></div>
  if (r.k === 'print') return <div className="res"><div className="docs" tabIndex={0} role="region" aria-label="Output"><pre>{r.text}</pre></div></div>
  if (r.k === 'value') return <div className="res">{typeof r.v === 'string' ? <div className="docs" tabIndex={0} role="region" aria-label="Result"><pre>{r.v}</pre></div> : <div className="docs" tabIndex={0} role="region" aria-label="Result"><DocText v={r.v} /></div>}</div>
  return (
    <div className="res">
      <div className="tabs" role="tablist"><button role="tab" aria-selected={tab === 'docs'} onClick={() => setTab('docs')}>Result</button>{agg && trace && <button role="tab" aria-selected={tab === 'steps'} onClick={() => setTab('steps')}>Stage by stage</button>}{explain && r.stats && <button role="tab" aria-selected={tab === 'plan'} onClick={() => setTab('plan')}>Plan</button>}<span className="meta num">{n(r.docs.length, 'document')}{r.stats ? `, ${r.stats.docs.toLocaleString('en-IN')} read` : ''}</span></div>
      {tab === 'docs' && (r.docs.length ? <Docs docs={r.docs} /> : <div className="say soft">No documents. The query ran, but nothing matched.</div>)}
      {tab === 'steps' && (steps ? <Stages steps={steps} /> : <div className="say soft">Nothing to show stage by stage.</div>)}
      {tab === 'plan' && (ex ? <Docs docs={[ex]} /> : <div className="say soft">No plan for this line.</div>)}
    </div>
  )
}
export function Stages({ steps }: { steps: StageTrace[] }) {
  const [at, go] = useState(0)
  const s = steps[at]!
  return <div className="xray"><div className="stairs" role="group" aria-label="Stages of the pipeline">{steps.map((x, i) => <button key={i} aria-current={i === at ? 'step' : undefined} style={{ marginTop: i * 5 }} onClick={() => go(i)}>{x.stage}<b className="num">{x.count} out</b></button>)}</div>
    <p className="title">{at === 0 ? `Everything in ${s.stage}` : `After ${s.stage}`}</p><Docs docs={s.docs} limit={8} />
    <div className="row" style={{ marginTop: 10 }}><button className="btn sm quiet" disabled={!at} onClick={() => go(at - 1)}>Back</button><button className="btn sm" disabled={at === steps.length - 1} onClick={() => go(at + 1)}>Next stage</button></div></div>
}
