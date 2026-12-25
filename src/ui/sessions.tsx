import { useMemo, useState } from 'react'
import { openWorld, type WorldName } from '@/content/worlds'
import type { Result, Session } from '@/engine/sql/engine'
import { show } from '@/engine/sql/values'
import { Editor, paint } from './code'
import { LiveTables } from './lab'
import { hintFor } from './hints'

type Who = 'A' | 'B'
interface Line { who: Who; sql: string; r: Result[]; woke?: boolean }
const LEVELS = ['READ UNCOMMITTED', 'READ COMMITTED', 'REPEATABLE READ', 'SERIALIZABLE']
/** Two people on one database. Every line really runs, so blocking and deadlocks are real too. */
export function Sessions({ steps, world = 'bank', setup = '', level: first = 'REPEATABLE READ', free = false }: { steps: { who: Who; sql: string }[]; world?: string; setup?: string; level?: string; free?: boolean }) {
  const [level, setLevel] = useState(LEVELS.includes(first) ? first : 'REPEATABLE READ'), [gen, setGen] = useState(0)
  const box = useMemo(() => { void gen; const db = openWorld(world as WorldName, setup), s = { A: db.session(), B: db.session() }; for (const x of [s.A, s.B]) x.run(`SET SESSION TRANSACTION ISOLATION LEVEL ${level}`); return { db, s } }, [world, setup, level, gen])
  const [log, setLog] = useState<Line[]>([]), [at, setAt] = useState(0), [own, setOwn] = useState({ A: '', B: '' })
  const again = () => { setGen((g) => g + 1); setLog([]); setAt(0) }
  const run = (who: Who, sql: string) => {
    const r = box.s[who].run(sql)
    const woke = box.db.wake().map((w): Line => ({ who: w.session === box.s.A ? 'A' : 'B', sql: '', r: w.results, woke: true }))
    setLog((l) => [...l, { who, sql, r }, ...woke])
  }
  const next = steps[at], stuck = next && box.s[next.who].pending
  const locks = [...box.db.rowLocks].map(([row, l]) => ({ t: row.t.name, id: show((row.v.find((v) => v.data)?.data ?? [])[0] ?? null), mode: l.mode, by: [...l.by].map((i) => (box.s.A.trx?.id === i ? 'A' : 'B')).join(' and ') }))
  const pane = (who: Who) => (
    <div style={{ minWidth: 0 }}>
      <h2 className="h3" style={{ margin: 0, padding: '8px 14px 6px', background: who === 'A' ? 'var(--rani)' : 'var(--pool-2)', color: who === 'A' ? 'var(--page)' : '#eafaf6' }}>Session {who} <span style={{ fontWeight: 450, fontStretch: '100%', fontSize: '0.9rem' }}>{box.s[who].pending ? 'waiting for a lock' : box.s[who].trx ? 'inside a transaction' : 'idle'}</span></h2>
      <div className="codeblock" style={{ margin: 0, minHeight: 150 }}>{log.filter((l) => l.who === who).map((l, i) => <div key={i} style={{ marginBottom: 8 }}>{l.sql && <div>{paint(l.sql, 'sql')}</div>}<div style={{ paddingLeft: 12, opacity: 0.95 }}>{l.r.map((r, j) => <Brief key={j} r={r} woke={l.woke} />)}</div></div>)}{!log.some((l) => l.who === who) && <span className="t-c">Nothing has run here yet.</span>}</div>
      {free && <><Editor value={own[who]} onChange={(v) => setOwn({ ...own, [who]: v })} onRun={() => run(who, own[who])} lang="sql" label={`Statement for session ${who}`} /><div className="bar"><button className="btn sm" onClick={() => run(who, own[who])}>Run in {who}</button>{box.s[who].pending && <button className="link" onClick={() => setLog((l) => [...l, { who, sql: '', r: box.s[who].giveUp() }])}>Stop waiting</button>}</div></>}
    </div>
  )
  return (
    <div className="lab-block" style={{ maxWidth: free ? 1180 : 860 }}>
      <div className="row between" style={{ marginBottom: 10 }}>
        {steps.length ? <div className="row"><button className="btn sm" disabled={!next || !!stuck} onClick={() => { run(next!.who, next!.sql); setAt(at + 1) }}>{next ? `Run line ${at + 1} of ${steps.length} in ${next.who}` : 'That was the last line'}</button><button className="link" onClick={again}>Start over</button></div> : <button className="link" onClick={again}>Start over</button>}
        <label className="small">Isolation level <select value={level} onChange={(e) => { setLevel(e.target.value); setLog([]); setAt(0) }} style={{ background: 'var(--slab)', border: '2px solid var(--line)', padding: '6px 8px', minHeight: 38 }}>{LEVELS.map((l) => <option key={l}>{l}</option>)}</select></label>
      </div>
      {next && <div className="codeblock" style={{ marginBottom: 8, padding: '10px 14px' }}><span className="t-c">Next, in {next.who}: </span>{paint(next.sql, 'sql')}</div>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: 4 }}>{pane('A')}{pane('B')}</div>
      <div className="res" style={{ borderTop: '2px solid var(--code)', marginTop: 4 }}><div className="say small">{locks.length ? <>Locked now: {locks.slice(0, 8).map((l, i) => <span key={i}>{i ? ', ' : ''}<b>{l.t} {l.id}</b> by {l.by} ({l.mode === 'X' ? 'exclusive' : 'shared'})</span>)}.</> : 'No row is locked right now.'}</div></div>
      {free && <div style={{ marginTop: 14 }}><h2 className="h3">What is committed</h2><LiveTables db={box.db} version={log.length + gen * 1000} /></div>}
    </div>
  )
}
function Brief({ r, woke }: { r: Result; woke?: boolean }) {
  if (r.k === 'rows') return <div>{r.rows.length ? r.rows.slice(0, 8).map((x, i) => <div key={i}>{r.cols.length > 1 || i === 0 ? r.cols.map((c, j) => <span key={j}>{j ? ', ' : ''}<span className="t-c">{c} </span><span className="t-n">{show(x[j]!) ?? 'NULL'}</span></span>) : show(x[0]!)}</div>) : <span className="t-c">no rows</span>}</div>
  if (r.k === 'ok') return <div className="t-s">{woke ? 'The lock is free. Done' : 'Done'}{r.affected ? `, ${r.affected} row${r.affected === 1 ? '' : 's'}` : ''}</div>
  if (r.k === 'wait') return <div className="t-n">Waiting for a lock…</div>
  return <div style={{ color: '#ffb0a0' }}>Error {r.code}: {r.msg}<div className="t-c">{hintFor(r.code, r.msg, r.sql)}</div></div>
}
export type { Session }
