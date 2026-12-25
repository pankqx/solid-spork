// Reads the Markdown course at build time. Lessons reach the browser as ready-made blocks, so no Markdown
// library is shipped, and the map only needs a small summary.
import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { marked } from 'marked'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', 'content')
const html = (md) => marked.parse(md, { async: false, gfm: true }).trim()
const inline = (md) => marked.parseInline(md.trim(), { async: false })

export function frontMatter(text, file) {
  const m = /^---\n([\s\S]*?)\n---\n?/.exec(text)
  if (!m) throw new Error(`${file}: needs a front matter block between --- lines`)
  const meta = {}
  let key
  for (const line of m[1].split('\n')) {
    const kv = /^(\w+):\s?(.*)$/.exec(line)
    if (kv && !line.startsWith(' ')) { key = kv[1]; meta[key] = kv[2] === '|' ? '' : kv[2].trim() } else if (key) meta[key] += line.replace(/^ {2}/, '') + '\n'
  }
  return { meta, body: text.slice(m[0].length) }
}
/** Split a block into its parts at lines like "--- hint". */
function parts(body) {
  const out = [['', '']]
  for (const line of body.split('\n')) { const m = /^---\s*(\w*)\s*$/.exec(line); if (m) out.push([m[1], '']); else out.at(-1)[1] += line + '\n' }
  return out.map(([k, v]) => [k, v.replace(/^\n+|\s+$/g, '')])
}
const choices = (text) => {
  const lines = text.split('\n'), at = lines.findIndex((l) => l.startsWith('- '))
  const opts = lines.slice(at).filter((l) => l.startsWith('- ')).map((l) => { const m = /^- (.*?)(?:\s\*(rows|value|)?)?$/.exec(l); return { text: inline(m[1]), raw: m[1], right: / \*(rows|value)?$/.test(l), verify: m[2] || undefined } })
  return { q: lines.slice(0, at).join('\n').trim(), opts }
}
export function parseBlocks(body, file) {
  const out = []
  const re = /^```(\w+)([^\n]*)\n([\s\S]*?)^```[ \t]*$/gm
  let last = 0
  const md = (t) => { if (t.trim()) out.push({ k: 'md', html: html(t) }) }
  for (let m; (m = re.exec(body)); ) {
    const [all, kind, rest, inner] = m
    const words = rest.trim().split(/\s+/).filter(Boolean), code = inner.replace(/\s+$/, '')
    md(body.slice(last, m.index))
    last = m.index + all.length
    const fail = (why) => { throw new Error(`${file}: ${kind} block ${why}\n${code.slice(0, 160)}`) }
    if ((kind === 'sql' || kind === 'js') && words[0] === 'run') out.push({ k: 'run', lang: kind, code, error: words.includes('error') || undefined })
    else if (kind === 'sql' || kind === 'js' || kind === 'text' || kind === 'bash' || kind === 'json') out.push({ k: 'code', lang: kind, code })
    else if (kind === 'predict') { const p = parts(code), c = choices(p[2]?.[1] ?? ''); if (p.length < 4) fail('needs question, code, choices and why, split by ---'); if (c.opts.filter((o) => o.right).length !== 1) fail('needs exactly one right choice'); out.push({ k: 'predict', q: inline(p[0][1]), code: p[1][1], opts: c.opts.map(({ text, right, raw, verify }) => ({ text, right, raw, verify })), why: html(p[3][1]) }) }
    else if (kind === 'quiz') { const p = parts(code), c = choices(p[0][1]); if (c.opts.filter((o) => o.right).length !== 1) fail('needs exactly one right choice'); if (!p[1]) fail('needs a why after ---'); out.push({ k: 'quiz', q: html(c.q), opts: c.opts.map(({ text, right }) => ({ text, right })), why: html(p[1][1]) }) }
    else if (kind === 'task') {
      const p = parts(code), get = (n) => p.filter(([k]) => k === n).map(([, v]) => v)
      if (!get('answer').length) fail('needs --- answer')
      out.push({ k: 'task', id: words[0] ?? `t${out.filter((b) => b.k === 'task').length + 1}`, goal: html(p[0][1]), goalText: p[0][1], starter: get('starter')[0] ?? '', answer: get('answer')[0], hints: get('hint').map(html), must: get('must')[0]?.split('\n').filter(Boolean), ban: get('ban')[0]?.split('\n').filter(Boolean), also: get('also')[0], why: get('why')[0] && html(get('why')[0]) })
    }
    else if (kind === 'recall') { const p = parts(code); if (p.length !== 2) fail('needs a question, ---, and an answer'); out.push({ k: 'recall', q: inline(p[0][1]), a: html(p[1][1]) }) }
    else if (kind === 'sessions') out.push({ k: 'sessions', steps: code.split('\n').filter(Boolean).map((l) => { const s = /^([AB]):\s*(.*)$/.exec(l); if (!s) fail('lines must start with A: or B:'); return { who: s[1], sql: s[2] } }), level: words.join(' ').replace(/^level=/, '') || undefined })
    else if (kind === 'note' || kind === 'trap' || kind === 'real') out.push({ k: kind, html: html(code) })
    else if (kind === 'sim') out.push({ k: 'sim', name: words[0], opt: Object.fromEntries(words.slice(1).map((w) => w.split('='))), html: code ? html(code) : '' })
    else if (kind === 'figure') out.push({ k: 'figure', name: words[0], html: code ? inline(code) : '' })
    else fail('is not a known block type')
  }
  md(body.slice(last))
  return out
}
export function readLesson(text, file) {
  const { meta, body } = frontMatter(text, file)
  if (!meta.title) throw new Error(`${file}: needs a title`)
  const blocks = parseBlocks(body, file)
  return { title: meta.title, db: meta.db ?? 'mysql', world: meta.world ?? (meta.db === 'mongo' ? 'films' : 'college'), setup: meta.setup ?? '', minutes: Number(meta.minutes ?? 8), blurb: meta.blurb ?? '', blocks }
}
const slug = (f) => f.replace(/^\d+-/, '').replace(/\.md$/, '')
export function readCourse(root = ROOT) {
  const dir = join(root, 'course')
  if (!existsSync(dir)) return []
  return readdirSync(dir).filter((d) => /^\d\d-/.test(d)).sort().map((d) => {
    const { meta, body } = frontMatter(readFileSync(join(dir, d, 'level.md'), 'utf8'), `${d}/level.md`)
    const steps = readdirSync(join(dir, d)).filter((f) => /^\d\d-.*\.md$/.test(f)).sort().map((f) => {
      const l = readLesson(readFileSync(join(dir, d, f), 'utf8'), `${d}/${f}`)
      return { slug: slug(f), path: `course/${d}/${f}`, title: l.title, db: l.db, minutes: l.minutes, blurb: l.blurb, tasks: l.blocks.filter((b) => b.k === 'task').length, recall: l.blocks.filter((b) => b.k === 'recall').map((b, i) => ({ id: `${slug(d)}/${slug(f)}#${i}`, q: b.q, a: b.a })) }
    })
    return { n: Number(d.slice(0, 2)), slug: slug(d), title: meta.title, about: body.trim(), db: meta.db ?? 'mysql', steps }
  })
}
const readDir = (name) => { const dir = join(ROOT, name); return existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.md')).sort().map((f) => ({ f, text: readFileSync(join(dir, f), 'utf8') })) : [] }
/** Practice problems: one file per topic, with "## Title | easy | world" headings, each holding one task block. */
export function readProblems() {
  return readDir('problems').flatMap(({ f, text }) => {
    const { meta, body } = frontMatter(text, f)
    return body.split(/^## /m).slice(1).map((s) => {
      const nl = s.indexOf('\n'), [title, level, world] = s.slice(0, nl).split('|').map((x) => x.trim())
      const task = parseBlocks(s.slice(nl + 1), `${f}: ${title}`).find((b) => b.k === 'task')
      if (!task) throw new Error(`${f}: ${title} has no task`)
      return { ...task, id: title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''), title, level, world, db: meta.db, topic: meta.title }
    })
  })
}
export function readProjects() { return readDir('projects').map(({ f, text }) => ({ slug: slug(f), path: `projects/${f}`, ...(({ blocks, ...r }) => ({ ...r, tasks: blocks.filter((b) => b.k === 'task').length }))(readLesson(text, f)) })) }
export function readDeck() { return readDir('interview').flatMap(({ f, text }) => { const { meta, body } = frontMatter(text, f); return parseBlocks(body, f).filter((b) => b.k === 'recall').map((b, i) => ({ id: `iv:${slug(f)}#${i}`, topic: meta.title, q: b.q, a: b.a })) }) }

const VIRTUAL = {
  'virtual:course': () => readCourse().map((l) => ({ ...l, steps: l.steps.map(({ recall, ...s }) => ({ ...s, cards: recall.map((r) => r.id) })) })),
  'virtual:cards': () => Object.fromEntries([...readCourse().flatMap((l) => l.steps.flatMap((s) => s.recall.map((r) => [r.id, { q: r.q, a: r.a, from: `${l.slug}/${s.slug}`, title: s.title }]))), ...readDeck().map((c) => [c.id, { q: c.q, a: c.a, topic: c.topic }])]),
  'virtual:problems': readProblems,
  'virtual:projects': readProjects,
}
export function courseMeta() {
  return {
    name: 'baori-course',
    resolveId: (id) => (id in VIRTUAL ? '\0' + id : undefined),
    load(id) { const f = VIRTUAL[id.slice(1)]; if (id.startsWith('\0virtual:') && f) return `export default ${JSON.stringify(f())}` },
    transform(code, id) { if (id.endsWith('.md') && id.includes('/content/')) return { code: `export default ${JSON.stringify(readLesson(readFileSync(id, 'utf8'), id.split('/content/')[1]))}`, map: null } },
    handleHotUpdate({ file, server }) { if (file.endsWith('.md')) { for (const v of Object.keys(VIRTUAL)) { const m = server.moduleGraph.getModuleById('\0' + v); if (m) server.moduleGraph.invalidateModule(m) } server.ws.send({ type: 'full-reload' }) } },
  }
}
