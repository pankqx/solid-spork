// Turns MySQL text into a tree. Hand-written so that errors can point at the exact word, the way MySQL does.
import { SqlError } from './values'

export interface Tok { t: 'id' | 'qid' | 'num' | 'str' | 'op' | 'var' | 'end'; v: string; at: number; end: number }
export type Expr =
  | { k: 'lit'; v: string | number | null; dec?: string; raw: string }
  | { k: 'col'; t?: string; c: string; raw: string }
  | { k: 'star'; t?: string; raw: string }
  | { k: 'var'; v: string; raw: string }
  | { k: 'un'; op: string; e: Expr; raw: string }
  | { k: 'bin'; op: string; a: Expr; b: Expr; raw: string }
  | { k: 'fn'; f: string; args: Expr[]; distinct?: boolean; order?: Order[]; sep?: string; over?: Win | string; unit?: string; raw: string }
  | { k: 'case'; on?: Expr; when: [Expr, Expr][]; else?: Expr; raw: string }
  | { k: 'in'; e: Expr; list?: Expr[]; q?: Query; not: boolean; raw: string }
  | { k: 'between'; e: Expr; lo: Expr; hi: Expr; not: boolean; raw: string }
  | { k: 'like'; e: Expr; p: Expr; not: boolean; esc?: string; re?: boolean; raw: string }
  | { k: 'is'; e: Expr; what: 'NULL' | 'TRUE' | 'FALSE' | 'UNKNOWN'; not: boolean; raw: string }
  | { k: 'sub'; q: Query; raw: string }
  | { k: 'exists'; q: Query; raw: string }
  | { k: 'quant'; op: string; e: Expr; all: boolean; q: Query; raw: string }
  | { k: 'cast'; e: Expr; ty: Type; raw: string }
  | { k: 'interval'; e: Expr; unit: string; raw: string }
  | { k: 'row'; items: Expr[]; raw: string }
export interface Order { e: Expr; desc: boolean }
export interface Win { ref?: string; part: Expr[]; order: Order[]; frame?: { unit: 'ROWS' | 'RANGE'; from: Bound; to: Bound } }
export interface Bound { k: 'up' | 'uf' | 'cur' | 'p' | 'f'; n?: number }
export interface Type { name: string; a?: number; b?: number; vals?: string[]; unsigned?: boolean }
export interface Item { e: Expr; as?: string; raw: string }
export type From =
  | { k: 'table'; name: string; as: string }
  | { k: 'derived'; q: Query; as: string; cols?: string[] }
export interface Join { type: 'INNER' | 'LEFT' | 'RIGHT' | 'CROSS'; src: From; on?: Expr; using?: string[]; natural?: boolean }
export interface Select {
  k: 'select'; distinct: boolean; items: Item[]; from?: From; joins: Join[]; where?: Expr; group: Expr[]; rollup?: boolean
  having?: Expr; windows: Record<string, Win>; order: Order[]; limit?: Expr; offset?: Expr; lock?: 'UPDATE' | 'SHARE'; skip?: 'NOWAIT' | 'SKIP'; into?: string[]
}
export interface SetOp { k: 'setop'; op: string; all: boolean; a: Query; b: Query; order: Order[]; limit?: Expr; offset?: Expr; into?: string[] }
export interface With { k: 'with'; recursive: boolean; ctes: { name: string; cols?: string[]; q: Query }[]; q: Query; into?: string[] }
export type Query = Select | SetOp | With
export interface ColDef { name: string; type: Type; notNull: boolean; def?: Expr; auto?: boolean; pk?: boolean; unique?: boolean; check?: { name?: string; e: Expr }; ref?: Ref; gen?: Expr; comment?: string; onUpdate?: boolean }
export interface Ref { table: string; cols: string[]; onDelete: string; onUpdate: string }
export type Def =
  | { k: 'col'; col: ColDef }
  | { k: 'key'; type: 'PRIMARY' | 'UNIQUE' | 'INDEX'; name?: string; cols: string[] }
  | { k: 'fk'; name?: string; cols: string[]; ref: Ref }
  | { k: 'check'; name?: string; e: Expr }
export type Stmt = { raw: string } & (
  | { k: 'query'; q: Query }
  | { k: 'insert'; table: string; cols?: string[]; rows?: (Expr | 'DEFAULT')[][]; q?: Query; ignore: boolean; replace: boolean; dup?: [string, Expr][]; alias?: string }
  | { k: 'update'; q: Select; sets: [Expr & { k: 'col' }, Expr | 'DEFAULT'][] }
  | { k: 'delete'; q: Select; targets?: string[] }
  | { k: 'truncate'; table: string }
  | { k: 'createTable'; name: string; defs: Def[]; ifNot: boolean; like?: string; q?: Query }
  | { k: 'drop'; what: 'TABLE' | 'VIEW' | 'PROCEDURE' | 'FUNCTION' | 'TRIGGER' | 'DATABASE'; names: string[]; ifExists: boolean }
  | { k: 'alter'; table: string; ops: AlterOp[] }
  | { k: 'createIndex'; name: string; table: string; cols: string[]; unique: boolean }
  | { k: 'dropIndex'; name: string; table: string }
  | { k: 'createView'; name: string; cols?: string[]; q: Query; replace: boolean; text: string }
  | { k: 'createDb'; name: string; ifNot: boolean }
  | { k: 'use'; name: string }
  | { k: 'show'; what: string; name?: string; like?: string }
  | { k: 'describe'; table: string }
  | { k: 'explain'; s: Stmt; analyze: boolean; format?: string }
  | { k: 'begin'; readOnly?: boolean } | { k: 'commit' } | { k: 'rollback'; to?: string } | { k: 'savepoint'; name: string } | { k: 'release'; name: string }
  | { k: 'isolation'; level: string }
  | { k: 'set'; sets: [string, Expr][] }
  | { k: 'createProc'; fn: boolean; name: string; params: Param[]; returns?: Type; body: Stmt }
  | { k: 'createTrigger'; name: string; time: 'BEFORE' | 'AFTER'; event: 'INSERT' | 'UPDATE' | 'DELETE'; table: string; body: Stmt }
  | { k: 'call'; name: string; args: Expr[] }
  | { k: 'block'; label?: string; body: Stmt[] }
  | { k: 'declare'; names: string[]; type: Type; def?: Expr }
  | { k: 'cursor'; name: string; q: Query }
  | { k: 'handler'; action: 'CONTINUE' | 'EXIT'; on: string[]; body: Stmt }
  | { k: 'if'; arms: [Expr, Stmt[]][]; else?: Stmt[] }
  | { k: 'caseStmt'; on?: Expr; arms: [Expr, Stmt[]][]; else?: Stmt[] }
  | { k: 'while'; label?: string; cond: Expr; body: Stmt[] }
  | { k: 'repeat'; label?: string; cond: Expr; body: Stmt[] }
  | { k: 'loop'; label?: string; body: Stmt[] }
  | { k: 'leave'; label: string } | { k: 'iterate'; label: string }
  | { k: 'return'; e: Expr }
  | { k: 'open'; name: string } | { k: 'close'; name: string } | { k: 'fetch'; name: string; into: string[] }
  | { k: 'signal'; state: string; msg?: Expr }
  | { k: 'noop'; note?: string }
)
export type AlterOp =
  | { k: 'addCol'; col: ColDef; after?: string; first?: boolean } | { k: 'dropCol'; name: string }
  | { k: 'modify'; old: string; col: ColDef } | { k: 'renameCol'; old: string; name: string }
  | { k: 'add'; def: Def } | { k: 'dropKey'; name: string; what: 'INDEX' | 'PRIMARY' | 'FOREIGN' | 'CHECK' }
  | { k: 'rename'; name: string } | { k: 'default'; name: string; def?: Expr } | { k: 'renameKey'; old: string; name: string }
export interface Param { mode: 'IN' | 'OUT' | 'INOUT'; name: string; type: Type }

const OPS = ['->>', '<=>', '->', '<=', '>=', '<>', '!=', '||', '&&', ':=']
const RESERVED = new Set('ADD ALL ALTER AND AS ASC BETWEEN BY CASE CHECK CREATE CROSS DELETE DESC DISTINCT DROP ELSE EXCEPT EXISTS FALSE FOR FOREIGN FROM GROUP GROUPS HAVING IN INDEX INNER INSERT INTERSECT INTERVAL INTO IS JOIN KEY LEFT LIKE LIMIT NATURAL NOT NULL ON OR ORDER OUTER OVER PRIMARY RANGE RANK REFERENCES REGEXP RIGHT ROWS SELECT SET TABLE THEN TO TRUE UNION UNIQUE UPDATE USING VALUES WHEN WHERE WHILE WINDOW WITH LOOP REPEAT RETURN CALL IF DIV MOD XOR ROW_NUMBER DENSE_RANK LAG LEAD NTILE FIRST_VALUE LAST_VALUE NTH_VALUE PERCENT_RANK CUME_DIST SYSTEM READ WRITE LOCK TRIGGER PROCEDURE FUNCTION'.split(' '))
export const KEYWORDS = [...RESERVED, 'BEGIN', 'COMMIT', 'ROLLBACK', 'START', 'TRANSACTION', 'SHOW', 'TABLES', 'DESCRIBE', 'EXPLAIN', 'VIEW', 'AUTO_INCREMENT', 'DEFAULT', 'CONSTRAINT', 'CASCADE', 'RECURSIVE', 'PARTITION', 'OFFSET', 'END', 'DECLARE', 'SAVEPOINT', 'TRUNCATE', 'DATABASE', 'USE', 'IGNORE', 'DUPLICATE', 'REPLACE', 'COLUMN', 'MODIFY', 'RENAME', 'ENUM', 'INT', 'BIGINT', 'VARCHAR', 'CHAR', 'DECIMAL', 'DATE', 'DATETIME', 'TIMESTAMP', 'TEXT', 'BOOLEAN', 'JSON', 'DOUBLE', 'FLOAT', 'UNSIGNED', 'TINYINT', 'SMALLINT', 'TIME', 'YEAR', 'BEFORE', 'AFTER', 'EACH', 'ROW', 'NEW', 'OLD', 'SIGNAL', 'SQLSTATE', 'CURSOR', 'OPEN', 'FETCH', 'CLOSE', 'HANDLER', 'CONTINUE', 'EXIT', 'DO', 'LEAVE', 'ISOLATION', 'LEVEL', 'SHARE', 'ANALYZE', 'ROLLUP', 'SEPARATOR', 'PRECEDING', 'FOLLOWING', 'UNBOUNDED', 'CURRENT', 'ANY', 'SOME', 'GRANT', 'REVOKE']

export function syntaxError(src: string, at: number): SqlError {
  const near = src.slice(at, at + 80)
  const line = src.slice(0, at).split('\n').length
  return new SqlError(1064, '42000', `You have an error in your SQL syntax; check the manual that corresponds to your MySQL server version for the right syntax to use near '${near}' at line ${line}`)
}

export function lex(src: string): Tok[] {
  const out: Tok[] = []
  let i = 0
  const push = (t: Tok['t'], v: string, at: number) => out.push({ t, v, at, end: i })
  while (i < src.length) {
    const c = src[i]!, at = i
    if (/\s/.test(c)) { i++; continue }
    if (c === '#' || (c === '-' && src[i + 1] === '-' && /\s|^$/.test(src[i + 2] ?? ''))) { while (i < src.length && src[i] !== '\n') i++; continue }
    if (c === '/' && src[i + 1] === '*') { const e = src.indexOf('*/', i + 2); i = e < 0 ? src.length : e + 2; continue }
    if (c === "'" || c === '"') {
      let s = ''
      i++
      for (;;) {
        if (i >= src.length) throw syntaxError(src, at)
        if (src[i] === '\\') { const n = src[i + 1] ?? ''; s += ({ n: '\n', t: '\t', r: '\r', '0': '\0', '%': '\\%', _: '\\_' } as Record<string, string>)[n] ?? n; i += 2 }
        else if (src[i] === c) { if (src[i + 1] === c) { s += c; i += 2 } else { i++; break } }
        else s += src[i++]
      }
      push('str', s, at); continue
    }
    if (c === '`') { const e = src.indexOf('`', i + 1); if (e < 0) throw syntaxError(src, at); i = e + 1; push('qid', src.slice(at + 1, e), at); continue }
    const num = /^(\d+\.?\d*(e[+-]?\d+)?|\.\d+(e[+-]?\d+)?)/i.exec(src.slice(i, i + 60))
    if (num && !(c === '.' && out.at(-1)?.end === at && ['id', 'qid'].includes(out.at(-1)!.t))) { i += num[0].length; if (!/[a-z_]/i.test(src[i] ?? '')) { push('num', num[0], at); continue } i = at }
    if (c === '@') { const m = /^@@?[\w.$]+/.exec(src.slice(i)); if (!m) throw syntaxError(src, at); i += m[0].length; push('var', m[0], at); continue }
    const id = /^[\p{L}\p{N}_$]+/u.exec(src.slice(i))
    if (id) { i += id[0].length; push('id', id[0], at); continue }
    const op = OPS.find((o) => src.startsWith(o, i)) ?? c
    if (!'+-*/%()<>=!,.;|&^~:{}'.includes(op[0]!)) throw syntaxError(src, at)
    i += op.length
    push('op', op, at)
  }
  out.push({ t: 'end', v: '', at: src.length, end: src.length })
  return out
}

/** Split a script into statements, respecting DELIMITER lines and BEGIN ... END bodies. */
export function splitScript(src: string): string[] {
  if (!/^\s*delimiter\s/im.test(src)) return [src]
  const parts: string[] = []
  let delim = ';', buf = ''
  for (const line of src.split('\n')) {
    const m = /^\s*delimiter\s+(\S+)\s*$/i.exec(line)
    if (m) { if (buf.trim()) parts.push(buf); buf = ''; delim = m[1]!; continue }
    if (delim !== ';' && line.trimEnd().endsWith(delim)) { parts.push(buf + line.trimEnd().slice(0, -delim.length)); buf = ''; continue }
    buf += line + '\n'
    if (delim === ';') { parts.push(buf); buf = '' }
  }
  if (buf.trim()) parts.push(buf)
  // Lines collected under the normal delimiter belong together again.
  const out: string[] = []
  let run = ''
  for (const p of parts) { if (/\bbegin\b[\s\S]*\bend\b/i.test(p)) { if (run.trim()) out.push(run); run = ''; out.push(p) } else run += p }
  if (run.trim()) out.push(run)
  return out
}

export function parse(src: string): Stmt[] {
  try { return new Parser(src).script() } catch (e) { if (e instanceof RangeError) throw new SqlError(1064, '42000', "memory exhausted near '' at line 1"); throw e }
}
export function parseExpr(src: string): Expr { const p = new Parser(src); const e = p.expr(); p.done(); return e }

class Parser {
  toks: Tok[]
  i = 0
  constructor(public src: string) { this.toks = lex(src) }
  get tok(): Tok { return this.toks[this.i]! }
  fail(t = this.tok): never { throw syntaxError(this.src, t.at) }
  done() { if (this.tok.t !== 'end') this.fail() }
  is(...words: string[]) { return words.every((w, j) => { const t = this.toks[this.i + j]; return !!t && (t.t === 'id' || t.t === 'op') && t.v.toUpperCase() === w }) }
  eat(...words: string[]) { if (this.is(...words)) { this.i += words.length; return true } return false }
  need(...words: string[]) { for (const w of words) if (!this.eat(w)) this.fail() }
  oneOf(...words: string[]) { for (const w of words) if (this.eat(...w.split(' '))) return w; return undefined }
  name(): string {
    const t = this.tok
    if (t.t === 'qid' || (t.t === 'id' && !RESERVED.has(t.v.toUpperCase()))) { this.i++; return t.v }
    return this.fail()
  }
  /** A name after a dot can be any word. */
  anyName(): string { const t = this.tok; if (t.t === 'id' || t.t === 'qid') { this.i++; return t.v } return this.fail() }
  tableName(): string { const a = this.name(); if (this.eat('.')) return this.anyName(); return a }
  list<T>(f: () => T): T[] { const out = [f()]; while (this.eat(',')) out.push(f()); return out }
  parens<T>(f: () => T): T { this.need('('); const r = f(); this.need(')'); return r }
  int(): number { const t = this.tok; if (t.t !== 'num') this.fail(); this.i++; return Number(t.v) }
  str(): string { const t = this.tok; if (t.t !== 'str') this.fail(); this.i++; return t.v }
  raw(from: number) { return this.src.slice(this.toks[from]!.at, this.toks[this.i - 1]!.end) }

  script(): Stmt[] {
    const out: Stmt[] = []
    for (;;) {
      while (this.eat(';'));
      if ((this.tok.t as string) === 'end') return out
      try {
        const s = this.stmt()
        if (this.tok.t !== 'end' && !this.is(';')) this.fail()
        out.push(s)
      } catch (e) {
        // MySQL runs a script one statement at a time, so the statements before a typo still run.
        if (e instanceof SqlError) (e as SqlError & { before?: Stmt[] }).before = out
        throw e
      }
    }
  }
  stmt(): Stmt {
    const at = this.i
    const s = this.stmtBody() as Stmt
    s.raw = this.raw(at)
    return s
  }
  private stmtBody(): Omit<Stmt, 'raw'> & Record<string, unknown> {
    if (this.is('SELECT') || this.is('WITH') || this.is('(')) {
      const q = this.query()
      return { k: 'query', q }
    }
    if (this.is('INSERT') || this.is('REPLACE')) return this.insert()
    if (this.eat('UPDATE')) {
      const q = this.emptySelect()
      this.fromClause(q)
      this.need('SET')
      const sets = this.list(() => { const c = this.colRef(); if (!this.eat('=') && !this.eat(':=')) this.fail(); return [c, this.eat('DEFAULT') ? 'DEFAULT' : this.expr()] })
      this.tail(q)
      return { k: 'update', q, sets }
    }
    if (this.eat('DELETE')) {
      const q = this.emptySelect()
      let targets: string[] | undefined
      if (!this.eat('FROM')) { targets = this.list(() => this.name()); this.need('FROM') }
      this.fromClause(q)
      this.tail(q)
      return { k: 'delete', q, targets }
    }
    if (this.eat('TRUNCATE')) { this.eat('TABLE'); return { k: 'truncate', table: this.tableName() } }
    if (this.eat('CREATE')) return this.create()
    if (this.eat('DROP')) {
      if (this.eat('INDEX')) { const name = this.name(); this.need('ON'); return { k: 'dropIndex', name, table: this.tableName() } }
      const what = this.oneOf('TABLE', 'VIEW', 'PROCEDURE', 'FUNCTION', 'TRIGGER', 'DATABASE') ?? this.fail()
      const ifExists = this.eat('IF', 'EXISTS')
      const names = this.list(() => this.tableName())
      this.oneOf('CASCADE', 'RESTRICT')
      return { k: 'drop', what, names, ifExists }
    }
    if (this.eat('ALTER')) { this.need('TABLE'); return this.alter() }
    if (this.eat('USE')) return { k: 'use', name: this.name() }
    if (this.eat('SHOW')) return this.show()
    if (this.is('EXPLAIN') || this.is('DESCRIBE') || this.is('DESC')) {
      this.i++
      const analyze = this.eat('ANALYZE')
      let format: string | undefined
      if (this.eat('FORMAT')) { this.need('='); format = this.anyName().toUpperCase() }
      if (!analyze && !format && !this.is('SELECT') && !this.is('WITH') && !this.is('UPDATE') && !this.is('DELETE') && !this.is('INSERT') && !this.is('(')) return { k: 'describe', table: this.tableName() }
      return { k: 'explain', s: this.stmt(), analyze, format }
    }
    if (this.eat('START', 'TRANSACTION')) { const ro = this.eat('READ', 'ONLY'); this.eat('READ', 'WRITE'); this.eat('WITH', 'CONSISTENT', 'SNAPSHOT'); return { k: 'begin', readOnly: ro } }
    if (this.is('BEGIN') && (this.toks[this.i + 1]!.t === 'end' || this.toks[this.i + 1]!.v === ';' || /^work$/i.test(this.toks[this.i + 1]!.v))) { this.i++; this.eat('WORK'); return { k: 'begin' } }
    if (this.eat('COMMIT')) { this.eat('WORK'); return { k: 'commit' } }
    if (this.eat('ROLLBACK')) { this.eat('WORK'); if (this.eat('TO')) { this.eat('SAVEPOINT'); return { k: 'rollback', to: this.name() } } return { k: 'rollback' } }
    if (this.eat('SAVEPOINT')) return { k: 'savepoint', name: this.name() }
    if (this.eat('RELEASE', 'SAVEPOINT')) return { k: 'release', name: this.name() }
    if (this.eat('CALL')) { const name = this.tableName(); let args: Expr[] = []; if (this.eat('(')) { if (!this.is(')')) args = this.list(() => this.expr()); this.need(')') } return { k: 'call', name, args } }
    if (this.eat('SET')) {
      const scope = this.oneOf('SESSION', 'GLOBAL')
      if (this.eat('TRANSACTION')) { this.need('ISOLATION', 'LEVEL'); const level = this.oneOf('READ UNCOMMITTED', 'READ COMMITTED', 'REPEATABLE READ', 'SERIALIZABLE') ?? this.fail(); return { k: 'isolation', level, scope } }
      const sets = this.list(() => {
        const t = this.tok
        let n = t.t === 'var' ? (this.i++, t.v) : this.anyName()
        if (this.eat('.')) n += '.' + this.anyName()
        if (!this.eat('=') && !this.eat(':=')) this.fail()
        if (this.is('ON') || this.is('OFF')) return [n, { k: 'lit', v: this.anyName().toUpperCase() === 'ON' ? 1 : 0, raw: '' }]
        return [n, this.expr()]
      })
      return { k: 'set', sets }
    }
    if (this.is('GRANT') || this.is('REVOKE') || this.is('FLUSH') || this.is('ANALYZE') || this.is('LOCK') || this.is('UNLOCK') || this.is('OPTIMIZE')) {
      const note = this.tok.v.toUpperCase()
      while (this.tok.t !== 'end' && !this.is(';')) this.i++
      return { k: 'noop', note }
    }
    return this.fail()
  }

  /** Statements that are only legal inside a stored program, plus everything a normal statement can be. */
  progStmt(): Stmt {
    const at = this.i
    let label: string | undefined
    if (this.tok.t === 'id' && this.toks[this.i + 1]?.v === ':') { label = this.name(); this.i++ }
    let s: Record<string, unknown> | undefined
    const until = (...ends: string[]) => { const b: Stmt[] = []; while (!ends.some((e) => this.is(e))) { if (this.tok.t === 'end') this.fail(); b.push(this.progStmt()); this.need(';') } return b }
    const endLabel = () => { if (label && this.tok.t === 'id' && this.tok.v.toLowerCase() === label.toLowerCase()) this.i++ }
    if (this.eat('BEGIN')) { const body = until('END'); this.need('END'); endLabel(); s = { k: 'block', label, body } }
    else if (this.eat('DECLARE')) {
      const action = this.oneOf('CONTINUE', 'EXIT')
      if (action) {
        this.need('HANDLER', 'FOR')
        const on = this.list(() => {
          if (this.eat('NOT', 'FOUND')) return 'NOT FOUND'
          if (this.eat('SQLEXCEPTION')) return 'SQLEXCEPTION'
          if (this.eat('SQLWARNING')) return 'SQLWARNING'
          if (this.eat('SQLSTATE')) { this.eat('VALUE'); return this.str() }
          return String(this.int())
        })
        s = { k: 'handler', action, on, body: this.progStmt() }
      } else {
        const names = this.list(() => this.name())
        if (this.eat('CURSOR')) { this.need('FOR'); s = { k: 'cursor', name: names[0], q: this.query() } }
        else { const type = this.type(); s = { k: 'declare', names, type, def: this.eat('DEFAULT') ? this.expr() : undefined } }
      }
    } else if (this.eat('IF')) {
      const arms: [Expr, Stmt[]][] = []
      let els: Stmt[] | undefined
      do { const c = this.expr(); this.need('THEN'); arms.push([c, until('ELSEIF', 'ELSE', 'END')]) } while (this.eat('ELSEIF'))
      if (this.eat('ELSE')) els = until('END')
      this.need('END', 'IF')
      s = { k: 'if', arms, else: els }
    } else if (this.eat('CASE')) {
      const on = this.is('WHEN') ? undefined : this.expr()
      const arms: [Expr, Stmt[]][] = []
      let els: Stmt[] | undefined
      while (this.eat('WHEN')) { const c = this.expr(); this.need('THEN'); arms.push([c, until('WHEN', 'ELSE', 'END')]) }
      if (this.eat('ELSE')) els = until('END')
      this.need('END', 'CASE')
      s = { k: 'caseStmt', on, arms, else: els }
    } else if (this.eat('WHILE')) { const cond = this.expr(); this.need('DO'); const body = until('END'); this.need('END', 'WHILE'); endLabel(); s = { k: 'while', label, cond, body } }
    else if (this.eat('REPEAT')) { const body = until('UNTIL'); this.need('UNTIL'); const cond = this.expr(); this.need('END', 'REPEAT'); endLabel(); s = { k: 'repeat', label, cond, body } }
    else if (this.eat('LOOP')) { const body = until('END'); this.need('END', 'LOOP'); endLabel(); s = { k: 'loop', label, body } }
    else if (this.eat('LEAVE')) s = { k: 'leave', label: this.name() }
    else if (this.eat('ITERATE')) s = { k: 'iterate', label: this.name() }
    else if (this.eat('RETURN')) s = { k: 'return', e: this.expr() }
    else if (this.eat('OPEN')) s = { k: 'open', name: this.name() }
    else if (this.eat('CLOSE')) s = { k: 'close', name: this.name() }
    else if (this.eat('FETCH')) { this.eat('NEXT'); this.eat('FROM'); const name = this.name(); this.need('INTO'); s = { k: 'fetch', name, into: this.list(() => this.varName()) } }
    else if (this.eat('SIGNAL')) {
      this.need('SQLSTATE'); this.eat('VALUE')
      const state = this.str()
      let msg: Expr | undefined
      if (this.eat('SET')) this.list(() => { const n = this.anyName().toUpperCase(); this.need('='); const e = this.expr(); if (n === 'MESSAGE_TEXT') msg = e })
      s = { k: 'signal', state, msg }
    }
    if (!s) return this.stmt()
    s.raw = this.raw(at)
    return s as unknown as Stmt
  }
  varName(): string { const t = this.tok; if (t.t === 'var') { this.i++; return t.v } return this.name() }

  private insert() {
    const replace = this.eat('REPLACE')
    if (!replace) this.need('INSERT')
    const ignore = this.eat('IGNORE')
    this.eat('INTO')
    const table = this.tableName()
    let cols: string[] | undefined, rows: (Expr | 'DEFAULT')[][] | undefined, q: Query | undefined, alias: string | undefined
    if (this.is('(') && !this.is('(', 'SELECT') && !this.is('(', 'WITH')) cols = this.parens(() => this.is(')') ? [] : this.list(() => this.name()))
    const val = () => this.is('DEFAULT') && !this.is('DEFAULT', '(') ? (this.i++, 'DEFAULT' as const) : this.expr()
    if (this.eat('SET')) { cols = []; const row: (Expr | 'DEFAULT')[] = []; this.list(() => { cols!.push(this.name()); this.need('='); row.push(val()) }); rows = [row] }
    else if (this.eat('VALUES') || this.eat('VALUE')) { rows = this.list(() => this.parens(() => this.is(')') ? [] : this.list(val))); if (this.eat('AS')) alias = this.name() }
    else q = this.query()
    let dup: [string, Expr][] | undefined
    if (this.eat('ON', 'DUPLICATE', 'KEY', 'UPDATE')) dup = this.list(() => { const c = this.colRef(); this.need('='); return [c.c, this.expr()] })
    return { k: 'insert', table, cols, rows, q, ignore, replace, dup, alias } as never
  }
  private create(): never {
    const from = this.i
    const replace = this.eat('OR', 'REPLACE')
    const r = ((): Record<string, unknown> => {
      const unique = this.eat('UNIQUE')
      if (this.eat('INDEX')) { const name = this.name(); if (this.eat('USING')) this.anyName(); this.need('ON'); const table = this.tableName(); return { k: 'createIndex', name, table, cols: this.keyCols(), unique } }
      if (unique) this.fail()
      if (this.eat('DEFINER')) this.fail()
      if (this.eat('DATABASE') || this.eat('SCHEMA')) { const ifNot = this.eat('IF', 'NOT', 'EXISTS'); return { k: 'createDb', name: this.name(), ifNot } }
      if (this.eat('VIEW')) { const name = this.tableName(); const cols = this.is('(') ? this.parens(() => this.list(() => this.name())) : undefined; this.need('AS'); const a = this.i; const q = this.query(); const text = this.raw(a); if (this.eat('WITH')) { this.oneOf('CASCADED', 'LOCAL'); this.need('CHECK', 'OPTION') } return { k: 'createView', name, cols, q, replace, text } }
      if (this.is('PROCEDURE') || this.is('FUNCTION')) {
        const fn = this.eat('FUNCTION') || (this.i++, false)
        const name = this.tableName()
        this.need('(')
        const params = this.is(')') ? [] : this.list(() => { const mode = this.oneOf('INOUT', 'OUT', 'IN') ?? 'IN'; return { mode, name: this.name(), type: this.type() } })
        this.need(')')
        let returns: Type | undefined
        if (fn) { this.need('RETURNS'); returns = this.type() }
        while (this.oneOf('NOT DETERMINISTIC', 'DETERMINISTIC', 'READS SQL DATA', 'MODIFIES SQL DATA', 'NO SQL', 'CONTAINS SQL') || (this.eat('COMMENT') && this.str() !== null));
        return { k: 'createProc', fn, name, params, returns, body: this.progStmt() }
      }
      if (this.eat('TRIGGER')) {
        const name = this.tableName()
        const time = this.oneOf('BEFORE', 'AFTER') ?? this.fail()
        const event = this.oneOf('INSERT', 'UPDATE', 'DELETE') ?? this.fail()
        this.need('ON')
        const table = this.tableName()
        this.need('FOR', 'EACH', 'ROW')
        return { k: 'createTrigger', name, time, event, table, body: this.progStmt() }
      }
      if (this.is('USER') || this.is('ROLE')) { while (this.tok.t !== 'end' && !this.is(';')) this.i++; return { k: 'noop', note: 'CREATE USER' } }
      this.eat('TEMPORARY')
      this.need('TABLE')
      const ifNot = this.eat('IF', 'NOT', 'EXISTS')
      const name = this.tableName()
      if (this.eat('LIKE')) return { k: 'createTable', name, defs: [], ifNot, like: this.tableName() }
      let defs: Def[] = []
      if (this.is('(')) defs = this.parens(() => this.list(() => this.def()))
      while (this.tok.t === 'id' && !this.is('AS') && !this.is('SELECT')) { // table options such as ENGINE=InnoDB
        this.eat('DEFAULT'); this.anyName(); if (this.is('SET')) this.i++
        this.eat('='); if ((this.tok as Tok).t === 'end') this.fail(); this.i++; this.eat(',')
      }
      let q: Query | undefined
      if (this.eat('AS') || this.is('SELECT')) q = this.query()
      if (!defs.length && !q) this.fail()
      return { k: 'createTable', name, defs, ifNot, q }
    })()
    void from
    return r as never
  }
  keyCols(): string[] { return this.parens(() => this.list(() => { const n = this.name(); if (this.is('(')) this.parens(() => this.int()); this.oneOf('ASC', 'DESC'); return n })) }
  def(): Def {
    let name: string | undefined
    if (this.eat('CONSTRAINT') && !this.is('PRIMARY') && !this.is('UNIQUE') && !this.is('FOREIGN') && !this.is('CHECK')) name = this.name()
    if (this.eat('PRIMARY', 'KEY')) return { k: 'key', type: 'PRIMARY', cols: this.keyCols() }
    if (this.eat('UNIQUE')) { this.oneOf('KEY', 'INDEX'); if (!this.is('(')) name = this.name(); return { k: 'key', type: 'UNIQUE', name, cols: this.keyCols() } }
    if (this.eat('INDEX') || this.eat('KEY')) { if (!this.is('(')) name = this.name(); return { k: 'key', type: 'INDEX', name, cols: this.keyCols() } }
    if (this.eat('FOREIGN', 'KEY')) { if (!this.is('(')) name = this.name(); const cols = this.keyCols(); return { k: 'fk', name, cols, ref: this.references() } }
    if (this.eat('CHECK')) return { k: 'check', name, e: this.parens(() => this.expr()) }
    if (name) this.fail()
    return { k: 'col', col: this.colDef(this.name()) }
  }
  references(): Ref {
    this.need('REFERENCES')
    const table = this.tableName(), cols = this.keyCols()
    let onDelete = 'NO ACTION', onUpdate = 'NO ACTION'
    while (this.eat('ON')) {
      const w = this.oneOf('DELETE', 'UPDATE') ?? this.fail()
      const a = this.oneOf('CASCADE', 'SET NULL', 'SET DEFAULT', 'RESTRICT', 'NO ACTION') ?? this.fail()
      if (w === 'DELETE') onDelete = a; else onUpdate = a
    }
    return { table, cols, onDelete, onUpdate }
  }
  colDef(name: string): ColDef {
    const c: ColDef = { name, type: this.type(), notNull: false }
    if (c.type.name === 'SERIAL') { c.type = { name: 'BIGINT', unsigned: true }; c.notNull = c.auto = c.unique = true }
    for (;;) {
      if (this.eat('NOT', 'NULL')) c.notNull = true
      else if (this.eat('NULL')) c.notNull = false
      else if (this.eat('DEFAULT')) c.def = this.is('(') ? this.parens(() => this.expr()) : this.unary()
      else if (this.eat('ON', 'UPDATE')) { this.unary(); c.onUpdate = true }
      else if (this.eat('AUTO_INCREMENT')) c.auto = true
      else if (this.eat('PRIMARY', 'KEY') || this.eat('KEY')) { c.pk = true; c.notNull = true }
      else if (this.eat('UNIQUE')) { this.eat('KEY'); c.unique = true }
      else if (this.eat('COMMENT')) c.comment = this.str()
      else if (this.is('CHECK') || this.is('CONSTRAINT')) { let n: string | undefined; if (this.eat('CONSTRAINT')) n = this.name(); this.need('CHECK'); c.check = { name: n, e: this.parens(() => this.expr()) } }
      else if (this.is('REFERENCES')) c.ref = this.references()
      else if (this.is('GENERATED') || this.is('AS')) { this.eat('GENERATED', 'ALWAYS'); this.need('AS'); c.gen = this.parens(() => this.expr()); this.oneOf('STORED', 'VIRTUAL') }
      else if (this.eat('CHARACTER', 'SET') || this.eat('COLLATE')) this.anyName()
      else return c
    }
  }
  type(): Type {
    let name = this.anyName().toUpperCase()
    const t: Type = { name }
    if (name === 'INTEGER') name = 'INT'
    if (name === 'BOOL' || name === 'BOOLEAN') { name = 'TINYINT'; t.a = 1 }
    if (name === 'NUMERIC' || name === 'DEC') name = 'DECIMAL'
    if (name === 'DOUBLE') this.eat('PRECISION')
    if (name === 'REAL') name = 'DOUBLE'
    const known = 'INT TINYINT SMALLINT MEDIUMINT BIGINT DECIMAL DOUBLE FLOAT CHAR VARCHAR TEXT TINYTEXT MEDIUMTEXT LONGTEXT DATE DATETIME TIMESTAMP TIME YEAR ENUM SET JSON BLOB SERIAL BINARY VARBINARY SIGNED UNSIGNED'.split(' ')
    if (!known.includes(name)) { this.i--; this.fail() }
    t.name = name
    if (name === 'ENUM' || name === 'SET') t.vals = this.parens(() => this.list(() => this.str()))
    else if (this.eat('(')) { t.a = this.int(); if (this.eat(',')) t.b = this.int(); this.need(')') }
    if (name === 'DECIMAL') { t.a ??= 10; t.b ??= 0 }
    if (name === 'CHAR') t.a ??= 1
    if (name === 'VARCHAR' && t.a === undefined) this.fail()
    for (;;) { if (this.eat('UNSIGNED')) t.unsigned = true; else if (!this.oneOf('SIGNED', 'ZEROFILL', 'INTEGER')) break }
    return t
  }
  private alter(): never {
    const table = this.tableName()
    const ops = this.list((): AlterOp => {
      if (this.eat('ADD')) {
        this.eat('COLUMN')
        if (['CONSTRAINT', 'PRIMARY', 'UNIQUE', 'INDEX', 'KEY', 'FOREIGN', 'CHECK'].some((w) => this.is(w))) return { k: 'add', def: this.def() }
        const col = this.colDef(this.name())
        if (this.eat('AFTER')) return { k: 'addCol', col, after: this.name() }
        return { k: 'addCol', col, first: this.eat('FIRST') }
      }
      if (this.eat('DROP')) {
        if (this.eat('PRIMARY', 'KEY')) return { k: 'dropKey', what: 'PRIMARY', name: 'PRIMARY' }
        if (this.eat('FOREIGN', 'KEY')) return { k: 'dropKey', what: 'FOREIGN', name: this.name() }
        if (this.eat('CHECK') || this.eat('CONSTRAINT')) return { k: 'dropKey', what: 'CHECK', name: this.name() }
        if (this.eat('INDEX') || this.eat('KEY')) return { k: 'dropKey', what: 'INDEX', name: this.name() }
        this.eat('COLUMN')
        return { k: 'dropCol', name: this.name() }
      }
      if (this.eat('MODIFY')) { this.eat('COLUMN'); const n = this.name(); return { k: 'modify', old: n, col: this.colDef(n) } }
      if (this.eat('CHANGE')) { this.eat('COLUMN'); const old = this.name(); return { k: 'modify', old, col: this.colDef(this.name()) } }
      if (this.eat('ALTER')) { this.eat('COLUMN'); const name = this.name(); if (this.eat('SET', 'DEFAULT')) return { k: 'default', name, def: this.unary() }; this.need('DROP', 'DEFAULT'); return { k: 'default', name } }
      if (this.eat('RENAME')) {
        if (this.eat('COLUMN')) { const old = this.name(); this.need('TO'); return { k: 'renameCol', old, name: this.name() } }
        if (this.eat('INDEX') || this.eat('KEY')) { const old = this.name(); this.need('TO'); return { k: 'renameKey', old, name: this.name() } }
        this.eat('TO'); this.eat('AS'); return { k: 'rename', name: this.name() }
      }
      return this.fail()
    })
    return { k: 'alter', table, ops } as never
  }
  private show(): never {
    const full = this.eat('FULL')
    void full
    if (this.eat('CREATE')) { const what = this.oneOf('TABLE', 'VIEW', 'PROCEDURE', 'FUNCTION', 'TRIGGER') ?? this.fail(); return { k: 'show', what: 'CREATE ' + what, name: this.tableName() } as never }
    const what = this.oneOf('TABLES', 'DATABASES', 'SCHEMAS', 'WARNINGS', 'ERRORS', 'TRIGGERS', 'PROCESSLIST', 'COLUMNS', 'FIELDS', 'INDEXES', 'INDEX', 'KEYS', 'VARIABLES', 'PROCEDURE STATUS', 'FUNCTION STATUS', 'GRANTS', 'ENGINES') ?? this.fail()
    let name: string | undefined, like: string | undefined
    if (this.eat('FROM') || this.eat('IN')) name = this.tableName()
    if (this.eat('LIKE')) like = this.str()
    while (this.tok.t !== 'end' && !this.is(';')) this.i++
    return { k: 'show', what, name, like } as never
  }

  // ---- queries ----
  query(): Query {
    if (this.eat('WITH')) {
      const recursive = this.eat('RECURSIVE')
      const ctes = this.list(() => { const name = this.name(); const cols = this.is('(') ? this.parens(() => this.list(() => this.name())) : undefined; this.need('AS'); return { name, cols, q: this.parens(() => this.query()) } })
      return { k: 'with', recursive, ctes, q: this.query() }
    }
    let left = this.queryTerm()
    let top = false
    for (;;) {
      const op = this.oneOf('UNION', 'EXCEPT', 'INTERSECT')
      if (!op) break
      const all = this.eat('ALL')
      if (!all) this.eat('DISTINCT')
      const right = this.queryTerm()
      left = { k: 'setop', op, all, a: left, b: right, order: [] }
      top = true
    }
    if (top) {
      const u = left as SetOp
      // ORDER BY and LIMIT written after the last branch belong to the whole set operation.
      const last = u.b
      if (last.k === 'select' && !(last as Select & { wrapped?: boolean }).wrapped) { u.order = last.order; u.limit = last.limit; u.offset = last.offset; last.order = []; last.limit = last.offset = undefined }
      if (this.is('ORDER') || this.is('LIMIT')) this.orderLimit(u)
    }
    return left
  }
  private queryTerm(): Query {
    if (this.is('(')) {
      const q = this.parens(() => this.query())
      if (q.k === 'select') (q as Select & { wrapped?: boolean }).wrapped = true
      if ((this.is('ORDER') || this.is('LIMIT')) && q.k !== 'with') this.orderLimit(q)
      return q
    }
    return this.select()
  }
  emptySelect(): Select { return { k: 'select', distinct: false, items: [], joins: [], group: [], windows: {}, order: [] } }
  private select(): Select {
    this.need('SELECT')
    const q = this.emptySelect()
    q.distinct = this.eat('DISTINCT') || this.eat('DISTINCTROW')
    if (!q.distinct) this.eat('ALL')
    q.items = this.list(() => this.item())
    if (this.eat('INTO')) q.into = this.list(() => this.varName())
    if (this.eat('FROM')) { if (this.is('DUAL')) this.i++; else this.fromClause(q) }
    this.tail(q)
    if (this.eat('FOR')) { q.lock = this.eat('UPDATE') ? 'UPDATE' : (this.need('SHARE'), 'SHARE'); if (this.eat('NOWAIT')) q.skip = 'NOWAIT'; else if (this.eat('SKIP', 'LOCKED')) q.skip = 'SKIP' }
    else if (this.eat('LOCK', 'IN', 'SHARE', 'MODE')) q.lock = 'SHARE'
    if (!q.into && this.eat('INTO')) q.into = this.list(() => this.varName())
    return q
  }
  private item(): Item {
    const at = this.i
    if (this.eat('*')) return { e: { k: 'star', raw: '*' }, raw: '*' }
    if ((this.tok.t === 'id' || this.tok.t === 'qid') && this.toks[this.i + 1]?.v === '.' && this.toks[this.i + 2]?.v === '*' && this.toks[this.i + 2]?.t === 'op') { const t = this.name(); this.i += 2; return { e: { k: 'star', t, raw: t + '.*' }, raw: t + '.*' } }
    const e = this.expr()
    const raw = this.raw(at)
    let as: string | undefined
    if (this.eat('AS')) as = this.tok.t === 'str' ? this.str() : this.name()
    else if (this.tok.t === 'str') as = this.str()
    else if (this.tok.t === 'qid' || (this.tok.t === 'id' && !RESERVED.has(this.tok.v.toUpperCase()))) as = this.name()
    return { e, as, raw }
  }
  private source(): From {
    if (this.is('(')) {
      const q = this.parens(() => this.query())
      this.eat('AS')
      if ((this.tok.t as string) === 'end' || (this.tok.t === 'op')) throw new SqlError(1248, '42000', 'Every derived table must have its own alias')
      const as = this.name()
      const cols = this.is('(') ? this.parens(() => this.list(() => this.name())) : undefined
      return { k: 'derived', q, as, cols }
    }
    const name = this.tableName()
    let as = name
    if (this.eat('AS')) as = this.name()
    else if (this.tok.t === 'qid' || (this.tok.t === 'id' && !RESERVED.has(this.tok.v.toUpperCase()) && !this.is('OFFSET'))) as = this.name()
    if (this.oneOf('USE', 'FORCE', 'IGNORE')) { this.oneOf('INDEX', 'KEY'); this.parens(() => this.list(() => this.anyName())) }
    return { k: 'table', name, as }
  }
  fromClause(q: Select) {
    q.from = this.source()
    for (;;) {
      if (this.eat(',')) { q.joins.push({ type: 'CROSS', src: this.source() }); continue }
      const natural = this.eat('NATURAL')
      let type: Join['type'] | undefined
      if (this.eat('LEFT')) { this.eat('OUTER'); type = 'LEFT' }
      else if (this.eat('RIGHT')) { this.eat('OUTER'); type = 'RIGHT' }
      else if (this.eat('INNER')) type = 'INNER'
      else if (this.eat('CROSS')) type = 'CROSS'
      else if (this.is('JOIN') || this.is('STRAIGHT_JOIN')) type = 'INNER'
      if (!type) { if (natural) this.fail(); break }
      if (!this.eat('STRAIGHT_JOIN')) this.need('JOIN')
      const j: Join = { type, src: this.source(), natural }
      if (this.eat('ON')) j.on = this.expr()
      else if (this.eat('USING')) j.using = this.parens(() => this.list(() => this.name()))
      else if ((type === 'LEFT' || type === 'RIGHT') && !natural) this.fail()
      q.joins.push(j)
    }
  }
  tail(q: Select) {
    if (this.eat('WHERE')) q.where = this.expr()
    if (this.eat('GROUP', 'BY')) { q.group = this.list(() => this.expr()); if (this.eat('WITH', 'ROLLUP')) q.rollup = true }
    if (this.eat('HAVING')) q.having = this.expr()
    if (this.eat('WINDOW')) this.list(() => { const n = this.name(); this.need('AS'); q.windows[n.toLowerCase()] = this.window() })
    this.orderLimit(q)
  }
  orderLimit(q: { order: Order[]; limit?: Expr; offset?: Expr }) {
    if (this.eat('ORDER', 'BY')) q.order = this.orders()
    if (this.eat('LIMIT')) { q.limit = this.primary(); if (this.eat(',')) { q.offset = q.limit; q.limit = this.primary() } else if (this.eat('OFFSET')) q.offset = this.primary() }
  }
  orders(): Order[] { return this.list(() => { const e = this.expr(); return { e, desc: this.eat('DESC') || (this.eat('ASC'), false) } }) }
  window(): Win {
    return this.parens(() => {
      const w: Win = { part: [], order: [] }
      if (this.tok.t === 'id' && !this.is('PARTITION') && !this.is('ORDER') && !this.is('ROWS') && !this.is('RANGE')) w.ref = this.name()
      if (this.eat('PARTITION', 'BY')) w.part = this.list(() => this.expr())
      if (this.eat('ORDER', 'BY')) w.order = this.orders()
      const unit = this.oneOf('ROWS', 'RANGE') as 'ROWS' | 'RANGE' | undefined
      if (unit) {
        const bound = (): Bound => {
          if (this.eat('UNBOUNDED')) return { k: this.eat('PRECEDING') ? 'up' : (this.need('FOLLOWING'), 'uf') }
          if (this.eat('CURRENT', 'ROW')) return { k: 'cur' }
          const n = this.int()
          return { k: this.eat('PRECEDING') ? 'p' : (this.need('FOLLOWING'), 'f'), n }
        }
        if (this.eat('BETWEEN')) { const from = bound(); this.need('AND'); w.frame = { unit, from, to: bound() } }
        else w.frame = { unit, from: bound(), to: { k: 'cur' } }
      }
      return w
    })
  }

  // ---- expressions, loosest binding first ----
  expr(): Expr { return this.or() }
  private wrap<T extends Omit<Expr, 'raw'>>(at: number, e: T): Expr { return { ...e, raw: this.raw(at) } as unknown as Expr }
  private or(): Expr { const at = this.i; let a = this.xor(); while (this.eat('OR') || this.eat('||')) a = this.wrap(at, { k: 'bin', op: 'OR', a, b: this.xor() } as never); return a }
  private xor(): Expr { const at = this.i; let a = this.and(); while (this.eat('XOR')) a = this.wrap(at, { k: 'bin', op: 'XOR', a, b: this.and() } as never); return a }
  private and(): Expr { const at = this.i; let a = this.not(); while (this.eat('AND') || this.eat('&&')) a = this.wrap(at, { k: 'bin', op: 'AND', a, b: this.not() } as never); return a }
  private not(): Expr { const at = this.i; if (this.eat('NOT')) return this.wrap(at, { k: 'un', op: 'NOT', e: this.not() } as never); return this.compare() }
  private compare(): Expr {
    const at = this.i
    let a = this.add()
    for (;;) {
      const op = ['<=>', '=', '<>', '!=', '<=', '>=', '<', '>'].find((o) => this.is(o))
      if (op) {
        this.i++
        const q = this.oneOf('ALL', 'ANY', 'SOME')
        if (q) a = this.wrap(at, { k: 'quant', op: op === '!=' ? '<>' : op, e: a, all: q === 'ALL', q: this.parens(() => this.query()) } as never)
        else a = this.wrap(at, { k: 'bin', op: op === '!=' ? '<>' : op, a, b: this.add() } as never)
        continue
      }
      if (this.eat('IS')) { const not = this.eat('NOT'); const what = this.oneOf('NULL', 'TRUE', 'FALSE', 'UNKNOWN') ?? this.fail(); a = this.wrap(at, { k: 'is', e: a, what, not } as never); continue }
      const save = this.i
      const not = this.eat('NOT')
      if (this.eat('IN')) {
        this.need('(')
        if (this.is('SELECT') || this.is('WITH')) { const q = this.query(); this.need(')'); a = this.wrap(at, { k: 'in', e: a, q, not } as never) }
        else { const list = this.list(() => this.expr()); this.need(')'); a = this.wrap(at, { k: 'in', e: a, list, not } as never) }
      } else if (this.eat('BETWEEN')) { const lo = this.add(); this.need('AND'); a = this.wrap(at, { k: 'between', e: a, lo, hi: this.add(), not } as never) }
      else if (this.eat('LIKE')) { const p = this.add(); const esc = this.eat('ESCAPE') ? this.str() : undefined; a = this.wrap(at, { k: 'like', e: a, p, not, esc } as never) }
      else if (this.eat('REGEXP') || this.eat('RLIKE')) a = this.wrap(at, { k: 'like', e: a, p: this.add(), not, re: true } as never)
      else { this.i = save; return a }
    }
  }
  private add(): Expr {
    const at = this.i
    let a = this.mul()
    for (;;) {
      const op = this.is('+') ? '+' : this.is('-') ? '-' : undefined
      if (!op) return a
      this.i++
      if (this.eat('INTERVAL')) { const e = this.expr(); a = this.wrap(at, { k: 'fn', f: op === '+' ? 'DATE_ADD' : 'DATE_SUB', args: [a, { k: 'interval', e, unit: this.unit(), raw: '' }] } as never) }
      else a = this.wrap(at, { k: 'bin', op, a, b: this.mul() } as never)
    }
  }
  unit() { return this.anyName().toUpperCase().replace(/S$/, '') }
  private mul(): Expr {
    const at = this.i
    let a = this.unary()
    for (;;) {
      const op = this.is('*') ? '*' : this.is('/') ? '/' : this.is('%') || this.is('MOD') ? '%' : this.is('DIV') ? 'DIV' : undefined
      if (!op) return a
      this.i++
      a = this.wrap(at, { k: 'bin', op, a, b: this.unary() } as never)
    }
  }
  unary(): Expr {
    const at = this.i
    if (this.eat('-')) { const e = this.unary(); if (e.k === 'lit' && typeof e.v === 'number') return this.wrap(at, { k: 'lit', v: -e.v, dec: e.dec && '-' + e.dec } as never); return this.wrap(at, { k: 'un', op: '-', e } as never) }
    if (this.eat('+')) return this.unary()
    if (this.eat('!')) return this.wrap(at, { k: 'un', op: 'NOT', e: this.unary() } as never)
    let e = this.primary()
    while (this.is('->') || this.is('->>')) { const f = this.tok.v === '->' ? 'JSON_EXTRACT' : 'JSON_UNQUOTE_EXTRACT'; this.i++; const p = this.str(); e = this.wrap(at, { k: 'fn', f, args: [e, { k: 'lit', v: p, raw: '' }] } as never) }
    if (this.eat('COLLATE')) this.anyName()
    return e
  }
  colRef(): Expr & { k: 'col' } {
    const at = this.i
    const a = this.name()
    if (this.eat('.')) { let c = this.anyName(), t = a; if (this.eat('.')) { t = c; c = this.anyName() } return this.wrap(at, { k: 'col', t, c } as never) as never }
    return this.wrap(at, { k: 'col', c: a } as never) as never
  }
  primary(): Expr {
    const at = this.i, t = this.tok
    if (t.t === 'num') { this.i++; const v = Number(t.v); return this.wrap(at, { k: 'lit', v, dec: /e/i.test(t.v) ? 'e' : t.v.includes('.') ? t.v : undefined } as never) }
    if (t.t === 'str') { let v = ''; while (this.tok.t === 'str') { v += this.tok.v; this.i++ } return this.wrap(at, { k: 'lit', v } as never) }
    if (t.t === 'var') { this.i++; if (this.eat(':=')) return this.wrap(at, { k: 'fn', f: '@SET', args: [{ k: 'lit', v: t.v, raw: '' }, this.expr()] } as never); return this.wrap(at, { k: 'var', v: t.v } as never) }
    if (this.is('(')) {
      this.i++
      if (this.is('SELECT') || this.is('WITH')) { const q = this.query(); this.need(')'); return this.wrap(at, { k: 'sub', q } as never) }
      const items = this.list(() => this.expr())
      this.need(')')
      if (items.length > 1) return this.wrap(at, { k: 'row', items } as never)
      return { ...items[0]!, raw: this.raw(at) }
    }
    if (t.t === 'id') {
      const w = t.v.toUpperCase()
      const next = this.toks[this.i + 1]!
      if (w === 'NULL') { this.i++; return this.wrap(at, { k: 'lit', v: null } as never) }
      if (w === 'TRUE' || w === 'FALSE') { this.i++; return this.wrap(at, { k: 'lit', v: w === 'TRUE' ? 1 : 0 } as never) }
      if ((w === 'DATE' || w === 'TIMESTAMP' || w === 'TIME') && next.t === 'str') { this.i++; const v = this.str(); return this.wrap(at, { k: 'cast', e: { k: 'lit', v, raw: '' }, ty: { name: w === 'TIMESTAMP' ? 'DATETIME' : w } } as never) }
      if (w === 'EXISTS') { this.i++; return this.wrap(at, { k: 'exists', q: this.parens(() => this.query()) } as never) }
      if (w === 'ROW' && next.v === '(') { this.i++; return this.wrap(at, { k: 'row', items: this.parens(() => this.list(() => this.expr())) } as never) }
      if (w === 'CASE') {
        this.i++
        const on = this.is('WHEN') ? undefined : this.expr()
        const when: [Expr, Expr][] = []
        while (this.eat('WHEN')) { const c = this.expr(); this.need('THEN'); when.push([c, this.expr()]) }
        if (!when.length) this.fail()
        const els = this.eat('ELSE') ? this.expr() : undefined
        this.need('END')
        return this.wrap(at, { k: 'case', on, when, else: els } as never)
      }
      if (w === 'CAST' && next.v === '(') { this.i += 2; const e = this.expr(); this.need('AS'); const ty = this.type(); this.need(')'); return this.wrap(at, { k: 'cast', e, ty } as never) }
      if (w === 'CONVERT' && next.v === '(') { this.i += 2; const e = this.expr(); if (this.eat('USING')) { this.anyName(); this.need(')'); return e } this.need(','); const ty = this.type(); this.need(')'); return this.wrap(at, { k: 'cast', e, ty } as never) }
      if (w === 'INTERVAL') { this.i++; const e = this.expr(); return this.wrap(at, { k: 'interval', e, unit: this.unit() } as never) }
      if (['CURRENT_DATE', 'CURRENT_TIMESTAMP', 'CURRENT_TIME', 'CURRENT_USER', 'LOCALTIME'].includes(w) && next.v !== '(') { this.i++; return this.wrap(at, { k: 'fn', f: w, args: [] } as never) }
      if (next.v === '(' && next.t === 'op' && (next.at === t.end || !RESERVED.has(w))) return this.call(at)
      if (RESERVED.has(w)) this.fail()
    }
    if (t.t === 'id' || t.t === 'qid') return this.colRef()
    return this.fail()
  }
  private call(at: number): Expr {
    const f = this.anyName().toUpperCase()
    this.need('(')
    const e: Record<string, unknown> = { k: 'fn', f, args: [] }
    if (f === 'EXTRACT') { e.unit = this.unit(); this.need('FROM'); e.args = [this.expr()]; this.need(')'); return this.wrap(at, e as never) }
    if (f === 'TIMESTAMPDIFF' || f === 'TIMESTAMPADD') { e.unit = this.unit(); this.need(','); e.args = this.list(() => this.expr()); this.need(')'); return this.wrap(at, e as never) }
    if (f === 'TRIM') { const side = this.oneOf('BOTH', 'LEADING', 'TRAILING'); if (side) { e.unit = side; const c = this.is('FROM') ? undefined : this.expr(); this.need('FROM'); e.args = [this.expr(), ...(c ? [c] : [])]; this.need(')'); return this.wrap(at, e as never) } const x = this.expr(); if (this.eat('FROM')) { e.unit = 'BOTH'; e.args = [this.expr(), x] } else e.args = [x]; this.need(')'); return this.wrap(at, e as never) }
    if (this.eat('*')) { if (f !== 'COUNT') this.fail(); e.args = [{ k: 'star', raw: '*' }] }
    else if (!this.is(')')) {
      if (this.eat('DISTINCT')) e.distinct = true
      e.args = this.list(() => this.expr())
      if (['SUBSTRING', 'SUBSTR'].includes(f) && this.eat('FROM')) { (e.args as Expr[]).push(this.expr()); if (this.eat('FOR')) (e.args as Expr[]).push(this.expr()) }
      if (f === 'GROUP_CONCAT') { if (this.eat('ORDER', 'BY')) e.order = this.orders(); if (this.eat('SEPARATOR')) e.sep = this.str() }
    }
    this.need(')')
    if (this.eat('OVER')) e.over = this.is('(') ? this.window() : this.name().toLowerCase()
    return this.wrap(at, e as never)
  }
}
