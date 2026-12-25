// Spaced review. A card's strength `s` is the number of days after which you would still recall it nine times in ten.
import type { Bet, Mem } from './progress'
const DAY = 864e5
export type Grade = 'forgot' | 'hard' | 'good' | 'easy'
export const fresh = (now: number): Mem => ({ s: 1, due: now + DAY, last: now, n: 0, lapses: 0 })
/** The chance you still remember it now. */
export const recall = (m: Mem, now: number) => Math.exp((Math.log(0.9) * Math.max(0, now - m.last)) / DAY / m.s)
export function review(m: Mem, g: Grade, now: number): Mem {
  // Remembering something you were about to forget strengthens it more than remembering something you just saw.
  const r = recall(m, now), late = 1 + (1 - r) * 2
  const s = g === 'forgot' ? Math.max(0.5, m.s * 0.3) : Math.min(365, Math.max(m.s + 0.5, m.s * (1 + { hard: 0.25, good: 1.3, easy: 2.3 }[g] * late * (r > 0.985 ? 0.35 : 1))))
  return { s, due: now + s * DAY, last: now, n: m.n + 1, lapses: m.lapses + (g === 'forgot' ? 1 : 0) }
}
/** The water level: how much of what you have met you would still recall, from 0 to 1. */
export function water(cards: Record<string, Mem>, now: number): number { const v = Object.values(cards); return v.length ? v.reduce((n, m) => n + recall(m, now), 0) / v.length : 0 }
export interface Cal { p: number; n: number; right: number }
export function calibration(bets: Bet[]): { bins: Cal[]; gap: number; brier: number } {
  const by = new Map<number, Cal>()
  for (const b of bets) { const c = by.get(b.p) ?? { p: b.p, n: 0, right: 0 }; c.n++; if (b.ok) c.right++; by.set(b.p, c) }
  const n = bets.length || 1
  return { bins: [...by.values()].sort((a, b) => a.p - b.p), gap: bets.reduce((s, b) => s + b.p - +b.ok, 0) / n, brier: bets.reduce((s, b) => s + (b.p - +b.ok) ** 2, 0) / n }
}
export const SURE = [{ p: 0.3, t: 'Guessing' }, { p: 0.5, t: 'Unsure' }, { p: 0.7, t: 'Fairly' }, { p: 0.85, t: 'Very' }, { p: 0.98, t: 'Certain' }]
