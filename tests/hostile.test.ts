// Learners type anything. Nothing may freeze the page, escape the lab or break the app.
import { expect, test } from 'vitest'
import { openWorld, type WorldName } from '@/content/worlds'
import { openMongo, type MongoWorldName } from '@/content/mongo-worlds'
import { tooSlow } from '@/engine/regex'

const SQL: [WorldName, string][] = [
  ['rides', 'SELECT COUNT(*) FROM rides a JOIN rides b JOIN rides c'], ['rides', 'SELECT * FROM rides a, rides b ORDER BY a.fare * b.fare DESC'],
  ['empty', 'WITH RECURSIVE n AS (SELECT 1 i UNION ALL SELECT i+1 FROM n) SELECT * FROM n'], ['empty', "WITH RECURSIVE n AS (SELECT 'a' i UNION ALL SELECT CONCAT(i,i) FROM n) SELECT * FROM n"],
  ['empty', "SELECT REPEAT('a', 2000000000), LPAD('a', 2000000000, 'b'), SPACE(4000000000)"], ['empty', "SELECT 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa!' REGEXP '^(a+)+$'"], ['empty', `SELECT REPEAT('a',60) LIKE '${'%a'.repeat(30)}%b'`],
  ['empty', 'DELIMITER //\nCREATE PROCEDURE p() BEGIN WHILE 1=1 DO SET @a = 1; END WHILE; END //\nDELIMITER ;\nCALL p();'], ['empty', 'DELIMITER //\nCREATE PROCEDURE p() BEGIN CALL p(); END //\nDELIMITER ;\nCALL p();'],
  ['empty', 'SELECT ' + '('.repeat(6000) + '1' + ')'.repeat(6000)], ['empty', "SELECT 'unclosed"], ['empty', '/* unclosed'], ['empty', ';;;'], ['empty', ''], ['empty', 'SELECT 1e400, POW(10, 400)'],
]
test('no MySQL statement can hang or crash the page', () => {
  for (const [w, q] of SQL) { const t = performance.now(); for (const s of [() => openWorld(w).session().run(q), () => openWorld(w).session().trace(q), () => openWorld(w).session().explain(q)]) expect(s, q.slice(0, 60)).not.toThrow(); expect(performance.now() - t, q.slice(0, 60)).toBeLessThan(12000) }
}, 120000)

const JS: [MongoWorldName, string][] = [
  ['blank', 'while (true) {}'], ['blank', 'for (let i = 0; ; i++) db.a.insertOne({ i })'], ['blank', 'const f = () => f(); f()'], ['blank', "'a'.repeat(1e9)"], ['blank', "let s = 'a'; for (let i = 0; i < 60; i++) s += s"], ['blank', 'Array.from({ length: 1e9 }, (_, i) => i)'],
  ['blank', "db.a.insertOne({ s: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa!' }); db.a.find({ s: /^(a+)+$/ })"], ['blank', "db.a.insertOne({ s: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa!' }); db.a.find({ s: { $regex: '^(a+)+$' } })"], ['blank', '[3,1,2].sort(() => { while(true){} })'],
  ['blank', '['.repeat(6000)], ['blank', '{'], ['blank', 'db.'], ['blank', '`${'], ['blank', 'const a = {}; a.a = a; db.x.insertOne(a)'],
]
test('no shell script can hang or crash the page', () => {
  for (const [w, q] of JS) { const t = performance.now(); for (const s of [() => openMongo(w).run(q), () => openMongo(w).trace(q), () => openMongo(w).explain(q)]) expect(s, q.slice(0, 60)).not.toThrow(); expect(performance.now() - t, q.slice(0, 60)).toBeLessThan(12000) }
}, 120000)

test('the shell cannot reach the page around it', () => {
  for (const q of ['window', 'globalThis', 'document', 'fetch', 'localStorage', 'Function', 'eval', "''.constructor.constructor('return 1')()", '(() => 1).constructor("return this")()', '[].constructor.constructor("return this")()', '({}).__proto__.polluted = 1', "Object.assign(Object.getPrototypeOf({}), { polluted: 9 })", "db.a.insertOne({ x: 1 }); db.a.updateOne({}, { $set: { '__proto__.polluted': 2, 'constructor.prototype.polluted': 3 } })", "JSON.parse('{\"__proto__\": {\"polluted\": 5}}')"]) {
    const r = openMongo('blank').run(q).at(-1)
    if (/^(window|globalThis|document|fetch|localStorage|Function|eval)$/.test(q)) expect(r?.k, q).toBe('err')
    expect(JSON.stringify(r ?? null), q).not.toMatch(/\[object (Window|global)/)
    expect(({} as Record<string, unknown>).polluted, q).toBeUndefined()
  }
})

test('patterns that could take for ever are recognised, and ordinary ones are not', () => {
  for (const p of ['(a+)+', '(a*)*b', '((ab)+c)*', '(\\w+\\s?)+$', '(a|b+){2,}']) expect(tooSlow(p), p).toBe(true)
  for (const p of ['^Koc', '^[A-Z][a-z]+$', '(ab)+', '^(\\d{3})-(\\d{4})$', '[(+]+', '\\(a+\\)+', '^\\w+@\\w+\\.(com|in)$', '(foo|bar)?baz+']) expect(tooSlow(p), p).toBe(false)
})
