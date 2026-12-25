import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { openWorld, type WorldName } from '@/content/worlds'
import { openMongo, type MongoWorldName } from '@/content/mongo-worlds'
import type { Database, PlanRow, Result, Session, TraceStep } from '@/engine/sql/engine'
import { show } from '@/engine/sql/values'
import type { MResult, Shell } from '@/engine/mongo/shell'
import type { Doc } from '@/engine/mongo/values'
import type { StageTrace } from '@/engine/mongo/engine'
import { Editor } from './code'
import { DocText, Grid, MongoResults, SqlResults } from './results'

export interface Lab { kind: 'sql' | 'js'; run(src: string): void; reset(): void; trace(s: string): TraceStep[] | StageTrace[] | null; plan(s: string): PlanRow[] | Doc | null; out: Result[] | MResult[]; db?: Database; session?: Session; sh?: Shell; version: number }
/** A live database for one lesson, task or page. It belongs to this tab and can be reset at any time. */
export function useLab(kind: 'sql' | 'js', world: string, setup = ''): Lab {
  const [gen, setGen] = useState(0), [version, bump] = useState(0)
  const [out, setOut] = useState<Result[] | MResult[]>([])
  const box = useMemo(() => { void gen; if (kind === 'sql') { const db = openWorld(world as WorldName, setup); return { db, session: db.session() } } return { sh: openMongo(world as MongoWorldName, setup) } }, [kind, world, setup, gen])
  useEffect(() => setOut([]), [box])
  const run = useCallback((src: string) => { setOut(box.session ? box.session.run(src) : box.sh!.run(src)); bump((v) => v + 1) }, [box])
  const reset = useCallback(() => setGen((g) => g + 1), [])
  const trace = useCallback((s: string) => (box.session ? box.session.trace(s) : box.sh!.trace(s)), [box])
  const plan = useCallback((s: string) => (box.session ? box.session.explain(s) : box.sh!.explain(s)), [box])
  return { kind, run, reset, trace, plan, out, ...box, version }
}
export const Results = ({ lab, out = lab.out }: { lab: Lab; out?: Result[] | MResult[] }) => lab.kind === 'sql' ? <SqlResults results={out as Result[]} trace={lab.trace as never} plan={lab.plan as never} /> : <MongoResults results={out as MResult[]} trace={lab.trace as never} explain={lab.plan as never} />

/** An example you can run and change. */
export function Runner({ lab, code, onRun, label = 'Example query' }: { lab: Lab; code: string; onRun?: () => void; label?: string }) {
  const [src, set] = useState(code), [out, setOut] = useState<Result[] | MResult[] | null>(null)
  const go = () => { const r = lab.session ? lab.session.run(src) : lab.sh!.run(src); setOut(r); lab.run(''); onRun?.() }
  return (
    <div className="lab-block"><Editor value={src} onChange={set} onRun={go} lang={lab.kind} label={label} min={src.split('\n').length} />
      <div className="bar"><button className="btn sm" onClick={go}>Run</button>{src !== code && <button className="link" onClick={() => set(code)}>Put it back</button>}<span className="hint">Ctrl + Enter</span></div>
      {out && <Results lab={lab} out={out} />}
    </div>
  )
}

/** The tables as they are right now. Cells that just changed soak up water for a moment. */
export function LiveTables({ db, session, version, rows = 14, focus = '' }: { db: Database; session?: Session; version: number; rows?: number; focus?: string }) {
  const seen = useRef<{ db: Database; cells: Map<string, string | null> } | null>(null)
  const now = useMemo(() => { void version; const at = (n: string) => { const i = focus.search(new RegExp(`\\b${n}\\b`, 'i')); return i < 0 ? 1e9 : i }; return [...db.tables.values()].sort((a, b) => at(a.name) - at(b.name)).map((t) => ({ t, view: db.peek(t.name, session)! })) }, [db, session, version, focus])
  const old = seen.current?.db === db ? seen.current.cells : null
  const cells = new Map<string, string | null>()
  const parts = now.map(({ t, view }) => ({ name: t.name, cols: view.cols.map((c) => c.name), total: view.rows.length, rows: view.rows.slice(0, rows).map((r, i) => ({ id: view.ids[i]!, vals: r.map((v, j) => { const k = `${t.name}.${view.ids[i]}.${view.cols[j]!.name}`, s = show(v); cells.set(k, s); return { s, fresh: !!old && old.get(k) !== s } }) })) }))
  useEffect(() => { seen.current = { db, cells } })
  if (!parts.length) return <p className="soft small">No tables yet. They will appear here as you create them.</p>
  return <div className="live">{parts.map((p) => <section key={p.name}><h2 className="h3">{p.name}<span className="num">{p.total} rows</span></h2><div className="grid-wrap" tabIndex={0} role="region" aria-label={`Table ${p.name}`}><table className="grid"><thead><tr>{p.cols.map((c) => <th key={c} scope="col">{c}</th>)}</tr></thead><tbody>{p.rows.map((r) => <tr key={r.id}>{r.vals.map((v, j) => <td key={j + (v.fresh ? 'n' + version : '')} className={`${v.s === null ? 'nul' : ''}${v.fresh ? ' new' : ''}`}>{v.s === null ? 'NULL' : v.s}</td>)}</tr>)}</tbody></table></div></section>)}</div>
}
export function LiveDocs({ sh, version }: { sh: Shell; version: number }) {
  void version
  const c = [...sh.db.colls.values()]
  if (!c.length) return <p className="soft small">No collections yet. Insert a document and one will appear here.</p>
  return <div className="live">{c.map((x, i) => <details key={x.name} open={i === 0}><summary>{x.name} <span className="soft small num" style={{ fontWeight: 450, fontStretch: '100%' }}>{x.docs.length} documents</span></summary><div className="docs" tabIndex={0} role="region" aria-label={`Documents in ${x.name}`}>{x.docs.slice(0, 8).map((d, j) => <DocText key={j} v={d} width={46} />)}{x.docs.length > 8 && <span className="soft small">and {x.docs.length - 8} more</span>}</div></details>)}</div>
}
export const Live = ({ lab, focus }: { lab: Lab; focus?: string }) => lab.db ? <LiveTables db={lab.db} session={lab.session} version={lab.version} focus={focus} /> : <LiveDocs sh={lab.sh!} version={lab.version} />
export { Grid }
