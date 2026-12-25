// After `vite build`: one HTML file per page, each with its own title, description and readable text, so that search
// engines, link previews and people without JavaScript get the real content. Also the sitemap, the 404 page, the
// content security policy and the offline copy.
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { readCourse, readLesson, readProblems, readProjects } from './course-meta.mjs'

const DIST = 'dist', BASE = process.env.BASE_PATH ?? '/', SITE = (process.env.SITE_URL ?? 'https://pankqx.github.io') + BASE
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const plain = (s) => String(s).replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\*\*|`/g, '')
const short = (s, n = 155) => { const t = plain(s).replace(/\s+/g, ' ').trim(); return t.length <= n ? t : t.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' }
const shell = readFileSync(join(DIST, 'index.html'), 'utf8')
const inline = [...shell.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`)
const CSP = `default-src 'self'; script-src 'self' ${inline.join(' ')}; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; base-uri 'self'; form-action 'none'`

const course = readCourse(), problems = readProblems(), projects = readProjects()
const steps = course.reduce((n, l) => n + l.steps.length, 0), pages = []
const a = (to, t) => `<a href="${BASE}${to}">${t}</a>`
const nav = `<p>${[['', 'Baori'], ['map', 'The well'], ['lab', 'Lab'], ['dip', 'Daily dip'], ['practice', 'Practice'], ['tools', 'Simulators'], ['projects', 'Projects'], ['phrasebook', 'Phrasebook'], ['about', 'About']].map(([to, t]) => a(to, t)).join(' ')}</p>`
const block = (b) => b.k === 'md' ? b.html : b.k === 'run' || b.k === 'code' ? `<pre><code>${esc(b.code)}</code></pre>` : b.k === 'recall' ? `<h3>${b.q}</h3><p>${b.a}</p>` : b.k === 'task' ? `<h3>Your turn</h3>${b.goal ?? ''}` : ['note', 'trap', 'real'].includes(b.k) ? `<blockquote>${b.html ?? ''}</blockquote>` : ''
const page = (path, title, about, body, extra) => pages.push({ path, title, about: short(about), body, extra })

const LINE = 'Baori: learn MySQL and MongoDB, all the way down'
const ABOUT = `Learn MySQL, MongoDB and how databases work inside, by running them in your browser. ${steps} steps from your first table to storage engines. Free, no sign-up.`
page('', LINE, ABOUT, `<h1>Databases, all the way down</h1><p>${ABOUT}</p><ol>${course.map((l) => `<li>${a('map', esc(l.title))}: ${esc(l.about)}</li>`).join('')}</ol>`, {
  '@context': 'https://schema.org', '@type': 'Course', name: 'Baori: MySQL, MongoDB and database internals', description: ABOUT, url: SITE, inLanguage: 'en', isAccessibleForFree: true, provider: { '@type': 'Organization', name: 'Baori', url: SITE },
  hasCourseInstance: { '@type': 'CourseInstance', courseMode: 'online', courseWorkload: `PT${Math.round(course.flatMap((l) => l.steps).reduce((n, s) => n + s.minutes, 0) / 60)}H` }, offers: { '@type': 'Offer', price: 0, priceCurrency: 'INR', category: 'Free' },
})
page('map', 'The well: all 13 levels', `The full course map: ${course.map((l) => l.title).join(', ')}.`, `<h1>The well</h1>${course.map((l) => `<h2>${l.n}. ${esc(l.title)}</h2><p>${esc(l.about)}</p><ul>${l.steps.map((s) => `<li>${a(`step/${l.slug}/${s.slug}`, esc(s.title))}</li>`).join('')}</ul>`).join('')}`)
for (const l of course) for (const [i, s] of l.steps.entries()) {
  const full = readLesson(readFileSync(join('content', s.path), 'utf8'), s.path), next = l.steps[i + 1]
  page(`step/${l.slug}/${s.slug}`, s.title, `${s.blurb || ''} ${plain(full.blocks.find((b) => b.k === 'md')?.html ?? '')}`, `<h1>${esc(s.title)}</h1><p>${esc(s.blurb ?? '')}</p>${full.blocks.map(block).join('\n')}${next ? `<p>Next: ${a(`step/${l.slug}/${next.slug}`, esc(next.title))}</p>` : ''}`,
    { '@context': 'https://schema.org', '@type': 'LearningResource', name: plain(s.title), learningResourceType: 'lesson', timeRequired: `PT${s.minutes}M`, isAccessibleForFree: true, inLanguage: 'en', isPartOf: { '@type': 'Course', name: 'Baori', url: SITE } })
}
page('lab', 'Lab: MySQL and MongoDB in your browser', 'An online SQL and MongoDB editor with sample data. Run queries, watch them step by step, and see the plan. Nothing to install.', '<h1>Lab</h1><p>Run MySQL and MongoDB queries on sample data, watch each stage, and read the plan.</p>')
page('dip', 'Daily dip: five minutes for your memory', 'A short daily session: recall what you learned just before you forget it, and solve database puzzles in your head.', '<h1>Daily dip</h1><p>Recall questions at the right moment, and new puzzles each day.</p>')
page('practice', `Practice: ${problems.length} SQL and MongoDB problems`, `${problems.length} practice problems with hints, checked by running your query on data you have not seen.`, `<h1>Practice</h1><ul>${problems.map((p) => `<li>${a(`practice/${p.id}`, esc(p.title))} (${p.level})</li>`).join('')}</ul>`)
for (const p of problems) page(`practice/${p.id}`, `${p.title}: ${p.db === 'mongo' ? 'MongoDB' : 'SQL'} practice`, p.goal ?? p.title, `<h1>${esc(p.title)}</h1>${p.goal ?? ''}`)
const TOOLS = [['btree', 'B+tree simulator', 'Insert keys, watch pages split, and see why finding one row in millions takes a handful of reads.'], ['sessions', 'Two database sessions', 'Two people on one database: block, deadlock, and test every isolation level.'], ['crash', 'Crash and recovery simulator', 'Pull the plug in the middle of a transaction and watch the write-ahead log put things right.'], ['schedule', 'Serializability checker', 'Type a schedule and see its conflicts, its precedence graph and whether it is serializable.'], ['normal', 'Normal form finder', 'Give functional dependencies, get candidate keys, the normal form and a decomposition.'], ['buffer', 'Buffer pool simulator', 'See LRU keep the right pages in memory, and a full scan ruin it.'], ['shard', 'Shard key simulator', 'Compare range and hash sharding, and find the hot shard.'], ['election', 'Replica set election', 'Kill the primary and see which writes survive.']]
page('tools', 'Database simulators', 'Eight interactive simulators: B+trees, transactions, crash recovery, normal forms, buffer pool, sharding and elections.', `<h1>Simulators</h1><ul>${TOOLS.map(([n, t, d]) => `<li>${a('tools/' + n, t)}: ${d}</li>`).join('')}</ul>`)
for (const [n, t, d] of TOOLS) page('tools/' + n, t, d, `<h1>${t}</h1><p>${d}</p>`)
page('projects', 'Projects', 'Build real things: a hostel mess ledger, seat booking that never sells twice, cricket analytics, and a food delivery backend.', `<h1>Projects</h1><ul>${projects.map((p) => `<li>${a('projects/' + p.slug, esc(p.title))}: ${esc(p.blurb)}</li>`).join('')}</ul>`)
for (const p of projects) page('projects/' + p.slug, p.title, p.blurb, `<h1>${esc(p.title)}</h1><p>${esc(p.blurb)}</p>${readLesson(readFileSync(join('content', p.path), 'utf8'), p.path).blocks.map(block).join('\n')}`)
page('phrasebook', 'Phrasebook: SQL and MongoDB side by side', 'The same thought in MySQL and in MongoDB, side by side: find, join, group, update, index and transactions.', '<h1>Phrasebook</h1><p>The same thought in MySQL and in MongoDB.</p>')
page('you', 'You', 'Your progress, kept on this device only.', '<h1>You</h1><p>Your progress is kept on this device.</p>')
page('about', 'About', 'What Baori is, how it checks your answers, and how it was tested against real MySQL 8.4 and MongoDB 7.', '<h1>About Baori</h1>')
page('privacy', 'Privacy', 'No accounts, no ads, no tracking. Your progress stays in your browser.', '<h1>Privacy</h1><p>No accounts, no ads, no tracking. Your progress stays in your browser.</p>')

const html = ({ path, title, about, body, extra }, robots) => {
  const full = path === '' ? title : `${title} | Baori`, url = SITE + path
  const head = `<title>${esc(full)}</title>\n    <meta name="description" content="${esc(about)}" />\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />\n    <meta name="referrer" content="strict-origin-when-cross-origin" />${robots ? `\n    <meta name="robots" content="${robots}" />` : `\n    <link rel="canonical" href="${url}" />\n    <meta property="og:type" content="website" />\n    <meta property="og:site_name" content="Baori" />\n    <meta property="og:title" content="${esc(title)}" />\n    <meta property="og:description" content="${esc(about)}" />\n    <meta property="og:url" content="${url}" />\n    <meta property="og:image" content="${SITE}share.png" />\n    <meta property="og:image:width" content="1200" />\n    <meta property="og:image:height" content="630" />\n    <meta property="og:image:alt" content="A stepwell of rose stone going down to turquoise water" />\n    <meta name="twitter:card" content="summary_large_image" />`}${extra ? `\n    <script type="application/ld+json">${JSON.stringify(extra).replace(/</g, '\\u003c')}</script>` : ''}`
  return shell.replace(/<title>[\s\S]*?<\/title>/, () => head).replace(/\n\s*<meta name="description"[^>]*>(?=\n\s*<meta name="theme-color")/, '').replace('<div id="root"></div>', () => `<div id="root"><div class="static"><p>Baori needs JavaScript to run databases in your browser. You can read the text of this page without it.</p>${nav}${body}</div></div>`)
}
const write = (f, s) => { mkdirSync(dirname(join(DIST, f)), { recursive: true }); writeFileSync(join(DIST, f), s) }
for (const p of pages) write(p.path === '' ? 'index.html' : `${p.path}.html`, html(p, p.path === 'you' ? 'noindex' : undefined))
write('404.html', html({ path: '404', title: 'No such step', about: 'This page does not exist.', body: '<h1>No such step</h1><p>This page does not exist. Go to the course map.</p>' }, 'noindex'))
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.filter((p) => p.path !== 'you').map((p) => `<url><loc>${SITE}${p.path}</loc></url>`).join('\n')}\n</urlset>\n`)
write('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${SITE}sitemap.xml\n`)

const assets = readdirSync(join(DIST, 'assets')).filter((f) => !/latin-ext|vietnamese|\.map$/.test(f)).map((f) => `${BASE}assets/${f}`), files = [BASE, ...assets, `${BASE}icon.svg`, `${BASE}manifest.webmanifest`]
const version = createHash('sha256').update(files.join() + html(pages[0])).digest('hex').slice(0, 12)
write('sw.js', readFileSync('scripts/sw.js', 'utf8').replace('VERSION', version).replace("'BASE'", JSON.stringify(BASE)).replace('FILES = []', `FILES = ${JSON.stringify(files)}`))
for (const p of pages) if (!p.about || p.about.length < 20) throw new Error(`${p.path || '/'}: needs a description`)
const seen = new Map(); for (const p of pages) { if (seen.has(p.title)) console.warn(`two pages are called "${p.title}": ${seen.get(p.title)} and ${p.path}`); seen.set(p.title, p.path) }
console.log(`${pages.length} pages written for ${SITE}`)
