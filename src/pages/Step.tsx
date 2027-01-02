import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import type { Lesson } from '@/content/types'
import { load } from '@/content/load'
import { set, touchDay, useProgress } from '@/store/progress'
import { fresh } from '@/store/memory'
import { Active, Blocks } from '@/ui/blocks'
import { type Lab, Live, useLab } from '@/ui/lab'
import { flat, key, useTitle } from '@/ui/frame'
import NotFound from './NotFound'
import { videoFor } from '@/content/videos'

export default function Step() {
  const { level, step } = useParams(), k = `${level}/${step}`, i = flat.findIndex((x) => x.k === k), here = flat[i]
  const [lesson, setLesson] = useState<{ k: string; l: Lesson } | null>(null)
  useTitle(here?.s.title ?? 'Not found')
  useEffect(() => { let on = true; if (here) load(here.s.path).then((l) => { if (on) setLesson({ k, l }) }); return () => { on = false } }, [k, here])
  if (!here) return <NotFound />
  if (!lesson || lesson.k !== k) return <p className="soft" role="status">Opening the step…</p>
  return <Open key={k} k={k} i={i} l={lesson.l} />
}
function Open({ k, i, l }: { k: string; i: number; l: Lesson }) {
  const { l: level, s } = flat[i]!, next = flat[i + 1], p = useProgress(), nav = useNavigate()
  const live = l.db !== 'none', lab = useLab(l.db === 'mongo' ? 'js' : 'sql', live ? l.world : 'empty', live ? l.setup : '')
  const [active, setActive] = useState<Lab | null>(null), shown = active ?? lab
  const mark = useCallback((x: Lab) => setActive(x), [])
  useEffect(() => { set(() => ({ last: k })) }, [k])
  const tasks = l.blocks.filter((b) => b.k === 'task'), left = tasks.filter((t) => !p.tasks[`${k}#${t.id}`]).length
  const finish = () => {
    const now = Date.now()
    set((q) => ({ steps: { ...q.steps, [k]: q.steps[k] ?? now }, cards: { ...Object.fromEntries(s.cards.map((c) => [c, fresh(now)])), ...q.cards } }))
    touchDay()
    nav(next ? `/step/${next.k}` : '/map')
  }
  const panel = live && l.world !== 'rides' && l.world !== 'trips' && l.blocks.some((b) => ['run', 'task', 'predict'].includes(b.k))
  const focus = l.blocks.map((b) => (b.k === 'run' || b.k === 'predict' ? b.code : b.k === 'task' ? b.answer : '')).join(' ')
  return (
    <div className={`lesson${panel ? '' : ' solo'}`}>
      <article>
        <div className="crumb"><Link to={`/map#${level.slug}`}>Level {level.n}: {level.title}</Link><nav className="treads" aria-label="Steps in this level">{level.steps.map((x) => { const kk = key(level, x); return <Link key={kk} to={`/step/${kk}`} title={x.title} aria-label={x.title} aria-current={kk === k ? 'step' : undefined} className={kk === k ? 'now' : p.steps[kk] ? 'done' : ''} style={{ '--h': `${8 + level.steps.indexOf(x) * 1.6}px` } as never} /> })}</nav></div>
        <h1>{l.title}</h1>
        {l.blurb && <p className="lede">{l.blurb}</p>}
        <Watch k={k} />
        <Active.Provider value={mark}><Blocks blocks={l.blocks} lab={live ? lab : null} world={l.world} setup={l.setup} db={l.db} lesson={k} /></Active.Provider>
        <div className="slab" style={{ marginTop: 40, maxWidth: 860 }}>
          <h2>{p.steps[k] ? 'You have been here' : 'End of this step'}</h2>
          <p>{left ? `${left} task${left > 1 ? 's are' : ' is'} still open. You can go on and come back.` : tasks.length ? 'Every task is done.' : ''} {s.cards.length ? `${s.cards.length} question${s.cards.length > 1 ? 's' : ''} from this step will come back in your daily dip.` : ''}</p>
          <div className="row"><button className="btn" onClick={finish}>{next ? `${p.steps[k] ? 'Next' : 'Done. Next'}: ${next.s.title}` : 'Done. Back to the well'}</button>{i > 0 && <Link className="link" to={`/step/${flat[i - 1]!.k}`}>Back: {flat[i - 1]!.s.title}</Link>}</div>
        </div>
      </article>
      {panel && <aside className="side" aria-label="Live data"><div className="row between" style={{ marginBottom: 8 }}><h2 style={{ fontSize: '1.15rem', margin: 0 }}>{l.db === 'mongo' ? 'Collections right now' : 'Tables right now'}</h2><button className="link" onClick={() => { shown.reset() }}>Reset</button></div><Live lab={shown} focus={focus} /></aside>}
    </div>
  )
}
// The step's video lesson, when its YouTube link is set in video-lectures/youtube-links.json.
function Watch({ k }: { k: string }) {
  const v = videoFor(k)
  if (!v) return null
  return (
    <aside className="watch" aria-label="Video lesson">
      <div><h2>Watch it first</h2><p>The idea drawn simply, the query run for real, then interview questions. It opens on YouTube.</p></div>
      <div className="row">
        {v.long && <a className="btn" href={`https://www.youtube.com/watch?v=${v.long}`} target="_blank" rel="noreferrer">Watch the video lesson</a>}
        {v.short && <a className={v.long ? 'link' : 'btn'} href={`https://www.youtube.com/shorts/${v.short}`} target="_blank" rel="noreferrer">Watch the 60-second Short</a>}
      </div>
    </aside>
  )
}
