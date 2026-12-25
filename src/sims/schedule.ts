// Schedules such as "r1(x) w2(x) c1": conflicts, the precedence graph and whether some serial order gives the same result.
export interface Op { a: 'r' | 'w' | 'c' | 'a'; t: number; x: string }
export function parse(s: string): Op[] { return [...s.matchAll(/([rwca])\s*(\d+)\s*(?:\(\s*(\w+)\s*\))?/gi)].map((m) => ({ a: m[1]!.toLowerCase() as Op['a'], t: +m[2]!, x: m[3] ?? '' })) }
export interface Edge { from: number; to: number; why: string }
export function analyse(ops: Op[]): { trx: number[]; edges: Edge[]; cycle: number[] | null; order: number[] | null } {
  const trx = [...new Set(ops.map((o) => o.t))].sort((a, b) => a - b), edges: Edge[] = []
  ops.forEach((p, i) => ops.slice(i + 1).forEach((q) => { if (p.t !== q.t && p.x && p.x === q.x && (p.a === 'w' || q.a === 'w') && !edges.some((e) => e.from === p.t && e.to === q.t)) edges.push({ from: p.t, to: q.t, why: `${p.a}${p.t}(${p.x}) comes before ${q.a}${q.t}(${q.x})` }) }))
  const state = new Map<number, number>(), stack: number[] = [], done: number[] = []
  let cycle: number[] | null = null
  const visit = (n: number) => { state.set(n, 1); stack.push(n); for (const e of edges.filter((x) => x.from === n)) { if (state.get(e.to) === 1) cycle ??= [...stack.slice(stack.indexOf(e.to)), e.to]; else if (!state.has(e.to)) visit(e.to) } stack.pop(); state.set(n, 2); done.unshift(n) }
  for (const x of [...trx].reverse()) if (!state.has(x)) visit(x)
  return { trx, edges, cycle, order: cycle ? null : done }
}
