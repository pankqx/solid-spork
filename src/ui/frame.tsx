import { useEffect, type ReactNode } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import course from 'virtual:course'
import { useProgress } from '@/store/progress'
import { water } from '@/store/memory'
import { Icon, Logo } from './art'

export const total = course.reduce((n, l) => n + l.steps.length, 0)
export const key = (l: { slug: string }, s: { slug: string }) => `${l.slug}/${s.slug}`
export const flat = course.flatMap((l) => l.steps.map((s) => ({ l, s, k: key(l, s) })))
/** How deep you are: the first level that still has unfinished steps. */
export const depthOf = (steps: Record<string, number>) => { const l = course.find((x) => x.steps.some((s) => !steps[key(x, s)])); return l ? l.n : course.length }
export const nextStep = (steps: Record<string, number>, last?: string) => { const i = last ? flat.findIndex((x) => x.k === last) : -1; return (i >= 0 ? flat.slice(i).find((x) => !steps[x.k]) : undefined) ?? flat.find((x) => !steps[x.k]) ?? flat[0] }

const NAV = [['/map', 'map', 'The well'], ['/lab', 'lab', 'Lab'], ['/dip', 'dip', 'Daily dip'], ['/practice', 'practice', 'Practice'], ['/tools', 'tools', 'Simulators'], ['/projects', 'build', 'Projects'], ['/phrasebook', 'phrase', 'Phrasebook'], ['/you', 'me', 'You']] as const
export function useTitle(t: string) { useEffect(() => { document.title = t === 'Baori' ? 'Baori: learn MySQL and MongoDB, all the way down' : `${t} | Baori` }, [t]) }
export function useNight(): boolean { const { theme } = useProgress(); return theme ? theme === 'night' : typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches }
export function Frame({ children }: { children: ReactNode }) {
  const p = useProgress(), done = flat.filter((x) => p.steps[x.k]).length, w = water(p.cards, Date.now()), any = Object.keys(p.cards).length > 0
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0); document.getElementById('main')?.focus({ preventScroll: true }) }, [pathname])
  return (
    <div className="app">
      <a className="skip" href="#main">Skip to the page</a>
      <header className="wall">
        <Link className="brand" to="/"><Logo size={30} />Baori</Link>
        <nav aria-label="Main">{NAV.map(([to, icon, t]) => <NavLink key={to} to={to}><Icon name={icon} />{t}</NavLink>)}</nav>
        <div className="depth"><b className="num">Level {depthOf(p.steps)}</b><div>{done} of {total} steps<br />{any ? `Water at ${Math.round(w * 100)}%` : 'The well is dry'}</div></div>
        <div className="pool" style={{ height: any ? `${10 + w * 34}%` : 0 }} aria-hidden="true" />
      </header>
      <main id="main" className="main" tabIndex={-1} style={{ outline: 'none' }}><div className="phonehead"><Link to="/"><Logo size={26} />Baori</Link><NavLink to="/tools" style={{ fontSize: '1rem', fontWeight: 600, fontStretch: '100%' }}>Simulators</NavLink><NavLink to="/projects" style={{ fontSize: '1rem', fontWeight: 600, fontStretch: '100%' }}>Projects</NavLink></div>{children}</main>
      <nav className="tabbar" aria-label="Main">{NAV.filter(([to]) => ['/map', '/lab', '/dip', '/practice', '/you'].includes(to)).map(([to, icon, t]) => <NavLink key={to} to={to}><Icon name={icon} />{t}</NavLink>)}</nav>
    </div>
  )
}
