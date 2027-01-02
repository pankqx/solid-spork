import { Link } from 'react-router-dom'
import { videoFor } from '@/content/videos'
import course from 'virtual:course'
import { useProgress } from '@/store/progress'
import { levelStyle } from '@/ui/art'
import { flat, key, nextStep, total, useTitle } from '@/ui/frame'

export default function CourseMap() {
  useTitle('The well')
  const p = useProgress(), next = nextStep(p.steps, p.last), done = flat.filter((x) => p.steps[x.k]).length
  return (
    <>
      <div className="wide"><h1>The well</h1><p className="lede">Thirteen levels, {total} steps. Start at the top, or go straight to what you need.</p>{next && <div className="row"><Link className="btn" to={`/step/${next.k}`}>{done ? 'Carry on: ' : 'Begin: '}{next.s.title}</Link></div>}</div>
      <div className="map">
        {course.map((l) => {
          const n = l.steps.filter((s) => p.steps[key(l, s)]).length, up = l.n % 2 === 0, k = l.steps.length, row = k > 10 ? 4 : k > 5 ? Math.ceil(k / 2) : k
          return (
            <section key={l.slug} id={l.slug} className="level" style={levelStyle(l.n)} aria-labelledby={`h-${l.slug}`}>
              <div className="inner">
                <div className="what"><div className="no num">Level {l.n}{n ? `, ${n} of ${l.steps.length} done` : ''}</div><h2 id={`h-${l.slug}`}>{l.title}</h2><p>{l.about}</p></div>
                <ol className={`flight${up ? ' up' : ''}`} style={{ '--r': row } as never}>{l.steps.map((s, i) => { const at = key(l, s), d = !!p.steps[at]; return <li key={at}><Link to={`/step/${at}`} className={d ? 'done' : next?.k === at ? 'next' : ''} style={{ '--i': i, '--j': i % row } as never} lang="en">{s.title}<small>{d ? 'Done' : next?.k === at ? 'You are here' : `${s.minutes} min`}{videoFor(at) ? ', video' : ''}</small></Link></li> })}</ol>
              </div>
            </section>
          )
        })}
        <section className="sump"><h2>The water</h2><p style={{ maxWidth: '52ch' }}>What you reach at the bottom you keep by coming back. The daily dip brings each idea up again just before you would forget it.</p><Link className="btn" to="/dip">Go to the daily dip</Link></section>
      </div>
    </>
  )
}
