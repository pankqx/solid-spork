// Functional dependencies: closures, keys, normal forms and lossless splits.
export interface Fd { l: string[]; r: string[] }
export const parseFds = (t: string): Fd[] => t.split(/[\n;]+/).map((x) => x.trim()).filter(Boolean).map((x) => { const [l, r] = x.split(/->|→/); return { l: names(l ?? ''), r: names(r ?? '') } }).filter((f) => f.l.length && f.r.length)
export const names = (t: string) => [...new Set(t.split(/[\s,]+/).map((x) => x.trim()).filter(Boolean))]
const sub = (a: string[], b: Set<string> | string[]) => { const s = b instanceof Set ? b : new Set(b); return a.every((x) => s.has(x)) }
export function closure(a: string[], fds: Fd[]): { set: string[]; steps: { fd: Fd; added: string[] }[] } {
  const s = new Set(a), steps: { fd: Fd; added: string[] }[] = []
  for (let grew = true; grew; ) { grew = false; for (const f of fds) if (sub(f.l, s)) { const added = f.r.filter((x) => !s.has(x)); if (added.length) { added.forEach((x) => s.add(x)); steps.push({ fd: f, added }); grew = true } } }
  return { set: [...s], steps }
}
function combos(a: string[], k: number): string[][] { if (!k) return [[]]; return a.flatMap((x, i) => combos(a.slice(i + 1), k - 1).map((c) => [x, ...c])) }
export function keys(attrs: string[], fds: Fd[]): string[][] {
  // Attributes that never appear on a right side must be in every key.
  const right = new Set(fds.flatMap((f) => f.r.filter((x) => !f.l.includes(x)))), core = attrs.filter((a) => !right.has(a)), rest = attrs.filter((a) => !core.includes(a)), out: string[][] = []
  for (let k = 0; k <= rest.length; k++) for (const c of combos(rest, k)) { const t = [...core, ...c]; if (!out.some((o) => sub(o, t)) && sub(attrs, closure(t, fds).set)) out.push(attrs.filter((a) => t.includes(a))) }
  return out
}
export function minimalCover(fds: Fd[]): Fd[] {
  let f = fds.flatMap((x) => x.r.filter((r) => !x.l.includes(r)).map((r): Fd => ({ l: [...x.l], r: [r] })))
  f = f.map((x) => { let l = x.l; for (const a of x.l) { const t = l.filter((y) => y !== a); if (t.length && closure(t, f).set.includes(x.r[0]!)) l = t } return { l, r: x.r } })
  for (let i = 0; i < f.length; ) { const rest = f.filter((_, j) => j !== i); if (closure(f[i]!.l, rest).set.includes(f[i]!.r[0]!)) f = rest; else i++ }
  return f
}
export interface Report { keys: string[][]; form: '1NF' | '2NF' | '3NF' | 'BCNF'; why: string; three: string[][]; bcnf: string[][]; lost: Fd[] }
const t = (a: string[]) => a.join(', ')
export function analyse(attrs: string[], fds: Fd[]): Report {
  const k = keys(attrs, fds), prime = new Set(k.flat()), cover = minimalCover(fds)
  const superkey = (l: string[]) => sub(attrs, closure(l, fds).set)
  let form: Report['form'] = 'BCNF', why = 'Every dependency starts from a whole key.'
  const part = cover.find((f) => !prime.has(f.r[0]!) && k.some((x) => f.l.length < x.length && sub(f.l, x)))
  const trans = cover.find((f) => !superkey(f.l) && !prime.has(f.r[0]!)), weak = cover.find((f) => !superkey(f.l))
  if (part) { form = '1NF'; why = `${part.r[0]} depends on ${t(part.l)}, which is only part of a key. That breaks 2NF.` }
  else if (trans) { form = '2NF'; why = `${trans.r[0]} depends on ${t(trans.l)}, which is not a key. That breaks 3NF.` }
  else if (weak) { form = '3NF'; why = `${t(weak.l)} decides ${weak.r[0]} but is not a key. 3NF allows this because ${weak.r[0]} is part of a key; BCNF does not.` }
  // 3NF synthesis: one table per left side, plus a key if none of them holds one.
  const by = new Map<string, Set<string>>()
  for (const f of cover) { const id = [...f.l].sort().join(); const s = by.get(id) ?? new Set(f.l); f.r.forEach((r) => s.add(r)); by.set(id, s) }
  let three = [...by.values()].map((s) => attrs.filter((a) => s.has(a)))
  if (!three.some((x) => k.some((y) => sub(y, x)))) three.push(k[0] ?? attrs)
  three = three.filter((x, i) => !three.some((y, j) => j !== i && sub(x, y) && (y.length > x.length || j < i)))
  const split = (r: string[]): string[][] => { for (let n = 1; n < r.length; n++) for (const l of combos(r, n)) { const c = closure(l, fds).set.filter((x) => r.includes(x)); if (c.length > l.length && c.length < r.length) return [...split(r.filter((x) => c.includes(x))), ...split(r.filter((x) => l.includes(x) || !c.includes(x)))] } return [r] }
  let bcnf = split(attrs)
  bcnf = bcnf.filter((x, i) => !bcnf.some((y, j) => j !== i && sub(x, y) && (y.length > x.length || j < i)))
  const proj = bcnf.flatMap((r) => { const out: Fd[] = []; for (let n = 1; n < r.length; n++) for (const l of combos(r, n)) { const c = closure(l, fds).set.filter((x) => r.includes(x) && !l.includes(x)); if (c.length) out.push({ l, r: c }) } return out })
  return { keys: k, form, why, three, bcnf, lost: cover.filter((f) => !closure(f.l, proj).set.includes(f.r[0]!)) }
}
