import { Link } from 'react-router-dom'
import course from 'virtual:course'
import problems from 'virtual:problems'
import { openWorld } from '@/content/worlds'
import { useMemo } from 'react'
import { Logo, levelStyle } from '@/ui/art'
import { Predict } from '@/ui/blocks'
import { Xray } from '@/ui/results'
import { Runner, useLab } from '@/ui/lab'
import { flat, nextStep, total, useNight, useTitle } from '@/ui/frame'
import { useProgress } from '@/store/progress'
import { WellCanvas } from '@/well/WellCanvas'

const QUERY = "SELECT city, COUNT(*) AS students\nFROM students\nWHERE cgpa > 7\nGROUP BY city\nHAVING COUNT(*) > 1"
export default function Landing() {
  useTitle('Baori')
  const night = useNight(), p = useProgress(), next = nextStep(p.steps, p.last), started = flat.some((x) => p.steps[x.k])
  const lab = useLab('sql', 'college'), steps = useMemo(() => openWorld('college').session().trace(QUERY)!, [])
  const go = next ? `/step/${next.k}` : '/map'
  return (
    <>
      <a className="skip" href="#main">Skip to the page</a>
      <WellCanvas night={night} />
      <div className="land">
        <header className="top"><Link className="brand" to="/"><Logo size={34} />Baori</Link><nav aria-label="Main" className="row"><Link className="btn quiet sm" style={{ background: 'var(--slab)' }} to="/map">See the course</Link></nav></header>
        <main id="main">
          <section className="hero"><div className="words"><h1>Databases, all the way down.</h1><p>Learn MySQL and MongoDB by running them, from your first table to the engine underneath. It all happens in your browser, and it is free.</p><div className="row"><Link className="btn" to={go}>{started ? 'Carry on' : 'Take the first step'}</Link><Link className="btn quiet" style={{ background: 'var(--slab)' }} to="/lab">Open the lab</Link></div></div></section>
          <section className="r"><div className="slab big"><h2>Real databases, no setup</h2><p>Every example runs. Change it, break it, read the error, run it again. The MySQL and MongoDB engines inside this page are checked against the real servers.</p><Runner lab={lab} label="Try a query" code={"SELECT name, cgpa\nFROM students\nWHERE city = 'Mangaluru'\nORDER BY cgpa DESC;"} /></div></section>
          <section><div className="slab big"><h2>Watch a query think</h2><p>Step through a query in the order the database works, and see each row stay or fall away.</p><div className="res" style={{ borderTop: '2px solid var(--code)' }}><Xray steps={steps} start={1} /></div></div></section>
          <section className="r"><div style={{ width: 'min(100%, 600px)' }}><Predict lang="sql" b={{ k: 'predict', q: 'There are 12 students. Four live in Mangaluru, and one has no city on record. How many rows?', code: "SELECT name FROM students\nWHERE city <> 'Mangaluru';", opts: [{ text: '7', right: true, raw: '7' }, { text: '8', right: false, raw: '8' }, { text: '4', right: false, raw: '4' }], why: '<p>Vikram is the one with no city. NULL is not equal to Mangaluru, but it is not different from it either. It is unknown, so his row is left out.</p>' }} /><div className="slab" style={{ width: 'min(100%, 560px)' }}><p>You guess first, and say how sure you are. Baori keeps score of your certainty as well as your answers, because knowing what you do not know is half of being good at this.</p></div></div></section>
          <section><div className="slab"><h2>Thirteen levels</h2><p>{total} steps and {problems.length} practice problems, in the order you need them.</p><ol className="levels">{course.map((l) => <li key={l.slug} style={levelStyle(l.n)}><span className="num">{l.n}</span>{l.title}</li>)}</ol></div></section>
          <section className="r"><div className="slab"><h2>Depth is what you have learned. Water is what you still remember.</h2><p>A few minutes a day keeps the well full: old questions just before you would forget them, and small puzzles to solve in your head. Stop for a while and the water drops.</p><div className="row"><Link className="btn" to={go}>{started ? 'Carry on' : 'Take the first step'}</Link><Link className="btn wet" to="/dip">Try today’s dip</Link></div></div></section>
        </main>
        <footer><div className="row between"><span>Baori is a stepwell: you walk down steps to reach the water. Developed by K S Pankaj.</span><span className="row"><Link to="/about">About</Link><Link to="/privacy">Privacy</Link></span></div></footer>
      </div>
    </>
  )
}
