import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { WORLDS } from '@/content/worlds'
import { MONGO_WORLDS } from '@/content/mongo-worlds'
import { Editor } from '@/ui/code'
import { Live, Results, useLab } from '@/ui/lab'
import { useTitle } from '@/ui/frame'
import { Diagram } from '@/ui/diagram'

const START = { college: 'SELECT s.name, c.title, e.marks\nFROM students s\nJOIN enrollments e ON e.student_id = s.id\nJOIN courses c ON c.id = e.course_id\nWHERE e.marks > 80\nORDER BY e.marks DESC;', shop: 'SELECT category, COUNT(*) AS items, AVG(price) AS average\nFROM products\nGROUP BY category;', league: 'SELECT p.name, SUM(i.runs) AS runs\nFROM innings i\nJOIN players p ON p.id = i.player_id\nGROUP BY p.id\nORDER BY runs DESC;', bank: 'SELECT * FROM accounts;', rides: "EXPLAIN SELECT * FROM rides WHERE city = 'Kochi';", empty: 'CREATE TABLE plants (\n  id INT PRIMARY KEY AUTO_INCREMENT,\n  name VARCHAR(40) NOT NULL\n);\nINSERT INTO plants (name) VALUES (\'Tulsi\'), (\'Curry leaf\');\nSELECT * FROM plants;', films: "db.films.find({ genres: 'drama' }, { title: 1, rating: 1 }).sort({ rating: -1 })", bazaar: "db.orders.aggregate([\n  { $unwind: '$items' },\n  { $group: { _id: '$items.product', sold: { $sum: '$items.qty' } } },\n  { $sort: { sold: -1 } }\n])", trips: "db.trips.find({ city: 'Kochi' }).explain('executionStats')", blank: "db.plants.insertOne({ name: 'Tulsi', uses: ['tea', 'cough'] })\ndb.plants.find()" } as Record<string, string>
export default function LabPage() {
  useTitle('Lab')
  const [q, setQ] = useSearchParams(), mongo = q.get('db') === 'mongo', list = mongo ? MONGO_WORLDS : WORLDS
  const w = q.get('world') ?? '', world = w in list ? w : mongo ? 'films' : 'college'
  return (
    <div className="wide">
      <h1>Lab</h1><p className="lede">An open bench. Pick a database, write anything, and reset it when it is a mess.</p>
      <div className="row" style={{ margin: '18px 0' }}><div className="row" role="group" aria-label="Database"><button className={`btn sm ${mongo ? 'quiet' : ''}`} aria-pressed={!mongo} onClick={() => setQ({ db: 'mysql' })}>MySQL</button><button className={`btn sm ${mongo ? '' : 'quiet'}`} aria-pressed={mongo} onClick={() => setQ({ db: 'mongo' })}>MongoDB</button></div>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center', minWidth: 0, maxWidth: '100%' }}>Data <select value={world} onChange={(e) => setQ({ db: mongo ? 'mongo' : 'mysql', world: e.target.value })} style={{ background: 'var(--slab)', border: '2px solid var(--line)', padding: '6px 8px', minHeight: 40, minWidth: 0, flex: '0 1 auto' }}>{Object.entries(list).map(([k, v]) => <option key={k} value={k}>{v.title}: {v.about}</option>)}</select></label></div>
      <Bench key={world} mongo={mongo} world={world} first={q.get('q') ?? START[world]!} />
    </div>
  )
}
function Bench({ mongo, world, first }: { mongo: boolean; world: string; first: string }) {
  const lab = useLab(mongo ? 'js' : 'sql', world), [src, set] = useState(first), [past, setPast] = useState<string[]>([])
  const run = () => { lab.run(src); if (src.trim()) setPast((h) => [src, ...h.filter((x) => x !== src)].slice(0, 12)) }
  return (
    <div className="lesson">
      <div style={{ minWidth: 0 }}><div className="lab-block" style={{ marginTop: 0 }}><Editor value={src} onChange={set} onRun={run} lang={lab.kind} label={mongo ? 'MongoDB shell' : 'SQL'} min={8} /><div className="bar"><button className="btn sm" onClick={run}>Run</button><button className="link" onClick={lab.reset}>Reset the data</button>{past.length > 1 && <label className="small" style={{ color: '#f3c9cf' }}>Earlier <select value="" onChange={(e) => set(past[+e.target.value]!)} style={{ background: 'var(--code)', border: '1px solid var(--code-line)', maxWidth: 200, minHeight: 34 }}><option value="">pick one</option>{past.map((h, i) => <option key={i} value={i}>{h.replace(/\s+/g, ' ').slice(0, 60)}</option>)}</select></label>}<span className="hint">Ctrl + Enter</span></div>{lab.out.length > 0 && <Results lab={lab} />}</div>
        {lab.db && <Diagram db={lab.db} version={lab.version} />}</div>
      <aside className="side" aria-label="Live data"><h2 style={{ fontSize: '1.15rem' }}>{mongo ? 'Collections right now' : 'Tables right now'}</h2><Live lab={lab} /></aside>
    </div>
  )
}
