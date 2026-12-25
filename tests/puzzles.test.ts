import { expect, test } from 'vitest'
import { KINDS, makePuzzle, type Kind } from '@/brain/puzzles'
for (const kind of Object.keys(KINDS) as Kind[]) test(`${kind}: every puzzle has exactly one right answer among different choices`, () => {
  for (let seed = 0; seed < 120; seed++) for (const lv of [1, 2, 3]) {
    const p = makePuzzle(kind, lv, seed * 31 + lv)
    expect(p.opts.filter((o) => o.right).length, `${kind} ${lv} ${seed}`).toBe(1)
    expect(new Set(p.opts.map((o) => o.text)).size, `${kind} ${lv} ${seed}: ${p.opts.map((o) => o.text)}`).toBe(p.opts.length)
    expect(p.opts.length, `${kind} ${lv} ${seed}`).toBeGreaterThan(1)
    expect(p.why).not.toMatch(/undefined|NaN/)
  }
})
