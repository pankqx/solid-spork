import { createContext, lazy, Suspense, useContext, useEffect, useId, useState, type ReactNode } from 'react'
import type { Block, Task } from '@/content/types'
import { checkMongo, checkSql, type Verdict } from '@/content/check'
import type { WorldName } from '@/content/worlds'
import type { MongoWorldName } from '@/content/mongo-worlds'
import { bet, set, touchDay, useProgress } from '@/store/progress'
import { SURE } from '@/store/memory'
import { Code, Editor } from './code'
import { type Lab, Results, Runner, useLab } from './lab'
import { Sessions } from './sessions'

const Sim = lazy(() => import('@/sims'))
export const Html = ({ h, className = 'prose' }: { h: string; className?: string }) => <div className={className} dangerouslySetInnerHTML={{ __html: h }} />
/** Lets a block tell the page which database it just used, so the side panel can show it. */
export const Active = createContext<(l: Lab) => void>(() => {})

/** Say how sure you are before you see the answer. */
export function Sure({ value, onPick, disabled }: { value: number | null; onPick: (p: number) => void; disabled?: boolean }) {
  return <div className="sure" role="group" aria-label="How sure are you?">{SURE.map((s) => <button key={s.p} aria-pressed={value === s.p} disabled={disabled} onClick={() => onPick(s.p)}>{s.t}<small className="num">{Math.round(s.p * 100)}%</small></button>)}</div>
}
export function Choice({ opts, pick, onPick, open }: { opts: { text: string; right: boolean }[]; pick: number | null; onPick: (i: number) => void; open: boolean }) {
  return <div className="opts">{opts.map((o, i) => <button key={i} className={`opt${open ? (o.right ? ' right' : pick === i ? ' wrong' : '') : ''}`} aria-pressed={pick === i} disabled={open} onClick={() => onPick(i)}><span dangerouslySetInnerHTML={{ __html: o.text }} />{open && (o.right || pick === i) && <span className="mark">{o.right ? 'Right' : 'Your pick'}</span>}</button>)}</div>
}
export function Predict({ b, lang, children }: { b: Block & { k: 'predict' }; lang: 'sql' | 'js'; children?: ReactNode }) {
  const [pick, setPick] = useState<number | null>(null), [sure, setSure] = useState<number | null>(null), [open, setOpen] = useState(false)
  const right = pick !== null && b.opts[pick]!.right
  return (
    <div className="ask" role="group" aria-label="Prediction">
      <h2 className="h3">Guess before you run it</h2><div className="prose" dangerouslySetInnerHTML={{ __html: b.q }} />
      {b.code && <Code code={b.code} lang={lang} />}
      <Choice opts={b.opts} pick={pick} onPick={setPick} open={open} />
      {!open && pick !== null && <><p style={{ margin: 0, fontWeight: 620 }}>How sure are you?</p><Sure value={sure} onPick={(p) => { setSure(p); setOpen(true); bet(p, right, 'predict'); touchDay() }} /></>}
      {open && <div className={`verdict ${right ? 'ok' : 'no'}`} role="status"><b>{right ? (sure! < 0.6 ? 'Right, and you doubted yourself.' : 'Right.') : sure! > 0.8 ? 'Not this time, and you were very sure. This is the kind worth remembering.' : 'Not quite.'}</b><Html h={b.why} />{children}</div>}
    </div>
  )
}
function Quiz({ b }: { b: Block & { k: 'quiz' } }) {
  const [pick, setPick] = useState<number | null>(null)
  return <div className="ask" role="group" aria-label="Question"><Html h={b.q} /><Choice opts={b.opts} pick={pick} onPick={(i) => { setPick(i); touchDay() }} open={pick !== null} />{pick !== null && <div className={`verdict ${b.opts[pick]!.right ? 'ok' : 'no'}`} role="status"><Html h={b.why} /></div>}</div>
}
const drafts = { get: (k: string) => { try { return sessionStorage.getItem('draft:' + k) } catch { return null } }, set: (k: string, v: string) => { try { sessionStorage.setItem('draft:' + k, v) } catch { /* no storage: the draft lives until you leave */ } } }

export function TaskBox({ t, id, world, setup = '', before = '', db, title = 'Your turn', onDone, store = 'tasks' }: { t: Task; id: string; world: string; setup?: string; before?: string; db: 'mysql' | 'mongo'; title?: string; onDone?: () => void; store?: 'tasks' | 'problems' }) {
  const kind = db === 'mongo' ? 'js' : 'sql'
  const lab = useLab(kind, world, setup + (before ? '\n' + before : ''))
  const active = useContext(Active)
  const saved = useProgress()[store][id]
  const [src, setSrc] = useState(() => drafts.get(id) ?? t.starter), [v, setV] = useState<Verdict | null>(null), [hints, setHints] = useState(0), [answer, setAnswer] = useState(false), [pending, setPending] = useState<string | null>(null)
  const uid = useId()
  // Every run starts from fresh tables, so what you see is exactly what gets checked.
  useEffect(() => { if (pending === null) return; lab.run(pending); setPending(null) }, [lab.db, lab.sh, pending]) // eslint-disable-line
  useEffect(() => { if (lab.version) active(lab) }, [lab.version, lab, active])
  const run = () => {
    if (!src.trim()) return
    drafts.set(id, src)
    lab.reset(); setPending(src)
    const r = db === 'mongo' ? checkMongo(t, src, world as MongoWorldName, setup, before) : checkSql(t, src, world as WorldName, setup, before)
    setV(r)
    if (r.ok && !saved) { set((s) => ({ [store]: { ...s[store], [id]: Date.now() } })); touchDay() }
    if (r.ok) onDone?.()
  }
  return (
    <section className={`task${saved ? ' done' : ''}`} aria-labelledby={uid}>
      <div className="goal"><h2 className="h3" id={uid}>{title}{saved ? <span>Done</span> : null}</h2><Html h={t.goal} /></div>
      <Editor value={src} onChange={setSrc} onRun={run} lang={kind} label="Your answer" min={4} />
      <div className="bar"><button className="btn sm" onClick={run}>Run and check</button>{hints < t.hints.length && <button className="link" onClick={() => setHints(hints + 1)}>{hints ? 'Another hint' : 'Hint'}</button>}{(hints >= t.hints.length || saved) && <button className="link" onClick={() => setAnswer(!answer)}>{answer ? 'Hide the answer' : 'Show an answer'}</button>}{src !== t.starter && <button className="link" onClick={() => { setSrc(t.starter); setV(null) }}>Clear</button>}<span className="hint">Ctrl + Enter</span></div>
      {t.hints.slice(0, hints).map((h, i) => <div key={i} className="aside" style={{ margin: 0, clipPath: 'none', maxWidth: 'none' }}><Html h={h} /></div>)}
      {answer && <Code code={t.answer} lang={kind} />}
      {v && <div className={`verdict ${v.ok ? 'ok' : 'no'}`} style={{ marginTop: 0 }} role="status">{v.ok ? <><b>That is it.</b>{t.why && <Html h={t.why} />}</> : v.why}</div>}
      {lab.out.length > 0 && <Results lab={lab} />}
    </section>
  )
}
export function Blocks({ blocks, lab, world, setup, db, lesson, chain }: { blocks: Block[]; lab: Lab | null; world: string; setup: string; db: string; lesson: string; chain?: boolean }) {
  const active = useContext(Active)
  let before = '', taskNo = 0
  return <>{blocks.map((b, i) => {
    switch (b.k) {
      case 'md': return <Html key={i} h={b.html} />
      case 'run': return lab && <Runner key={i} lab={lab} code={b.code} onRun={() => active(lab)} />
      case 'code': return <div key={i} style={{ maxWidth: 860 }}><Code code={b.code} lang={b.lang} /></div>
      case 'predict': return <Predict key={i} b={b} lang={db === 'mongo' ? 'js' : 'sql'}>{b.code && lab && <Runner lab={lab} code={b.code} onRun={() => active(lab)} />}</Predict>
      case 'quiz': return <Quiz key={i} b={b} />
      case 'task': { const prev = before; if (chain) before += b.answer.replace(/;?\s*$/, ';\n'); taskNo++; return <TaskBox key={i} t={b} id={`${lesson}#${b.id}`} world={world} setup={setup} before={chain ? prev : ''} db={db === 'mongo' ? 'mongo' : 'mysql'} title={chain ? `Stage ${taskNo}` : 'Your turn'} /> }
      case 'recall': return null
      case 'sessions': return <Sessions key={i} steps={b.steps} world={world} setup={setup} level={b.level} />
      case 'note': return <aside key={i} className="aside"><Html h={b.html} className="" /></aside>
      case 'trap': return <aside key={i} className="aside trap"><strong>Common trap</strong><Html h={b.html} className="" /></aside>
      case 'real': return <aside key={i} className="aside real"><strong>On a real server</strong><Html h={b.html} className="" /></aside>
      case 'sim': return <div key={i} style={{ margin: '1.6em 0', maxWidth: 860 }}><Suspense fallback={<p className="soft">Opening the simulator…</p>}><Sim name={b.name} opt={b.opt} /></Suspense>{b.html && <Html h={b.html} />}</div>
      case 'figure': return <p key={i} className="soft">{b.html}</p>
    }
  })}</>
}
