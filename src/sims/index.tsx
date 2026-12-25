import { useMemo, useState, type ReactNode } from 'react'
import * as BT from './btree'
import { analyse as analyseFds, closure, names, parseFds } from './normal'
import { analyse as analyseSchedule, parse as parseSchedule } from './schedule'
import { Sessions } from '@/ui/sessions'

export const SIMS = [
  { name: 'btree', title: 'B+tree', about: 'Insert keys, watch pages split, and see why finding one row in millions takes a handful of reads.' },
  { name: 'sessions', title: 'Two sessions', about: 'Two people on one database. Try to make them block, deadlock or read each other’s unfinished work.' },
  { name: 'crash', title: 'Crash and recovery', about: 'Pull the plug at the worst moment and see how the log brings committed work back.' },
  { name: 'buffer', title: 'Buffer pool', about: 'Memory is small. See which pages stay, which leave, and what a big scan does to the rest.' },
  { name: 'normal', title: 'Normaliser', about: 'Type attributes and dependencies. Get the keys, the normal form and a lossless split.' },
  { name: 'schedule', title: 'Schedule checker', about: 'Is this mix of reads and writes the same as some one-by-one order? Draw the graph and see.' },
  { name: 'shard', title: 'Shard keys', about: 'Pick a key, pour in documents, and see whether the shards share the work.' },
  { name: 'election', title: 'Replica set', about: 'Kill the primary in the middle of a write and find out which writes survive.' },
]
const input = { background: 'var(--slab)', border: '2px solid var(--line)', padding: '7px 10px', minHeight: 42, maxWidth: '100%' } as const
const Say = ({ children }: { children: ReactNode }) => <div className="say" role="status" style={{ background: 'var(--slab-2)', marginTop: 10 }}>{children}</div>

function BTree({ opt }: { opt: Record<string, string> }) {
  const seed = useMemo(() => (opt.keys ?? '10,20,30,40,50').split(',').map(Number), [opt.keys])
  const build = (max: number) => seed.reduce((t, k) => BT.insert(t, k).t, BT.make(max))
  const [t, setT] = useState(() => build(Number(opt.max ?? 3))), [val, setVal] = useState('25'), [notes, setNotes] = useState<string[]>(['Each box is a page. The bottom row holds the data and is linked left to right.']), [lit, setLit] = useState<number[]>([])
  const k = Number(val), ok = val.trim() !== '' && Number.isFinite(k)
  const act = (f: typeof BT.insert) => { if (!ok) return; const r = f(t, k); setT(r.t); setNotes(r.notes); setLit(r.touched) }
  const pos = new Map<number, { x: number; y: number; w: number }>(), W = (n: BT.Node) => Math.max(34, n.keys.length * 34 + 10)
  let x = 0
  const depth = BT.height(t)
  const place = (n: BT.Node, d: number): number => { const w = W(n); if (!n.kids) { pos.set(n.id, { x, y: d * 78, w }); x += w + 16; return pos.get(n.id)!.x + w / 2 } const c = n.kids.map((q) => place(q, d + 1)); const m = (c[0]! + c.at(-1)!) / 2; pos.set(n.id, { x: m - w / 2, y: d * 78, w }); return m }
  place(t.root, 0)
  const all: BT.Node[] = []; const walk = (n: BT.Node) => { all.push(n); n.kids?.forEach(walk) }; walk(t.root)
  const lv = BT.leaves(t), width = Math.max(320, x)
  return (
    <div className="slab">
      <form className="row" onSubmit={(e) => { e.preventDefault(); act(BT.insert) }}><label>Key <input style={{ ...input, width: 90 }} inputMode="numeric" value={val} onChange={(e) => setVal(e.target.value)} /></label><button className="btn sm">Insert</button><button type="button" className="btn sm quiet" onClick={() => { if (!ok) return; const p = BT.path(t, k); setLit(p.map((n) => n.id)); setNotes([`Read ${p.length} page${p.length > 1 ? 's' : ''} from root to leaf. ${BT.has(t, k) ? `${k} is there.` : `${k} is not there, and one leaf was enough to know.`}`]) }}>Find</button><button type="button" className="btn sm quiet" onClick={() => act(BT.remove)}>Delete</button><button type="button" className="link" onClick={() => { let u = t; for (let i = 0; i < 6; i++) u = BT.insert(u, 1 + Math.floor(Math.random() * 98)).t; setT(u); setLit([]); setNotes(['Six random keys went in.']) }}>Add six</button><button type="button" className="link" onClick={() => { setT(build(t.max)); setLit([]) }}>Reset</button>
        <label className="small">Keys per page <select style={{ ...input, minHeight: 36, padding: '4px 6px' }} value={t.max} onChange={(e) => { const max = Number(e.target.value); setT(BT.leaves(t).flatMap((n) => n.keys).reduce((u, q) => BT.insert(u, q).t, BT.make(max))); setLit([]) }}>{[2, 3, 4, 5].map((m) => <option key={m}>{m}</option>)}</select></label></form>
      <div tabIndex={0} role="region" aria-label="The tree" style={{ overflowX: 'auto', marginTop: 16 }}><svg viewBox={`-4 -4 ${width + 8} ${depth * 78 - 30}`} style={{ width: Math.min(width * 1.7, 1100), minWidth: Math.min(width, 700), display: 'block' }} role="img" aria-label={`A B+tree with ${lv.flatMap((n) => n.keys).length} keys and ${depth} levels`}>
        {all.flatMap((n) => (n.kids ?? []).map((c, i) => { const a = pos.get(n.id)!, b = pos.get(c.id)!; const on = lit.includes(c.id) && lit.includes(n.id); const sx = a.x + 5 + i * 34, mid = a.y + 30 + 20; return <path key={c.id} d={`M${sx} ${a.y + 30}V${mid}H${b.x + b.w / 2}V${b.y}`} fill="none" stroke={on ? 'var(--rani)' : 'var(--line)'} strokeWidth={on ? 4 : 2.5} /> }))}
        {lv.slice(0, -1).map((n, i) => { const a = pos.get(n.id)!, b = pos.get(lv[i + 1]!.id)!; return <path key={n.id} d={`M${a.x + a.w} ${a.y + 21}H${b.x}`} stroke="var(--pool)" strokeWidth="3" /> })}
        {all.map((n) => { const p = pos.get(n.id)!, on = lit.includes(n.id); return <g key={n.id} style={{ transform: `translate(${p.x}px, ${p.y}px)`, transition: 'transform .5s' }}><rect width={p.w} height="30" fill={on ? 'var(--rani)' : n.kids ? 'var(--act)' : 'var(--pool-2)'} />{n.keys.map((q, i) => <text key={i} x={22 + i * 34} y="20.5" textAnchor="middle" fontSize="15" fontWeight="650" fill={on ? 'var(--page)' : n.kids ? 'var(--act-ink)' : '#eafaf6'}>{q}</text>)}</g> })}
      </svg></div>
      <Say>{notes.map((n, i) => <div key={i}>{n}</div>)}<div className="soft small">{depth} level{depth > 1 ? 's' : ''}. With 400 keys per page, three levels would reach 64 million rows.</div></Say>
    </div>
  )
}

function Crash() {
  type P = { name: string; mem: number | null; disk: number }
  const start = { pages: [{ name: 'Asha', mem: null, disk: 100 }, { name: 'Bilal', mem: null, disk: 100 }] as P[], log: [] as { t: number; text: string; page?: number; old?: number; to?: number; commit?: boolean }[], open: 0, n: 1, dead: false, said: 'Move money, commit or not, write a page to disk or not, then pull the plug.' }
  const [s, set] = useState(start)
  const val = (p: P) => p.mem ?? p.disk
  const move = () => { const t = s.open || s.n, pages = s.pages.map((p, i) => ({ ...p, mem: val(p) + (i ? 20 : -20) })); set({ ...s, open: t, n: s.open ? s.n : s.n + 1, pages, log: [...s.log, ...pages.map((p, i) => ({ t, page: i, old: val(s.pages[i]!), to: p.mem!, text: `T${t}: ${p.name} ${val(s.pages[i]!)} to ${p.mem}` }))], said: `T${t} moved 20 in memory, and wrote both changes to the log first. The data pages on disk are now out of date.` }) }
  const commit = () => set({ ...s, open: 0, log: [...s.log, { t: s.open, commit: true, text: `T${s.open}: COMMIT` }], said: `T${s.open} is committed because its log record is on disk. The pages themselves can wait.` })
  const flush = (i: number) => set({ ...s, pages: s.pages.map((p, j) => (j === i ? { ...p, disk: val(p) } : p)), said: `${s.pages[i]!.name}'s page went to disk. ${s.open ? `T${s.open} has not committed, so the disk now holds a change that might have to be undone.` : ''}` })
  const crash = () => set({ ...s, open: 0, dead: true, pages: s.pages.map((p) => ({ ...p, mem: null })), said: 'Power cut. Memory is empty. Only the disk pages and the log survive.' })
  const recover = () => {
    const won = new Set(s.log.filter((l) => l.commit).map((l) => l.t)), disk = s.pages.map((p) => p.disk), undone = new Set<number>()
    for (const l of s.log) if (l.page !== undefined) disk[l.page] = l.to!
    for (const l of [...s.log].reverse()) if (l.page !== undefined && !won.has(l.t)) { disk[l.page] = l.old!; undone.add(l.t) }
    set({ ...s, dead: false, log: [], pages: s.pages.map((p, i) => ({ ...p, disk: disk[i]!, mem: null })), said: `Redo: repeat everything in the log. Undo: take back ${undone.size ? [...undone].map((t) => 'T' + t).join(', ') : 'nothing'}, which never committed. ${won.size ? `${[...won].map((t) => 'T' + t).join(', ')} survived.` : ''} The total is ${disk[0]! + disk[1]!} again.` })
  }
  const box = (title: string, v: (p: P) => ReactNode) => <div><h2 className="h3">{title}</h2>{s.pages.map((p, i) => <div key={i} style={{ background: title === 'Memory' ? 'var(--slab-2)' : 'var(--pool-2)', color: title === 'Memory' ? 'inherit' : '#eafaf6', padding: '9px 12px', marginBottom: 4, display: 'flex', justifyContent: 'space-between' }}><span>{p.name}</span><b className="num">{v(p)}</b></div>)}</div>
  return <div className="slab"><div className="row"><button className="btn sm" disabled={s.dead} onClick={move}>Move 20</button><button className="btn sm wet" disabled={!s.open || s.dead} onClick={commit}>Commit</button><button className="btn sm quiet" disabled={s.dead || s.pages[0]!.mem === null} onClick={() => flush(0)}>Write Asha’s page</button><button className="btn sm quiet" disabled={s.dead || s.pages[1]!.mem === null} onClick={() => flush(1)}>Write Bilal’s page</button>{s.dead ? <button className="btn sm" onClick={recover}>Restart and recover</button> : <button className="btn sm quiet" onClick={crash}>Pull the plug</button>}</div>
    <div className="grid2" style={{ marginTop: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>{box('Memory', (p) => (s.dead ? '?' : p.mem ?? 'not loaded'))}{box('Data pages on disk', (p) => p.disk)}<div><h2 className="h3">Log on disk</h2><div className="codeblock" style={{ margin: 0, minHeight: 84, padding: '9px 12px' }}>{s.log.map((l, i) => <div key={i} className={l.commit ? 't-s' : ''}>{l.text}</div>)}{!s.log.length && <span className="t-c">empty</span>}</div></div></div><Say>{s.said}</Say></div>
}

function Buffer() {
  const [cap, setCap] = useState(4), [list, setList] = useState<number[]>([]), [st, setSt] = useState({ hit: 0, miss: 0 }), [said, say] = useState('Ask for a page. If it is in memory that is a hit; if not, it is read from disk and the page unused for longest makes room.')
  const ask = (ps: number[], text?: string) => { let l = [...list], h = 0, m = 0, out: number | undefined; for (const p of ps) { if (l.includes(p)) { h++; l = [p, ...l.filter((x) => x !== p)] } else { m++; l = [p, ...l]; if (l.length > cap) out = l.pop() } } setList(l); setSt({ hit: st.hit + h, miss: st.miss + m }); say(text ?? (h ? `Page ${ps[0]} was in memory. No disk read.` : `Page ${ps[0]} came from disk${out !== undefined ? `, and page ${out} had to leave` : ''}.`)) }
  const all = st.hit + st.miss
  return <div className="slab"><div className="row">{Array.from({ length: 10 }, (_, i) => i + 1).map((p) => <button key={p} className={`btn sm ${list.includes(p) ? 'wet' : 'quiet'}`} style={{ minWidth: 44, padding: 6, clipPath: 'none' }} onClick={() => ask([p])} aria-label={`Ask for page ${p}`}>{p}</button>)}</div>
    <div className="row" style={{ marginTop: 12 }}><button className="btn sm" onClick={() => ask([1, 2, 1, 3, 1, 2, 1, 2], 'A few popular pages, over and over: almost everything is a hit once they are in.')}>Popular pages</button><button className="btn sm quiet" onClick={() => ask([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 'A full table scan touched ten pages once each and pushed the popular ones out. InnoDB guards against this by letting new pages in at the middle of the list, not the front.')}>Full scan</button><label className="small">Room for <select style={{ ...input, minHeight: 36, padding: '4px 6px' }} value={cap} onChange={(e) => { setCap(+e.target.value); setList(list.slice(0, +e.target.value)) }}>{[2, 3, 4, 6, 8].map((c) => <option key={c}>{c}</option>)}</select> pages</label><button className="link" onClick={() => { setList([]); setSt({ hit: 0, miss: 0 }) }}>Reset</button></div>
    <div style={{ display: 'flex', gap: 4, marginTop: 16 }}>{Array.from({ length: cap }, (_, i) => <div key={i} style={{ flex: 1, background: list[i] ? 'var(--pool-2)' : 'var(--slab-2)', color: list[i] ? '#eafaf6' : 'var(--soft)', padding: '14px 4px', textAlign: 'center', marginTop: i * 5, fontWeight: 700 }}>{list[i] ?? 'free'}</div>)}</div><div className="row between small soft"><span>used just now</span><span>next to leave</span></div>
    <Say>{said} {all ? <b className="num">Hit rate {Math.round((st.hit / all) * 100)}% ({st.miss} disk reads in {all}).</b> : null}</Say></div>
}

function Normal({ opt }: { opt: Record<string, string> }) {
  const EX: Record<string, [string, string]> = { 'College marks': ['roll, name, course, title, teacher, room, marks', 'roll -> name\ncourse -> title, teacher\nteacher -> room\nroll, course -> marks'], 'Classic R(A,B,C,D,E)': ['A, B, C, D, E', 'A -> B, C\nC, D -> E\nB -> D\nE -> A'], 'Student and tutor': ['student, subject, tutor', 'student, subject -> tutor\ntutor -> subject'], Orders: ['order, customer, city, product, price, qty', 'order -> customer\ncustomer -> city\nproduct -> price\norder, product -> qty'] }
  const first = opt.example && EX[opt.example.replace(/_/g, ' ')] ? EX[opt.example.replace(/_/g, ' ')]! : EX['College marks']!
  const [a, setA] = useState(first[0]), [f, setF] = useState(first[1]), [x, setX] = useState('')
  const attrs = names(a), fds = parseFds(f), bad = [...new Set(fds.flatMap((q) => [...q.l, ...q.r]))].filter((q) => !attrs.includes(q))
  const r = useMemo(() => (attrs.length && attrs.length <= 12 && !bad.length ? analyseFds(attrs, fds) : null), [a, f]) // eslint-disable-line
  const pick = names(x).filter((q) => attrs.includes(q)), cl = pick.length ? closure(pick, fds) : null
  const set = (s: string[]) => s.join(', ')
  return <div className="slab stack"><div className="row">{Object.entries(EX).map(([k, v]) => <button key={k} className="link" onClick={() => { setA(v[0]); setF(v[1]); setX('') }}>{k}</button>)}</div>
    <div className="grid2" style={{ marginTop: 6 }}><label><b>Attributes</b><input style={{ ...input, width: '100%' }} value={a} onChange={(e) => setA(e.target.value)} /></label><label><b>Dependencies, one per line</b><textarea style={{ ...input, width: '100%', minHeight: 118, resize: 'vertical' }} value={f} onChange={(e) => setF(e.target.value)} spellCheck={false} /></label></div>
    {bad.length ? <Say>These are not in the attribute list: {set(bad)}.</Say> : attrs.length > 12 ? <Say>Use up to 12 attributes, so the search for keys stays quick.</Say> : r && <><div className="grid2"><div><h2 className="h3">Candidate keys</h2><ul style={{ margin: 0, paddingLeft: 18 }}>{r.keys.map((k) => <li key={set(k)}>{set(k)}</li>)}</ul></div><div><h2 className="h3">Highest normal form: {r.form}</h2><p>{r.why}</p></div></div>
      <div className="grid2"><div><h2 className="h3">Split into 3NF</h2>{r.three.map((q) => <div key={set(q)} className="codeblock" style={{ padding: '8px 12px', margin: '0 0 4px' }}>({set(q)})</div>)}</div><div><h2 className="h3">Split into BCNF</h2>{r.bcnf.map((q) => <div key={set(q)} className="codeblock" style={{ padding: '8px 12px', margin: '0 0 4px' }}>({set(q)})</div>)}{r.lost.length > 0 && <p className="small">This split can no longer check {r.lost.map((l) => `${set(l.l)} → ${set(l.r)}`).join('; ')} inside one table. That is the price of BCNF here.</p>}</div></div></>}
    <div><label><b>Closure of</b> <input style={{ ...input, width: 220 }} value={x} placeholder="roll, course" onChange={(e) => setX(e.target.value)} /></label>{cl && <Say><b>{`{${set(pick)}}⁺ = {${set(cl.set)}}`}</b>{cl.steps.map((s, i) => <div key={i} className="small">{set(s.fd.l)} → {set(s.fd.r)} adds {set(s.added)}</div>)}</Say>}</div></div>
}

function Schedule({ opt }: { opt: Record<string, string> }) {
  const [s, set] = useState((opt.s ?? 'r1(x)_r2(x)_w1(x)_w2(x)').replace(/_/g, ' '))
  const ops = parseSchedule(s), r = analyseSchedule(ops), R = 74
  const at = (t: number) => { const i = r.trx.indexOf(t), a = (i / Math.max(1, r.trx.length)) * Math.PI * 2 - Math.PI / 2; return { x: 130 + Math.cos(a) * R, y: 104 + Math.sin(a) * R } }
  const cyc = new Set(r.cycle?.slice(0, -1).map((t, i) => `${t}-${r.cycle![i + 1]}`))
  return <div className="slab"><div className="row">{['r1(x) r2(x) w1(x) w2(x)', 'r1(x) w1(x) r2(x) w2(x)', 'r1(a) w2(a) r2(b) w3(b) r3(c) w1(c)', 'r1(x) r2(y) w2(x) w1(y)'].map((e) => <button key={e} className="link mono" style={{ fontSize: '.86rem' }} onClick={() => set(e)}>{e}</button>)}</div>
    <label style={{ display: 'block', margin: '8px 0' }}><b>Schedule</b><input className="mono" style={{ ...input, width: '100%' }} value={s} onChange={(e) => set(e.target.value)} spellCheck={false} /></label>
    <div className="grid2"><div className="scroll-x"><table className="grid"><thead><tr>{r.trx.map((t) => <th key={t}>T{t}</th>)}</tr></thead><tbody>{ops.map((o, i) => <tr key={i}>{r.trx.map((t) => <td key={t}>{o.t === t ? `${{ r: 'read', w: 'write', c: 'commit', a: 'abort' }[o.a]} ${o.x}` : ''}</td>)}</tr>)}</tbody></table></div>
      <svg viewBox="0 0 260 208" style={{ maxWidth: 340, width: '100%' }} role="img" aria-label={`Precedence graph with ${r.edges.length} arrows`}><defs>{['line', 'rani'].map((c) => <marker key={c} id={`m-${c}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10z" fill={c === 'rani' ? 'var(--rani)' : 'var(--soft)'} /></marker>)}</defs>
        {r.edges.map((e) => { const a = at(e.from), b = at(e.to), d = Math.hypot(b.x - a.x, b.y - a.y) || 1, ux = (b.x - a.x) / d, uy = (b.y - a.y) / d, on = cyc.has(`${e.from}-${e.to}`), o = 7; return <path key={`${e.from}-${e.to}`} d={`M${a.x + ux * 20 - uy * o} ${a.y + uy * 20 + ux * o}L${b.x - ux * 24 - uy * o} ${b.y - uy * 24 + ux * o}`} stroke={on ? 'var(--rani)' : 'var(--soft)'} strokeWidth={on ? 4 : 2.5} markerEnd={`url(#m-${on ? 'rani' : 'line'})`} /> })}
        {r.trx.map((t) => { const p = at(t); return <g key={t}><rect x={p.x - 19} y={p.y - 19} width="38" height="38" fill="var(--act)" /><text x={p.x} y={p.y + 6} textAnchor="middle" fontWeight="700" fontSize="16" fill="var(--act-ink)">T{t}</text></g> })}</svg></div>
    <Say>{!ops.length ? 'Write steps such as r1(x) for “transaction 1 reads x” and w2(x) for “transaction 2 writes x”.' : r.cycle ? <><b>Not conflict serialisable.</b> {r.cycle.map((t) => 'T' + t).join(' → ')} goes round in a circle, so no one-by-one order gives the same result.</> : <><b>Conflict serialisable.</b> It is the same as running {r.order!.map((t) => 'T' + t).join(', then ')}.</>}{r.edges.map((e) => <div key={e.why} className="small">T{e.from} before T{e.to}: {e.why}</div>)}</Say></div>
}

function Shard() {
  const KEYS = { city: { t: 'city (ranges)', note: 'Few different values. All of Bengaluru lands in one place and can never be split further.' }, time: { t: 'created time (ranges)', note: 'Always growing, so every new document goes to the last shard. That shard is hot and the others rest.' }, hash: { t: 'hashed user id', note: 'Spread evenly. Finding one user is quick, but a range of users has to ask every shard.' }, both: { t: 'city, then user id', note: 'City alone would clump, but adding the user id lets a busy city be split. Queries by city still go to few shards.' } }
  type K = keyof typeof KEYS
  const [k, setK] = useState<K>('time'), [docs, setDocs] = useState<{ city: number; user: number; t: number }[]>([])
  const pour = () => setDocs((d) => [...d, ...Array.from({ length: 60 }, (_, i) => ({ city: Math.random() < 0.55 ? 0 : 1 + Math.floor(Math.random() * 7), user: Math.floor(Math.random() * 1000), t: d.length + i }))])
  const hash = (n: number) => ((n * 2654435761) >>> 0) % 4
  // Ranges were cut when the first documents arrived, as they would be on a real cluster.
  const where = (d: (typeof docs)[number]) => (k === 'hash' ? hash(d.user) : k === 'time' ? Math.min(3, Math.floor(d.t / 20)) : k === 'city' ? (d.city === 0 ? 0 : 1 + (d.city % 3)) : d.city === 0 ? (d.user < 500 ? 0 : 1) : d.city < 5 ? 2 : 3)
  const load = [0, 0, 0, 0]; for (const d of docs) load[where(d)]!++
  const last = [0, 0, 0, 0]; for (const d of docs.slice(-60)) last[where(d)]!++
  const top = Math.max(1, ...load)
  const ask: Record<K, [string, string]> = { city: ['one shard', 'every shard'], time: ['every shard', 'every shard'], hash: ['every shard', 'one shard'], both: ['one or two shards', 'every shard'] }
  return <div className="slab"><div className="row">{(Object.keys(KEYS) as K[]).map((x) => <button key={x} className={`btn sm ${x === k ? '' : 'quiet'}`} aria-pressed={x === k} onClick={() => setK(x)}>{KEYS[x].t}</button>)}</div>
    <div className="row" style={{ marginTop: 10 }}><button className="btn sm wet" onClick={pour}>Pour in 60 documents</button><button className="link" onClick={() => setDocs([])}>Empty</button><span className="soft num">{docs.length} documents</span></div>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, marginTop: 16, height: 180, alignItems: 'end' }}>{load.map((n, i) => <div key={i} style={{ background: 'var(--slab-2)', height: '100%', position: 'relative' }}><div style={{ position: 'absolute', inset: 'auto 0 0 0', height: `${(n / top) * 88}%`, background: 'var(--pool)', transition: 'height .5s' }} /><div style={{ position: 'relative', padding: 8 }}><b>Shard {i + 1}</b><div className="num small">{n} docs{docs.length ? `, ${Math.round((last[i]! / 60) * 100)}% of new writes` : ''}</div></div></div>)}</div>
    <Say>{KEYS[k].note}<div className="small">“Orders in Bengaluru” asks {ask[k][0]}. “Orders of user 42” asks {ask[k][1]}.</div></Say></div>
}

function Election() {
  const start = { up: [true, true, true], pri: 0, term: 1, logs: [[1, 2], [1, 2], [1, 2]] as number[][], next: 3, said: 'Node 1 is the primary: every write goes to it, and the others copy its log.', acked: [] as { n: number; w: string }[] }
  const [s, set] = useState(start)
  const alive = s.up.filter(Boolean).length
  const write = (w: '1' | 'majority') => {
    if (s.pri < 0) return set({ ...s, said: 'There is no primary, so nobody can accept a write.' })
    const logs = s.logs.map((l) => [...l]); logs[s.pri]!.push(s.next)
    if (w === 'majority') { const other = s.up.findIndex((u, i) => u && i !== s.pri); if (other < 0) return set({ ...s, logs, next: s.next + 1, said: `Write ${s.next} is on the primary only. With w: "majority" the client keeps waiting, because no second node can confirm it.` }); logs[other]!.push(...logs[s.pri]!.filter((x) => !logs[other]!.includes(x))) }
    set({ ...s, logs, next: s.next + 1, acked: [...s.acked, { n: s.next, w }], said: w === '1' ? `Write ${s.next} was confirmed as soon as the primary had it. The others have not copied it yet.` : `Write ${s.next} was confirmed only after two of three nodes had it.` })
  }
  const sync = () => { if (s.pri < 0) return; const p = s.logs[s.pri]!; set({ ...s, logs: s.logs.map((l, i) => (s.up[i] ? [...p] : l)), said: 'The secondaries caught up with the primary.' }) }
  const kill = (i: number) => {
    const up = s.up.map((u, j) => (j === i ? !u : u)), live = up.map((u, j) => (u ? j : -1)).filter((j) => j >= 0)
    if (!s.up[i]) { let logs = s.logs, said = `Node ${i + 1} is back.`; let pri = s.pri, term = s.term; if (pri < 0 && live.length >= 2) { pri = live.reduce((a, b) => (s.logs[b]!.length > s.logs[a]!.length ? b : a)); term++; said += ` With two of three nodes, node ${pri + 1} wins an election.` } if (pri >= 0 && pri !== i) { const gone = s.logs[i]!.filter((x) => !s.logs[pri]!.includes(x)); logs = s.logs.map((l, j) => (j === i ? [...s.logs[pri]!] : l)); said += gone.length ? ` It had write ${gone.join(', ')}, which the new primary never saw. That write is rolled back: ${s.acked.some((a) => gone.includes(a.n) && a.w === '1') ? 'the client was told it was saved, and it is gone.' : 'nobody was told it was saved.'}` : ' It copies whatever it missed.' } return set({ ...s, up, logs, pri, term, said }) }
    if (i !== s.pri) return set({ ...s, up, pri: live.length < 2 ? -1 : s.pri, said: live.length < 2 ? 'Only one node is left. It cannot see a majority, so it steps down and refuses writes. That stops two halves from both taking writes.' : `Node ${i + 1} is down. The primary still sees a majority and carries on.` })
    if (live.length < 2) return set({ ...s, up, pri: -1, said: 'The primary is gone and one node cannot be a majority of three, so there is no election.' })
    const win = live.reduce((a, b) => (s.logs[b]!.length > s.logs[a]!.length ? b : a))
    set({ ...s, up, pri: win, term: s.term + 1, said: `The primary went silent. After about ten seconds the others vote, and node ${win + 1} wins because its log is at least as new. This is term ${s.term + 1}.` })
  }
  return <div className="slab"><div className="row"><button className="btn sm" onClick={() => write('1')}>Write with w: 1</button><button className="btn sm wet" onClick={() => write('majority')}>Write with w: "majority"</button><button className="btn sm quiet" onClick={sync}>Let the others catch up</button><button className="link" onClick={() => set(start)}>Reset</button></div>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginTop: 16 }}>{s.up.map((u, i) => <div key={i} style={{ background: !u ? 'var(--slab-2)' : i === s.pri ? 'var(--act)' : 'var(--pool-2)', color: !u ? 'var(--soft)' : i === s.pri ? 'var(--act-ink)' : '#eafaf6', padding: 12, marginTop: i === s.pri ? 0 : 16 }}><b>Node {i + 1}</b><div className="small">{!u ? 'down' : i === s.pri ? 'primary' : 'secondary'}</div><div className="num" style={{ margin: '8px 0', minHeight: '1.6em' }}>log: {s.logs[i]!.slice(-6).join(' ')}</div><button className="link" style={{ color: 'inherit' }} onClick={() => kill(i)}>{u ? 'Kill' : 'Bring back'}</button></div>)}</div>
    <Say>{s.said}<div className="small soft">{alive} of 3 nodes are up. Term {s.term}.</div></Say></div>
}

export default function Sim({ name, opt }: { name: string; opt: Record<string, string> }) {
  switch (name) {
    case 'btree': return <BTree opt={opt} />
    case 'crash': return <Crash />
    case 'buffer': return <Buffer />
    case 'normal': return <Normal opt={opt} />
    case 'schedule': return <Schedule opt={opt} />
    case 'shard': return <Shard />
    case 'election': return <Election />
    case 'sessions': return <Sessions steps={[]} free />
  }
  return null
}
