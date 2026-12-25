import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import cards from 'virtual:cards'
import { bet, get, set, streak, touchDay, useProgress } from '@/store/progress'
import { recall, review, water, type Grade } from '@/store/memory'
import { KINDS, makePuzzle, type Kind, type Puzzle } from '@/brain/puzzles'
import { Choice, Html, Sure } from '@/ui/blocks'
import { Code } from '@/ui/code'
import { Grid, paintDoc } from '@/ui/results'
import { leaves, height, type Node } from '@/sims/btree'
import { useTitle } from '@/ui/frame'

type Item = { t: 'card'; id: string } | { t: 'puzzle'; p: Puzzle }
const kinds = Object.keys(KINDS) as Kind[]
const seed = () => Math.floor(Math.random() * 2 ** 31)
const secs = (n: number) => { const s = Math.max(1, Math.round(n)); return s < 90 ? `${s} second${s === 1 ? '' : 's'}` : `${Math.round(s / 60)} minutes` }
export function plan(now: number): Item[] {
  const s = get(), due = Object.entries(s.cards).filter(([id, m]) => cards[id] && m.due <= now).sort((a, b) => recall(a[1], now) - recall(b[1], now)).slice(0, 8).map(([id]): Item => ({ t: 'card', id }))
  // Weaker kinds of puzzle come up more often.
  const score = (k: Kind) => { const p = s.puzzles[k]; return Math.random() * (p ? 0.4 + p.ok / Math.max(1, p.n) : 0.7) }
  const pz = [...kinds].sort((a, b) => score(a) - score(b)).slice(0, due.length > 5 ? 3 : 5).map((k): Item => ({ t: 'puzzle', p: makePuzzle(k, s.puzzles[k]?.lv ?? 1, seed()) }))
  const out: Item[] = []; while (due.length || pz.length) { if (due.length) out.push(due.shift()!); if (due.length > pz.length) out.push(due.shift()!); if (pz.length) out.push(pz.shift()!) }
  return out
}
/** Write down how a puzzle went, and make that kind harder or easier. */
export function score(k: Kind, ok: boolean, p: number) { bet(p, ok, k); set((s) => { const o = s.puzzles[k] ?? { n: 0, ok: 0, lv: 1 }; const n = o.n + 1, good = o.ok + (ok ? 1 : 0); return { puzzles: { ...s.puzzles, [k]: { n, ok: good, lv: ok ? Math.min(3, o.lv + (n % 2 === 0 || p > 0.8 ? 1 : 0)) : Math.max(1, o.lv - 1) } } } }); touchDay() }

export default function Dip() {
  useTitle('Daily dip')
  const p = useProgress(), [items, setItems] = useState<Item[] | null>(null), [at, setAt] = useState(0), [right, setRight] = useState(0), [only, setOnly] = useState<Kind | null>(null)
  const now = Date.now(), due = Object.entries(p.cards).filter(([id, m]) => cards[id] && m.due <= now).length, w = water(p.cards, now)
  const start = () => { setItems(plan(Date.now())); setAt(0); setRight(0); setOnly(null) }
  const drill = (k: Kind) => { setOnly(k); setItems([{ t: 'puzzle', p: makePuzzle(k, get().puzzles[k]?.lv ?? 1, seed()) }]); setAt(0); setRight(0) }
  if (items && at < items.length) {
    const it = items[at]!, next = (ok: boolean) => { if (ok) setRight(right + 1); if (only) setItems([...items, { t: 'puzzle', p: makePuzzle(only, get().puzzles[only]?.lv ?? 1, seed()) }]); setAt(at + 1); window.scrollTo(0, 0) }
    return <div className="narrow"><div className="row between"><span className="soft num">{only ? `${KINDS[only].title}: ${at + 1}` : `${at + 1} of ${items.length}`}</span><button className="link" onClick={() => setItems(null)}>Stop here</button></div>{it.t === 'card' ? <Flash key={at} id={it.id} next={next} /> : <Solve key={at} p={it.p} next={next} />}</div>
  }
  return (
    <div className="wide">
      {items ? <><h1>Dip done</h1><p className="lede">{right} of {items.length} right. {streak(p.days) > 1 ? `That is ${streak(p.days)} days in a row.` : 'Come back tomorrow and it becomes a streak.'}</p></> : <><h1>Daily dip</h1><p className="lede">About five minutes. Questions from steps you have finished come back just before you would forget them, mixed with puzzles to solve in your head.</p></>}
      <div className="row"><button className="btn" onClick={start}>{items ? 'Another dip' : 'Start today’s dip'}</button><span className="soft">{due ? `${due} question${due > 1 ? 's are' : ' is'} ready to come back.` : Object.keys(p.cards).length ? 'No question is due yet, so today is all puzzles.' : 'Finish a step in the well and its questions will start to appear here.'}</span></div>
      {Object.keys(p.cards).length > 0 && <div className="slab" style={{ marginTop: 26, maxWidth: 760 }}><h2>Water at {Math.round(w * 100)}%</h2><div style={{ height: 26, background: 'var(--slab-2)' }} role="img" aria-label={`Water level ${Math.round(w * 100)} percent`}><div style={{ height: '100%', width: `${w * 100}%`, background: 'var(--pool)' }} /></div><p className="small" style={{ marginTop: 10 }}>The share of {Object.keys(p.cards).length} questions you would probably still answer right now. It is an estimate from how each review went and how long ago it was.</p></div>}
      <h2 style={{ marginTop: 44 }}>Puzzles, one kind at a time</h2><p className="soft">They get harder as you get them right. Work them out in your head before you pick.</p>
      <div className="grid2">{kinds.map((k) => { const s = p.puzzles[k]; return <button key={k} className="slab" style={{ textAlign: 'left', border: 0 }} onClick={() => drill(k)}><h3>{KINDS[k].title}</h3><p style={{ margin: 0 }}>{KINDS[k].about}</p><p className="small soft num" style={{ margin: '8px 0 0' }}>{s ? `${s.ok} of ${s.n} right, now at difficulty ${s.lv} of 3` : 'Not tried yet'}</p></button> })}</div>
    </div>
  )
}
function Flash({ id, next }: { id: string; next: (ok: boolean) => void }) {
  const c = cards[id]!, [open, setOpen] = useState(false)
  const grade = (g: Grade) => { set((s) => ({ cards: { ...s.cards, [id]: review(s.cards[id]!, g, Date.now()) } })); touchDay(); next(g !== 'forgot') }
  return <section className="ask" style={{ marginTop: 12 }}><p className="soft small">{c.title ? <>From <Link to={`/step/${c.from}`}>{c.title}</Link></> : c.topic}</p><h2 dangerouslySetInnerHTML={{ __html: c.q }} />{open ? <><Html h={c.a} /><p style={{ fontWeight: 620, margin: '18px 0 8px' }}>How did it go?</p><div className="row"><button className="btn sm quiet" onClick={() => grade('forgot')}>Forgot</button><button className="btn sm quiet" onClick={() => grade('hard')}>Hard</button><button className="btn sm" onClick={() => grade('good')}>Knew it</button><button className="btn sm wet" onClick={() => grade('easy')}>Easy</button></div></> : <><p className="soft">Say the answer to yourself first.</p><button className="btn" onClick={() => setOpen(true)}>Show the answer</button></>}</section>
}
function MiniTree({ root }: { root: Node }) {
  const pos: { n: Node; x: number; y: number; w: number }[] = [], at = new Map<number, (typeof pos)[number]>(); let x = 0
  const put = (n: Node, d: number): number => { const w = n.keys.length * 30 + 10; if (!n.kids) { const p = { n, x, y: d * 62, w }; pos.push(p); at.set(n.id, p); x += w + 12; return p.x + w / 2 } const c = n.kids.map((k) => put(k, d + 1)), m = (c[0]! + c.at(-1)!) / 2, p = { n, x: m - w / 2, y: d * 62, w }; pos.push(p); at.set(n.id, p); return m }
  put(root, 0)
  const h = height({ root, max: 3, next: 0 })
  return <div className="scroll-x"><svg viewBox={`-3 -3 ${x} ${h * 62 - 24}`} style={{ width: Math.min(700, x * 1.15), display: 'block', margin: '8px 0 14px' }} role="img" aria-label={`Leaves: ${leaves({ root, max: 3, next: 0 }).map((l) => l.keys.join(' ')).join(', ')}`}>{pos.flatMap((p) => (p.n.kids ?? []).map((k) => { const c = at.get(k.id)!; return <path key={k.id} d={`M${p.x + p.w / 2} ${p.y + 28}V${p.y + 45}H${c.x + c.w / 2}V${c.y}`} fill="none" stroke="var(--line)" strokeWidth="2.5" /> }))}{pos.map((p) => <g key={p.n.id} transform={`translate(${p.x} ${p.y})`}><rect width={p.w} height="28" fill={p.n.kids ? 'var(--act)' : 'var(--pool-2)'} />{p.n.keys.map((k, i) => <text key={i} x={20 + i * 30} y="19" textAnchor="middle" fontSize="14" fontWeight="650" fill={p.n.kids ? 'var(--act-ink)' : '#eafaf6'}>{k}</text>)}</g>)}</svg></div>
}
export function Solve({ p, next }: { p: Puzzle; next: (ok: boolean) => void }) {
  const [pick, setPick] = useState<number | null>(null), [sure, setSure] = useState<number | null>(null), t0 = useMemo(() => Date.now(), [])
  const open = sure !== null, ok = pick !== null && p.opts[pick]!.right
  return (
    <section className="ask" style={{ marginTop: 12 }}>
      <p className="soft small">{KINDS[p.kind].title.replace('?', '')}, difficulty {p.lv}</p><h2 dangerouslySetInnerHTML={{ __html: p.ask }} />
      {p.tables && <div className="row" style={{ alignItems: 'flex-start', gap: 16 }}>{p.tables.map((t) => <div key={t.name}><b>{t.name}</b><Grid cols={t.cols} rows={t.rows} /></div>)}</div>}
      {p.docs && <div className="docs" style={{ padding: 0, margin: '8px 0', maxHeight: 'none' }}>{p.docs.map((d, i) => <pre key={i}>{paintDoc(d)}</pre>)}</div>}
      {p.tree && <MiniTree root={p.tree.root} />}
      {p.facts && <div className="codeblock" style={{ margin: '10px 0' }}>{p.facts.map((f) => <div key={f}>{f}</div>)}</div>}
      {p.code && <Code code={p.code} lang={p.lang!} />}
      <Choice opts={p.opts} pick={pick} onPick={setPick} open={open} />
      {!open && pick !== null && <><p style={{ margin: 0, fontWeight: 620 }}>How sure are you?</p><Sure value={sure} onPick={(x) => { setSure(x); score(p.kind, p.opts[pick]!.right, x) }} /></>}
      {open && <><div className={`verdict ${ok ? 'ok' : 'no'}`} role="status"><b>{ok ? 'Right' : 'Not this time'}, in {secs((Date.now() - t0) / 1000)}.</b><p dangerouslySetInnerHTML={{ __html: p.why }} /></div><button className="btn" style={{ marginTop: 14 }} onClick={() => next(ok)} autoFocus>Next</button></>}
    </section>
  )
}
