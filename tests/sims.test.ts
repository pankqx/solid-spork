import { expect, test } from 'vitest'
import * as BT from '@/sims/btree'
import { rng } from '@/brain/puzzles'
import { analyse, closure, keys, parseFds } from '@/sims/normal'
import { analyse as sched, parse } from '@/sims/schedule'
import { fresh, recall, review, water } from '@/store/memory'
import { clean, streak, today } from '@/store/progress'

test('B+tree stays sorted, balanced and complete through random inserts and deletes', () => {
  for (const max of [2, 3, 4, 5]) for (let seed = 1; seed < 25; seed++) {
    const r = rng(seed), set = new Set<number>()
    let t = BT.make(max)
    for (let i = 0; i < 160; i++) {
      const k = Math.floor(r() * 90)
      if (r() < 0.6) { t = BT.insert(t, k).t; set.add(k) } else { t = BT.remove(t, k).t; set.delete(k) }
      const keysNow = BT.leaves(t).flatMap((n) => n.keys)
      expect(keysNow).toEqual([...set].sort((a, b) => a - b))
      const depth = (n: BT.Node): number[] => (n.kids ? n.kids.flatMap(depth).map((d) => d + 1) : [1])
      expect(new Set(depth(t.root)).size).toBe(1)
      for (const x of set) expect(BT.has(t, x)).toBe(true)
    }
  }
})
test('dependencies: closures, keys, normal forms and splits', () => {
  const f = parseFds('A -> B, C; C, D -> E; B -> D; E -> A')
  expect(closure(['A'], f).set.sort().join('')).toBe('ABCDE')
  expect(keys([...'ABCDE'], f).map((k) => k.join('')).sort()).toEqual(['A', 'BC', 'CD', 'E'])
  expect(analyse(['s', 'j', 't'], parseFds('s, j -> t; t -> j'))).toMatchObject({ form: '3NF', bcnf: [['j', 't'], ['s', 't']] })
  expect(analyse(['s', 'j', 't'], parseFds('s, j -> t; t -> j')).lost.length).toBe(1)
  expect(analyse(['r', 'n', 'c', 'm'], parseFds('r -> n; r, c -> m')).form).toBe('1NF')
  expect(analyse(['o', 'c', 'y'], parseFds('o -> c; c -> y'))).toMatchObject({ form: '2NF', three: [['o', 'c'], ['c', 'y']] })
  expect(analyse(['a', 'b'], parseFds('a -> b')).form).toBe('BCNF')
})
test('schedules', () => {
  expect(sched(parse('r1(x) r2(x) w1(x) w2(x)')).cycle).not.toBeNull()
  expect(sched(parse('r1(x) w1(x) r2(x) w2(x)')).order).toEqual([1, 2])
  expect(sched(parse('r1(a) w2(a) r2(b) w3(b) r3(c) w1(c)')).cycle).not.toBeNull()
})
test('memory fades with time and grows with recall', () => {
  const t = 1e12, d = 864e5, m = fresh(t)
  expect(recall(m, t)).toBe(1); expect(recall(m, t + d)).toBeCloseTo(0.9)
  const g = review(m, 'good', t + d); expect(g.s).toBeGreaterThan(m.s)
  expect(review(g, 'forgot', t + 3 * d).s).toBeLessThan(g.s)
  expect(review(g, 'easy', t + 3 * d).s).toBeGreaterThan(review(g, 'good', t + 3 * d).s)
  expect(review(m, 'good', t + 3 * d).s).toBeGreaterThan(review(m, 'good', t + d / 10).s)
  expect(water({ a: m }, t + 30 * d)).toBeLessThan(0.1); expect(water({}, t)).toBe(0)
})
test('progress: bad imports are refused, streaks count back from today or yesterday', () => {
  expect(clean(null)).toBeNull(); expect(clean({ v: 2 })).toBeNull()
  expect(clean({ v: 1, steps: { a: 1, b: 'x' }, cards: { c: { s: 'no' } }, bets: 'nope', theme: 'purple' })).toMatchObject({ steps: { a: 1 }, cards: {}, bets: [], theme: null })
  const now = new Date(2026, 0, 10, 12).getTime(), d = 864e5
  expect(streak({ [today(now)]: 1, [today(now - d)]: 2 }, now)).toBe(2); expect(streak({ [today(now - d)]: 1 }, now)).toBe(1); expect(streak({ [today(now - 2 * d)]: 1 }, now)).toBe(0)
})
