// Puzzles to solve in your head. Each one is made on the spot, and the engine works out the right answer.
import { Database } from '@/engine/sql/engine'
import { show } from '@/engine/sql/values'
import { MongoDb } from '@/engine/mongo/engine'
import { Shell } from '@/engine/mongo/shell'
import { show as mshow } from '@/engine/mongo/values'
import { height, insert, leaves, make, path, type Tree } from '@/sims/btree'
import { closure, keys, type Fd } from '@/sims/normal'
import { analyse, parse } from '@/sims/schedule'

export interface TableView { name: string; cols: string[]; rows: (string | null)[][] }
export interface Puzzle { kind: Kind; lv: number; ask: string; tables?: TableView[]; code?: string; lang?: 'sql' | 'js'; docs?: string[]; tree?: Tree; facts?: string[]; opts: { text: string; right: boolean }[]; why: string }
export type Rng = () => number
export const rng = (seed: number): Rng => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
const pick = <T,>(r: Rng, a: readonly T[]): T => a[Math.floor(r() * a.length)]!
const int = (r: Rng, a: number, b: number) => a + Math.floor(r() * (b - a + 1))
const shuffle = <T,>(r: Rng, a: T[]): T[] => { const o = [...a]; for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [o[i], o[j]] = [o[j]!, o[i]!] } return o }
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
function numbers(r: Rng, right: number, near: number[] = []) { const s = new Set<number>([right]); for (const n of shuffle(r, near)) if (n >= 0 && s.size < 4) s.add(n); for (let d = 1; s.size < 4; d++) { if (r() < 0.6 || d > 6) s.add(right + d); if (right - d >= 0 && s.size < 4 && r() < 0.6) s.add(right - d) } return [...s].sort((a, b) => a - b).map((n) => ({ text: String(n), right: n === right })) }
const texts = (r: Rng, right: string, wrong: string[]) => shuffle(r, [right, ...[...new Set(wrong)].filter((w) => w !== right).slice(0, 3)]).map((t) => ({ text: esc(t), right: t === right }))
const NAMES = ['Asha', 'Ravi', 'Meera', 'Imran', 'Divya', 'Joel', 'Fatima', 'Vikram', 'Leela', 'Omkar'], CITIES = ['Pune', 'Kochi', 'Mysuru']
function sql(tables: TableView[], q: string): { rows: (string | null)[][]; err?: string } {
  const db = new Database('puzzle'), s = db.session()
  for (const t of tables) { s.run(`CREATE TABLE ${t.name} (${t.cols.map((c, i) => `${c} ${t.rows.every((x) => x[i] === null || /^-?\d+$/.test(x[i]!)) ? 'INT' : 'VARCHAR(20)'}`).join(', ')})`); if (t.rows.length) s.run(`INSERT INTO ${t.name} VALUES ${t.rows.map((x) => '(' + x.map((v) => (v === null ? 'NULL' : `'${v}'`)).join(',') + ')').join(',')}`) }
  const x = s.run(q).at(-1)!
  return x.k === 'rows' ? { rows: x.rows.map((y) => y.map(show)) } : { rows: [], err: x.k === 'err' ? x.msg : undefined }
}
const people = (r: Rng, n: number, nulls: boolean): TableView => ({ name: 'people', cols: ['name', 'city', 'age'], rows: shuffle(r, NAMES).slice(0, n).map((x) => [x, nulls && r() < 0.25 ? null : pick(r, CITIES), nulls && r() < 0.2 ? null : String(int(r, 18, 40))]) })

export const KINDS = {
  rows: { title: 'Rows in your head', about: 'Read a small table, apply the WHERE, count what is left.' },
  join: { title: 'Joins in your head', about: 'Match two lists by key and count the pairs.' },
  truth: { title: 'Three truths', about: 'True, false and unknown. NULL is where most people slip.' },
  group: { title: 'Group and gather', about: 'Pile rows up by a value and work out each pile.' },
  runs: { title: 'Will it run?', about: 'Spot the query MySQL refuses.' },
  tree: { title: 'Down the tree', about: 'Follow a key from the root to its leaf, or see a page split coming.' },
  index: { title: 'Which query is fast?', about: 'Given one index, find the query that can use it.' },
  window: { title: 'Ranks and runs', about: 'Work out a window function row by row.' },
  closure: { title: 'What follows?', about: 'Chase dependencies until nothing new appears.' },
  serial: { title: 'Safe or not?', about: 'Decide whether two mixed transactions could have run one by one.' },
  match: { title: 'Matching documents', about: 'Arrays and missing fields make MongoDB filters surprising.' },
  pipe: { title: 'Down the pipeline', about: 'Carry documents through the stages and say what comes out.' },
} as const
export type Kind = keyof typeof KINDS
type Maker = (r: Rng, lv: number) => Omit<Puzzle, 'kind' | 'lv'>

const MAKE: Record<Kind, Maker> = {
  rows(r, lv) {
    const t = people(r, 5 + lv, lv > 1), a = int(r, 22, 33), c = pick(r, CITIES)
    const w = lv === 1 ? pick(r, [`age > ${a}`, `age <= ${a}`, `city = '${c}'`, `age BETWEEN ${a - 4} AND ${a + 4}`]) : lv === 2 ? pick(r, [`city = '${c}' AND age > ${a - 3}`, `city <> '${c}'`, `city IS NULL OR age < ${a}`, `NOT (age > ${a})`]) : pick(r, [`city <> '${c}' OR age > ${a}`, `NOT (city = '${c}' AND age > ${a - 4})`, `city NOT IN ('${c}') AND age IS NOT NULL`, `(city = '${c}' OR age > ${a}) AND name > 'F'`])
    const q = `SELECT name FROM people WHERE ${w}`, out = sql([t], q).rows, n = out.length
    return { ask: 'How many rows come back?', tables: [t], code: q, lang: 'sql', opts: numbers(r, n, [n + 1, n - 1, t.rows.length - n]), why: `${n ? `These pass: ${out.map((x) => x[0]).join(', ')}.` : 'Nothing passes.'}${lv > 1 ? ' A comparison with NULL is neither true nor false, so that row does not pass on its own.' : ''}` }
  },
  join(r, lv) {
    const L: TableView = { name: 'l', cols: ['id'], rows: Array.from({ length: 3 + lv }, () => [lv > 2 && r() < 0.2 ? null : String(int(r, 1, 4 + lv))]) }, R: TableView = { name: 'r', cols: ['id'], rows: Array.from({ length: 3 + lv }, () => [lv > 2 && r() < 0.15 ? null : String(int(r, 1, 4 + lv))]) }
    const j = lv === 1 ? 'JOIN' : pick(r, ['LEFT JOIN', 'RIGHT JOIN', 'JOIN']), q = `SELECT * FROM l ${j} r ON l.id = r.id`
    const n = sql([L, R], q).rows.length, inner = sql([L, R], 'SELECT * FROM l JOIN r ON l.id = r.id').rows.length
    return { ask: 'How many rows does this join make?', tables: [L, R], code: q, lang: 'sql', opts: numbers(r, n, [inner, L.rows.length, R.rows.length, n + 1, L.rows.length * R.rows.length]), why: `There are ${inner} matching pairs; a value that appears twice on one side makes a pair each time.${j !== 'JOIN' ? ` ${j} also keeps the ${n - inner} row${n - inner === 1 ? '' : 's'} on the ${j.startsWith('L') ? 'left' : 'right'} with no partner.` : ''}${lv > 2 ? ' NULL never equals NULL, so those rows find no partner.' : ''}` }
  },
  truth(r, lv) {
    const atom = () => pick(r, ['NULL', '1 = 1', '2 > 5', 'NULL = NULL', 'NULL <> 3', '7 IN (7, NULL)', '4 IN (7, NULL)', 'NULL IS NULL']), op = () => pick(r, ['AND', 'OR'])
    const e = lv === 1 ? pick(r, ['NULL = NULL', 'NULL IS NULL', 'NULL <> 3', '3 = 3 AND NULL', 'NULL OR 1 = 1', '2 > 5 AND NULL', 'NOT (NULL)', '5 IN (5, NULL)', '4 NOT IN (1, NULL)']) : lv === 2 ? `(${atom()}) ${op()} (${atom()})` : `NOT ((${atom()}) ${op()} (${atom()})) ${op()} (${atom()})`
    const v = sql([], `SELECT ${e}`).rows[0]![0], right = v === null || v === undefined ? 'NULL (unknown)' : v === '0' ? 'False' : 'True'
    return { ask: 'What is this worth?', code: `SELECT ${e};`, lang: 'sql', opts: ['True', 'False', 'NULL (unknown)'].map((t) => ({ text: t, right: t === right })), why: 'Think of NULL as “we do not know”. False AND anything is false, true OR anything is true, and otherwise not knowing one side means not knowing the whole. NOT unknown is still unknown.' }
  },
  group(r, lv) {
    const t: TableView = { name: 'sales', cols: ['shop', 'amount'], rows: Array.from({ length: 5 + lv }, () => [pick(r, ['A', 'B', 'C']), lv > 1 && r() < 0.2 ? null : String(int(r, 1, 9) * 10)]) }
    const sum = (k: string) => t.rows.filter((x) => x[0] === k).reduce((n, x) => n + Number(x[1] ?? 0), 0)
    if (lv < 3 && r() < 0.6) { const k = pick(r, [...new Set(t.rows.map((x) => x[0]!))]), f = lv === 1 ? 'SUM(amount)' : pick(r, ['SUM(amount)', 'COUNT(amount)', 'COUNT(*)']), q = `SELECT shop, ${f} FROM sales GROUP BY shop`, v = Number(sql([t], q).rows.find((x) => x[0] === k)![1] ?? 0); return { ask: `What does this give for shop ${k}?`, tables: [t], code: q, lang: 'sql', opts: numbers(r, v, f.startsWith('SUM') ? [v + 10, v - 10, v + 20, sum('A'), sum('B')] : [v + 1, v - 1, v + 2]), why: `${f} looks only at the rows of shop ${k}.${lv > 1 ? ' COUNT(*) counts rows; COUNT(amount) and SUM skip NULL.' : ''}` } }
    const lim = int(r, 4, 12) * 10, q = `SELECT shop, SUM(amount) FROM sales GROUP BY shop HAVING SUM(amount) > ${lim}`, n = sql([t], q).rows.length
    return { ask: 'How many rows come back?', tables: [t], code: q, lang: 'sql', opts: numbers(r, n, [0, 1, 2, 3]), why: `The totals are ${['A', 'B', 'C'].filter((k) => t.rows.some((x) => x[0] === k)).map((k) => `${k} ${sum(k)}`).join(', ')}. HAVING keeps the groups above ${lim}.` }
  },
  runs(r, lv) {
    const t: TableView = { name: 'staff', cols: ['name', 'team', 'pay'], rows: [['Asha', 'web', '50'], ['Ravi', 'web', '40'], ['Joel', 'ops', '45']] }
    const good = ['SELECT team, COUNT(*) FROM staff GROUP BY team', 'SELECT team, MAX(pay) AS top FROM staff GROUP BY team HAVING top > 40', 'SELECT name, pay * 12 AS yearly FROM staff ORDER BY yearly', 'SELECT name FROM staff WHERE pay = (SELECT MAX(pay) FROM staff)', 'SELECT COUNT(*), AVG(pay) FROM staff', "SELECT 'team' AS label, name FROM staff", 'SELECT name, RANK() OVER (ORDER BY pay) FROM staff', 'SELECT t.team FROM (SELECT team FROM staff) AS t', 'SELECT team FROM staff GROUP BY team ORDER BY SUM(pay)']
    const bad = [['SELECT name, pay * 12 AS yearly FROM staff WHERE yearly > 500', 'WHERE runs before SELECT, so the alias yearly does not exist yet.'], ['SELECT team, name FROM staff GROUP BY team', 'A team has many names, so MySQL will not choose one for you.'], ['SELECT team FROM staff WHERE COUNT(*) > 1 GROUP BY team', 'Counting happens after WHERE. Use HAVING.'], ['SELECT name FROM staff WHERE pay = (SELECT pay FROM staff)', 'The subquery gives three rows, and = accepts only one.'], ['SELECT name, MAX(pay) FROM staff', 'One total row cannot also carry a name chosen from three.'], ['SELECT team FROM (SELECT team FROM staff)', 'A derived table must have an alias.'], ['SELECT name FROM staff ORDER BY pay WHERE pay > 40', 'WHERE must be written before ORDER BY.'], ['SELECT name FROM staff WHERE RANK() OVER (ORDER BY pay) = 1', 'Window functions are worked out after WHERE.']] as const
    const b = pick(r, lv === 1 ? bad.slice(0, 4) : bad)
    const flip = lv > 1 && r() < 0.4
    if (flip) { const g = pick(r, good), others = shuffle(r, [...bad]).slice(0, 3); return { ask: 'Only one of these runs. Which one?', tables: [t], opts: texts(r, g, others.map((x) => x[0])).map((o) => ({ ...o, text: `<code>${o.text}</code>` })), why: others.map((x) => `<code>${esc(x[0])}</code>: ${x[1]}`).join('<br>') } }
    return { ask: 'Which of these does MySQL refuse?', tables: [t], opts: texts(r, b[0], shuffle(r, good)).map((o) => ({ ...o, text: `<code>${o.text}</code>` })), why: b[1] }
  },
  tree(r, lv) {
    const n = 5 + lv * 3, ks = shuffle(r, Array.from({ length: 40 }, (_, i) => (i + 1) * 2)).slice(0, n), t = ks.reduce((x, k) => insert(x, k).t, make(3))
    let k = int(r, 1, 80); while (ks.includes(k)) k++
    const leaf = path(t, k).at(-1)!, lv0 = leaves(t)
    if (lv === 1 || r() < 0.5) { const nm = (x: typeof leaf) => `[${x.keys.join(' ')}]`; return { ask: `A new key, ${k}, arrives. Which leaf does it go to?`, tree: t, opts: texts(r, nm(leaf), shuffle(r, lv0.filter((x) => x !== leaf)).map(nm)), why: `Start at the root. At each page go left of the first signpost bigger than ${k}. That ends at ${nm(leaf)}.` } }
    const after = insert(t, k), grew = height(after.t) > height(t), split = leaves(after.t).length > lv0.length, right = grew ? 'A split that makes the tree taller' : split ? 'The leaf splits, same height' : 'It fits, nothing splits'
    return { ask: `Each page holds at most 3 keys. What happens when ${k} is inserted?`, tree: t, opts: ['It fits, nothing splits', 'The leaf splits, same height', 'A split that makes the tree taller'].map((x) => ({ text: x, right: x === right })), why: after.notes.join(' ') }
  },
  index(r, lv) {
    const ix = lv === 1 ? ['city'] : lv === 2 ? ['city', 'age'] : ['city', 'age', 'pay']
    const db = new Database('p'), s = db.session()
    s.run(`CREATE TABLE users (id INT PRIMARY KEY, city VARCHAR(20), age INT, pay INT, note VARCHAR(20), INDEX ix (${ix.join(', ')}))`)
    s.run('INSERT INTO users VALUES ' + Array.from({ length: 300 }, (_, i) => `(${i + 1},'c${i % 60}',${(i * 7) % 90},${(i * 13) % 500},'n${i}')`).join(','))
    const all = ["city = 'c5'", "city LIKE 'c5%'", "city LIKE '%5'", "UPPER(city) = 'C5'", 'age = 30', "city = 'c5' AND age = 30", "age = 30 AND city = 'c5'", 'pay = 40', "city = 'c5' OR pay = 40", 'age = 30 AND pay = 40', "city = 'c5' AND pay = 40", "note = 'n5'", 'age + 1 = 31']
    const res = all.map((w) => ({ w, use: s.explain(`SELECT * FROM users WHERE ${w}`)?.[0]?.key === 'ix' })), yes = shuffle(r, res.filter((x) => x.use)), no = shuffle(r, res.filter((x) => !x.use && x.w !== "city LIKE 'c5%'"))
    const flip = r() < 0.4
    const it = (flip ? no : yes)[0]!.w, first = `<code>${ix[0]}</code>`
    const reason = !flip ? `This one pins down ${first}, the first column of the index, so the search can walk straight down. The order in which you write AND conditions does not matter.`
      : / OR /.test(it) ? `With OR, rows that match only the other side must be found too, and the index on ${first} says nothing about them.`
      : /'%/.test(it) ? 'The pattern starts with %. The index is sorted by first letters, and those are exactly what is missing.'
      : /UPPER|\+/.test(it) ? 'The column is wrapped in a calculation. The index is sorted by the plain column, not by the result.'
      : `It says nothing about ${first}, and the index is sorted by that first. It would be like looking up a phone book by first name.`
    return { ask: `There is one index, on <code>(${ix.join(', ')})</code>. Which condition ${flip ? '<b>cannot</b> use it' : 'can use it'}?`, opts: texts(r, it, (flip ? yes : no).map((x) => x.w)).map((o) => ({ ...o, text: `<code>WHERE ${o.text}</code>` })), why: reason }
  },
  window(r, lv) {
    const pay = Array.from({ length: 4 + Math.min(lv, 2) }, () => int(r, 2, 6) * 10), t: TableView = { name: 'staff', cols: ['name', 'pay'], rows: pay.map((p, i) => [NAMES[i]!, String(p)]) }
    const f = lv === 1 ? pick(r, ['ROW_NUMBER() OVER (ORDER BY pay DESC, name)', 'RANK() OVER (ORDER BY pay DESC)']) : pick(r, ['RANK() OVER (ORDER BY pay DESC)', 'DENSE_RANK() OVER (ORDER BY pay DESC)', 'SUM(pay) OVER (ORDER BY name)', 'LAG(pay) OVER (ORDER BY name)', 'pay - MIN(pay) OVER ()'])
    const q = `SELECT name, ${f} AS x FROM staff ORDER BY name`, rows = sql([t], q).rows, who = pick(r, rows.slice(1)), v = who[1]
    return { ask: `What is x for ${who[0]}?`, tables: [t], code: q, lang: 'sql', opts: v === null ? texts(r, 'NULL', ['0', '10', '1']) : numbers(r, Number(v), rows.map((x) => Number(x[1] ?? 0)).concat(/SUM|LAG|MIN/.test(f) ? [Number(v) + 10, Number(v) + 20] : [Number(v) + 1])), why: `All of them: ${rows.map((x) => `${x[0]} ${x[1] ?? 'NULL'}`).join(', ')}.${/RANK/.test(f) ? ' RANK leaves a gap after a tie; DENSE_RANK does not.' : ''}` }
  },
  closure(r, lv) {
    const A = 'ABCDEF'.slice(0, 4 + Math.min(2, lv)).split(''), f: Fd[] = Array.from({ length: 2 + lv }, () => { const s = shuffle(r, A), k = r() < 0.35 ? 2 : 1; return { l: s.slice(0, k).sort(), r: s.slice(k, k + 1) } })
    const facts = f.map((x) => `${x.l.join('')} → ${x.r.join('')}`)
    if (lv < 3) { const s = [pick(r, f).l[0]!], c = closure(s, f).set.sort().join(''); const w = Array.from({ length: 8 }, () => [...new Set([...s, ...shuffle(r, A).slice(0, int(r, 1, A.length - 1))])].sort().join('')); return { ask: `Which attributes follow from ${s}? That is the closure ${s}⁺.`, facts, opts: texts(r, c, w), why: `Start with ${s} and use every rule whose left side you already have. ${closure(s, f).steps.map((x) => `${x.fd.l.join('')} gives ${x.added.join('')}`).join(', then ') || 'No rule applies, so nothing is added'}.` } }
    const ks = keys(A, f).map((k) => k.join('')), right = ks[0]!, wrong = shuffle(r, A.flatMap((x, i) => [x, ...A.slice(i + 1).map((y) => x + y)])).filter((x) => !ks.includes(x))
    return { ask: `R(${A.join(', ')}). Which of these is a candidate key?`, facts, opts: texts(r, right, wrong), why: `${right}⁺ is every attribute, and no part of ${right} can do it alone. All the candidate keys: ${ks.join(', ')}.` }
  },
  serial(r, lv) {
    const n = 2 + (lv > 2 ? 1 : 0), items = ['x', 'y'], todo = Array.from({ length: n }, (_, t) => Array.from({ length: lv === 1 ? 2 : int(r, 2, 3) }, () => `${pick(r, ['r', 'w'])}${t + 1}(${pick(r, items)})`)), out: string[] = []
    while (todo.some((x) => x.length)) { const t = pick(r, todo.filter((x) => x.length)); out.push(t.shift()!) }
    const s = out.join('  '), a = analyse(parse(s)), right = a.cycle ? 'No, there is a cycle' : 'Yes'
    return { ask: 'Is this schedule conflict serialisable?', facts: [s], opts: ['Yes', 'No, there is a cycle'].map((t) => ({ text: t, right: t === right })), why: `${a.edges.length ? a.edges.map((e) => `T${e.from} before T${e.to}, because ${e.why}`).join('. ') : 'No two steps conflict'}. ${a.cycle ? 'The arrows go in a circle, so no one-by-one order fits.' : `So it equals ${a.order!.map((t) => 'T' + t).join(', then ')}.`}` }
  },
  match(r, lv) {
    const docs = Array.from({ length: 4 + lv }, (_, i) => { const d: Record<string, unknown> = { _id: i + 1 }; if (r() < 0.82) d.n = r() < 0.12 && lv > 1 ? null : int(r, 1, 9); d.tags = shuffle(r, ['a', 'b', 'c']).slice(0, int(r, 0, 2)); if (lv > 2) d.marks = Array.from({ length: 2 }, () => int(r, 1, 9)); return d })
    const f = lv === 1 ? pick(r, ['{ n: { $gt: 4 } }', "{ tags: 'a' }", '{ n: { $lte: 5 } }', "{ tags: { $in: ['a', 'b'] } }"]) : lv === 2 ? pick(r, ['{ n: null }', '{ n: { $ne: 5 } }', '{ n: { $exists: true } }', "{ tags: { $all: ['a', 'b'] } }", "{ tags: { $ne: 'a' }, n: { $gt: 2 } }"]) : pick(r, ['{ marks: { $gt: 6, $lt: 4 } }', '{ marks: { $elemMatch: { $gt: 3, $lt: 7 } } }', '{ marks: { $gt: 3, $lt: 7 } }', "{ $or: [{ n: { $exists: false } }, { tags: 'b' }] }"])
    const sh = new Shell(new MongoDb('p')); sh.run(`db.c.insertMany(${JSON.stringify(docs)})`)
    const x = sh.run(`db.c.find(${f})`)[0]!, n = x.k === 'docs' ? x.docs.length : 0
    return { ask: 'How many documents match?', docs: docs.map((d) => mshow(d)), code: `db.c.find(${f})`, lang: 'js', opts: numbers(r, n, [n + 1, n - 1, docs.length - n]), why: `${x.k === 'docs' && x.docs.length ? `These match: ${x.docs.map((d) => '_id ' + d._id).join(', ')}.` : 'None match.'} ${/marks/.test(f) ? 'Without $elemMatch, different elements may satisfy different conditions. With it, one element must satisfy them all.' : /null|exists|ne/.test(f) ? 'A missing field counts as null, and $ne is true when the field is missing. $exists asks only whether the field is there.' : 'For an array, one matching element is enough.'}` }
  },
  pipe(r, lv) {
    const docs = Array.from({ length: 4 + lv }, (_, i) => ({ _id: i + 1, city: pick(r, ['P', 'K', 'M']), qty: int(r, 1, 6), tags: shuffle(r, ['x', 'y', 'z']).slice(0, int(r, 0, 3)) }))
    const q = int(r, 2, 4)
    const p = lv === 1 ? pick(r, [`[{ $match: { qty: { $gt: ${q} } } }, { $group: { _id: '$city' } }]`, `[{ $unwind: '$tags' }]`]) : lv === 2 ? pick(r, [`[{ $match: { qty: { $gte: ${q} } } }, { $unwind: '$tags' }]`, `[{ $unwind: '$tags' }, { $group: { _id: '$tags' } }]`, `[{ $group: { _id: '$city', n: { $sum: 1 } } }, { $match: { n: { $gte: 2 } } }]`]) : pick(r, [`[{ $unwind: '$tags' }, { $group: { _id: { c: '$city', t: '$tags' } } }]`, `[{ $match: { qty: { $gt: ${q - 1} } } }, { $unwind: '$tags' }, { $group: { _id: '$city', n: { $sum: 1 } } }, { $match: { n: { $gt: 1 } } }]`])
    const sh = new Shell(new MongoDb('p')); sh.run(`db.c.insertMany(${JSON.stringify(docs)})`)
    const code = `db.c.aggregate(${p})`, tr = sh.trace(code)!, n = tr.at(-1)!.count
    return { ask: 'How many documents come out of the last stage?', docs: docs.map((d) => mshow(d)), code, lang: 'js', opts: numbers(r, n, tr.map((x) => x.count)), why: `${tr.slice(1).map((x) => `After ${x.stage}: ${x.count}`).join('. ')}. $unwind makes one document per element and drops documents whose array is empty.` }
  },
}
export function makePuzzle(kind: Kind, lv: number, seed: number): Puzzle { const r = rng(seed); return { kind, lv, ...MAKE[kind](r, Math.min(3, Math.max(1, lv))) } }
