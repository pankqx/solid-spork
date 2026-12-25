import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import problems from 'virtual:problems'
import cards from 'virtual:cards'
import { set, useProgress } from '@/store/progress'
import { fresh } from '@/store/memory'
import { WORLDS } from '@/content/worlds'
import { MONGO_WORLDS } from '@/content/mongo-worlds'
import { Active, Html, TaskBox } from '@/ui/blocks'
import { type Lab, Live, useLab } from '@/ui/lab'
import { useTitle } from '@/ui/frame'
import NotFound from './NotFound'

const deck = Object.entries(cards).filter(([, c]) => c.topic)
export default function Practice() {
  useTitle('Practice')
  const p = useProgress(), [db, setDb] = useState<'all' | 'mysql' | 'mongo'>('all'), [lv, setLv] = useState('all'), [open, setOpen] = useState(false)
  const list = problems.filter((x) => (db === 'all' || x.db === db) && (lv === 'all' || x.level === lv) && (!open || !p.problems[x.id]))
  const topics = [...new Set(list.map((x) => x.topic))], iv = [...new Set(deck.map(([, c]) => c.topic!))], inDip = deck.filter(([id]) => p.cards[id]).length
  const B = ({ on, go, children }: { on: boolean; go: () => void; children: string }) => <button className={`btn sm ${on ? '' : 'quiet'}`} aria-pressed={on} onClick={go}>{children}</button>
  return (
    <div className="wide">
      <h1>Practice</h1><p className="lede">{problems.length} problems, each checked by running your answer, and then again on data you have not seen. {Object.keys(p.problems).length ? `You have solved ${problems.filter((x) => p.problems[x.id]).length}.` : ''}</p>
      <div className="row" style={{ margin: '16px 0 26px' }}><B on={db === 'all'} go={() => setDb('all')}>Both</B><B on={db === 'mysql'} go={() => setDb('mysql')}>MySQL</B><B on={db === 'mongo'} go={() => setDb('mongo')}>MongoDB</B><span style={{ width: 12 }} />{['all', 'easy', 'medium', 'hard'].map((x) => <B key={x} on={lv === x} go={() => setLv(x)}>{x === 'all' ? 'Any level' : x[0]!.toUpperCase() + x.slice(1)}</B>)}<label className="row" style={{ gap: 6 }}><input type="checkbox" checked={open} onChange={(e) => setOpen(e.target.checked)} style={{ width: 20, height: 20 }} />Only unsolved</label></div>
      {topics.map((t) => <section key={t} style={{ marginBottom: 30 }}><h2>{t}</h2><table className="plain"><thead><tr><th scope="col" style={{ width: '58%' }}>Problem</th><th scope="col" style={{ width: '21%' }}>Level</th><th scope="col">Data</th></tr></thead><tbody>{list.filter((x) => x.topic === t).map((x) => <tr key={x.id}><td><Link to={`/practice/${x.id}`}>{x.title}</Link>{p.problems[x.id] ? <span style={{ color: 'var(--water)', fontWeight: 700 }}> Solved</span> : null}</td><td>{x.level}</td><td className="soft">{x.world}</td></tr>)}</tbody></table></section>)}
      {!list.length && <p>Nothing left with these filters. Try another level.</p>}
      <section id="interview" style={{ marginTop: 50 }}><h2>Interview questions</h2><p className="soft" style={{ maxWidth: '62ch' }}>Say your answer out loud before you open one. {inDip < deck.length ? <button className="link" style={{ padding: 0, minHeight: 0 }} onClick={() => set((s) => ({ cards: { ...Object.fromEntries(deck.map(([id]) => [id, { ...fresh(Date.now()), due: Date.now() }])), ...s.cards } }))}>Add all {deck.length} to my daily dip</button> : 'They are all in your daily dip.'}</p>
        {iv.map((t) => <div key={t} style={{ marginTop: 20 }}><h3>{t}</h3>{deck.filter(([, c]) => c.topic === t).map(([id, c]) => <details key={id} className="card"><summary dangerouslySetInnerHTML={{ __html: c.q }} /><Html h={c.a} /></details>)}</div>)}</section>
    </div>
  )
}
export function ProblemPage() {
  const { id } = useParams(), i = problems.findIndex((x) => x.id === id), x = problems[i]
  useTitle(x?.title ?? 'Not found')
  return x ? <One key={x.id} i={i} /> : <NotFound />
}
function One({ i }: { i: number }) {
  const x = problems[i]!, next = problems[i + 1], base = useLab(x.db === 'mongo' ? 'js' : 'sql', x.world), [act, setAct] = useState<Lab | null>(null), done = useProgress().problems[x.id]
  const about = (x.db === 'mongo' ? MONGO_WORLDS : WORLDS)[x.world as never] as { title: string; about: string }
  return (
    <div className="lesson"><article><div className="crumb"><Link to="/practice">Practice</Link><span className="soft">{x.topic}, {x.level}</span></div><h1>{x.title}</h1><p className="soft">{about.title}: {about.about.toLowerCase()}.</p>
      <Active.Provider value={setAct}><TaskBox t={x} id={x.id} world={x.world} db={x.db === 'mongo' ? 'mongo' : 'mysql'} title="Problem" store="problems" /></Active.Provider>
      <div className="row" style={{ marginTop: 24 }}>{next && <Link className={`btn ${done ? '' : 'quiet'}`} to={`/practice/${next.id}`}>Next: {next.title}</Link>}<Link className="link" to="/practice">All problems</Link></div></article>
      {x.world !== 'rides' && x.world !== 'trips' && <aside className="side" aria-label="Live data"><h2 style={{ fontSize: '1.15rem' }}>{x.db === 'mongo' ? 'Collections' : 'Tables'}</h2><Live lab={act ?? base} focus={x.answer} /></aside>}</div>
  )
}
