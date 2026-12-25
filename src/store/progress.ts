// Everything Baori remembers about you lives in this browser. One object, saved as JSON.
import { useSyncExternalStore } from 'react'

export interface Mem { s: number; due: number; last: number; n: number; lapses: number }
export interface Bet { p: number; ok: boolean; t: number; kind: string }
export interface State {
  v: 1; steps: Record<string, number>; tasks: Record<string, number>; problems: Record<string, number>; cards: Record<string, Mem>
  bets: Bet[]; days: Record<string, number>; puzzles: Record<string, { n: number; ok: number; lv: number }>; theme: 'day' | 'night' | null; name: string; last?: string
}
const KEY = 'baori'
const empty = (): State => ({ v: 1, steps: {}, tasks: {}, problems: {}, cards: {}, bets: [], days: {}, puzzles: {}, theme: null, name: '' })
/** Accept a saved or imported object only if its shape makes sense. */
export function clean(raw: unknown): State | null {
  if (!raw || typeof raw !== 'object' || (raw as State).v !== 1) return null
  const r = raw as Record<string, unknown>, out = empty()
  const nums = (o: unknown) => Object.fromEntries(Object.entries((o ?? {}) as object).filter(([k, v]) => k.length < 200 && typeof v === 'number' && Number.isFinite(v))) as Record<string, number>
  out.steps = nums(r.steps); out.tasks = nums(r.tasks); out.problems = nums(r.problems); out.days = nums(r.days)
  for (const [k, m] of Object.entries((r.cards ?? {}) as Record<string, Mem>)) if (m && [m.s, m.due, m.last, m.n].every((x) => typeof x === 'number' && Number.isFinite(x))) out.cards[k] = { s: m.s, due: m.due, last: m.last, n: m.n, lapses: Number(m.lapses) || 0 }
  if (Array.isArray(r.bets)) out.bets = (r.bets as Bet[]).filter((b) => b && typeof b.p === 'number' && typeof b.t === 'number').map((b) => ({ p: b.p, ok: !!b.ok, t: b.t, kind: String(b.kind).slice(0, 40) })).slice(-2000)
  for (const [k, p] of Object.entries((r.puzzles ?? {}) as State['puzzles'])) if (p && typeof p.n === 'number') out.puzzles[k] = { n: p.n, ok: Number(p.ok) || 0, lv: Number(p.lv) || 1 }
  if (r.theme === 'day' || r.theme === 'night') out.theme = r.theme
  if (typeof r.name === 'string') out.name = r.name.slice(0, 60)
  if (typeof r.last === 'string') out.last = r.last.slice(0, 200)
  return out
}
let state: State = (() => { try { return clean(JSON.parse(localStorage.getItem(KEY) ?? 'null')) ?? empty() } catch { return empty() } })()
const subs = new Set<() => void>()
export const get = () => state
export function set(f: (s: State) => Partial<State>) { state = { ...state, ...f(state) }; try { localStorage.setItem(KEY, JSON.stringify(state)) } catch { /* private mode: progress lasts until the tab closes */ } subs.forEach((s) => s()) }
export const useProgress = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, get, get)
export const replaceAll = (s: State) => set(() => s)
export const reset = () => set(() => empty())
if (typeof window !== 'undefined') window.addEventListener('storage', (e) => { if (e.key === KEY && e.newValue) { const s = clean(JSON.parse(e.newValue)); if (s) { state = s; subs.forEach((f) => f()) } } })

/** Today in the learner's own time zone. */
export const today = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
export const touchDay = () => set((s) => ({ days: { ...s.days, [today()]: (s.days[today()] ?? 0) + 1 } }))
export function streak(days: Record<string, number>, now = Date.now()): number { let n = 0, t = now; if (!days[today(t)]) t -= 864e5; while (days[today(t)]) { n++; t -= 864e5 } return n }
export const bet = (p: number, ok: boolean, kind: string) => set((s) => ({ bets: [...s.bets, { p, ok, t: Date.now(), kind }].slice(-2000) }))
