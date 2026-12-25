// A small B+tree that remembers what it did, so the drawing can explain each change.
export interface Node { id: number; keys: number[]; kids?: Node[] }
export interface Tree { root: Node; max: number; next: number }
export const make = (max = 3): Tree => ({ root: { id: 1, keys: [] }, max, next: 2 })
const copy = (n: Node): Node => ({ id: n.id, keys: [...n.keys], kids: n.kids?.map(copy) })
const childAt = (n: Node, k: number) => { let i = 0; while (i < n.keys.length && k >= n.keys[i]!) i++; return i }
/** The pages read on the way down to a key. */
export function path(t: Tree, k: number): Node[] { const out = [t.root]; for (let n = t.root; n.kids; ) { n = n.kids[childAt(n, k)]!; out.push(n) } return out }
export const has = (t: Tree, k: number) => path(t, k).at(-1)!.keys.includes(k)
export function height(t: Tree) { let h = 1; for (let n = t.root; n.kids; n = n.kids[0]!) h++; return h }
export function leaves(t: Tree): Node[] { const out: Node[] = []; const go = (n: Node) => (n.kids ? n.kids.forEach(go) : out.push(n)); go(t.root); return out }
export function insert(t: Tree, k: number): { t: Tree; notes: string[]; touched: number[] } {
  const r: Tree = { ...t, root: copy(t.root) }, notes: string[] = [], touched: number[] = []
  if (has(t, k)) return { t, notes: [`${k} is already there.`], touched: path(t, k).map((n) => n.id) }
  const way = path(r, k), leaf = way.at(-1)!
  leaf.keys.push(k); leaf.keys.sort((a, b) => a - b); touched.push(leaf.id)
  notes.push(`Walk down ${way.length} level${way.length > 1 ? 's' : ''} and put ${k} in its leaf.`)
  for (let d = way.length - 1; d >= 0; d--) {
    const n = way[d]!
    if (n.keys.length <= r.max) break
    const mid = Math.ceil(n.keys.length / 2)
    const right: Node = n.kids ? { id: r.next++, keys: n.keys.slice(mid), kids: n.kids.slice(mid) } : { id: r.next++, keys: n.keys.slice(mid) }
    const up = n.kids ? n.keys[mid - 1]! : right.keys[0]!
    n.keys = n.keys.slice(0, n.kids ? mid - 1 : mid)
    if (n.kids) n.kids = n.kids.slice(0, mid)
    touched.push(n.id, right.id)
    notes.push(n.kids ? `That page is full too. Split it and move ${up} up.` : `The leaf is full. Split it in two and copy ${up} up.`)
    if (d === 0) { r.root = { id: r.next++, keys: [up], kids: [n, right] }; touched.push(r.root.id); notes.push('The root split, so the tree is one level taller. Every leaf is still at the same depth.') }
    else { const p = way[d - 1]!, i = p.kids!.indexOf(n); p.keys.splice(i, 0, up); p.kids!.splice(i + 1, 0, right) }
  }
  return { t: r, notes, touched }
}
export function remove(t: Tree, k: number): { t: Tree; notes: string[]; touched: number[] } {
  if (!has(t, k)) return { t, notes: [`${k} is not in the tree.`], touched: path(t, k).map((n) => n.id) }
  const r: Tree = { ...t, root: copy(t.root) }, notes: string[] = [`Find ${k} and take it out of its leaf.`], touched: number[] = []
  const way = path(r, k), min = Math.floor((r.max + 1) / 2)
  const leaf = way.at(-1)!
  leaf.keys = leaf.keys.filter((x) => x !== k); touched.push(leaf.id)
  for (let d = way.length - 1; d > 0; d--) {
    const n = way[d]!, p = way[d - 1]!, size = n.kids ? n.kids.length : n.keys.length, need = n.kids ? Math.ceil((r.max + 1) / 2) : min
    if (size >= need) break
    const i = p.kids!.indexOf(n), L = p.kids![i - 1], R = p.kids![i + 1], len = (x?: Node) => (x ? (x.kids ? x.kids.length : x.keys.length) : 0)
    if (len(L) > need) { if (n.kids) { n.kids.unshift(L!.kids!.pop()!); n.keys.unshift(p.keys[i - 1]!); p.keys[i - 1] = L!.keys.pop()! } else { n.keys.unshift(L!.keys.pop()!); p.keys[i - 1] = n.keys[0]! } touched.push(L!.id); notes.push('The page is too empty, so it borrows from the page on its left.'); break }
    if (len(R) > need) { if (n.kids) { n.kids.push(R!.kids!.shift()!); n.keys.push(p.keys[i]!); p.keys[i] = R!.keys.shift()! } else { n.keys.push(R!.keys.shift()!); p.keys[i] = R!.keys[0]! } touched.push(R!.id); notes.push('The page is too empty, so it borrows from the page on its right.'); break }
    const [a, b, at] = L ? [L, n, i - 1] : [n, R!, i]
    if (a.kids) { a.keys.push(p.keys[at]!, ...b.keys); a.kids.push(...b.kids!) } else a.keys.push(...b.keys)
    p.keys.splice(at, 1); p.kids!.splice(at + 1, 1); touched.push(a.id)
    notes.push('Its neighbours have nothing to spare, so two pages merge into one.')
    if (d === 1 && p.kids!.length === 1) { r.root = p.kids![0]!; notes.push('The root has a single child left, so the tree loses a level.') }
  }
  // Keys in the upper pages are signposts, so they follow the smallest key on their right.
  const fix = (n: Node): number => { if (!n.kids) return n.keys[0] ?? NaN; const m = n.kids.map(fix); n.keys = m.slice(1).map((x, i) => (Number.isNaN(x) ? n.keys[i]! : x)); return m[0]! }
  fix(r.root)
  return { t: r, notes, touched }
}
