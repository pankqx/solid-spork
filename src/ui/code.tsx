import { memo, useEffect, useId, useRef, type ReactNode } from 'react'
import { KEYWORDS } from '@/engine/sql/parser'

const SQL = new Set(KEYWORDS)
const JS = new Set('const let var for of if else return function new true false null undefined while break try catch throw'.split(' '))
const RE_SQL = /(--[^\n]*|#[^\n]*|\/\*[\s\S]*?\*\/)|('(?:[^'\\]|\\.|'')*'?|"(?:[^"\\]|\\.)*"?)|(\b\d+(?:\.\d+)?\b)|(`[^`]*`?|@{0,2}[A-Za-z_][\w$]*)|([^\s\w])/g
const RE_JS = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|('(?:[^'\\\n]|\\.)*'?|"(?:[^"\\\n]|\\.)*"?|`(?:[^`\\]|\\.)*`?)|(\b\d+(?:\.\d+)?\b)|(\$?[A-Za-z_][\w$]*)|([^\s\w])/g
export function paint(code: string, lang: string): ReactNode[] {
  if (lang !== 'sql' && lang !== 'js') return [code]
  const out: ReactNode[] = [], re = lang === 'sql' ? RE_SQL : RE_JS
  let at = 0, i = 0
  re.lastIndex = 0
  for (let m; (m = re.exec(code)); ) {
    if (m.index > at) out.push(code.slice(at, m.index))
    at = m.index + m[0].length
    const w = m[0]
    const c = m[1] ? 't-c' : m[2] ? 't-s' : m[3] ? 't-n' : m[4] ? (lang === 'sql' ? (code[at] === '(' && !['IN', 'VALUES', 'AND', 'OR', 'AS', 'ON', 'OVER', 'KEY', 'BY', 'EXISTS', 'CHECK', 'INTO'].includes(w.toUpperCase()) ? 't-f' : SQL.has(w.toUpperCase()) ? 't-k' : '') : JS.has(w) ? 't-k' : w.startsWith('$') || code[at] === '(' ? 't-f' : '') : 't-o'
    out.push(c ? <span key={i++} className={c}>{w}</span> : w)
  }
  out.push(code.slice(at))
  return out
}
export const Code = memo(({ code, lang }: { code: string; lang: string }) => <pre className={lang === 'text' ? 'codeblock text' : 'codeblock'} tabIndex={0}><code>{paint(code, lang)}</code></pre>)

/** A light code editor: a real textarea over coloured text, so phones, screen readers and undo all just work. */
export function Editor({ value, onChange, onRun, lang, label, min = 2 }: { value: string; onChange: (v: string) => void; onRun?: () => void; lang: 'sql' | 'js'; label: string; min?: number }) {
  const box = useRef<HTMLTextAreaElement>(null), help = useId(), out = useRef(true) // Tab moves on until something has been typed, so the keyboard is never trapped
  useEffect(() => { out.current = false }, [value])
  return (
    <div className="ed">
      <pre aria-hidden="true" style={{ minHeight: `${min * 1.6 + 1.9}em` }}>{paint(value, lang)}{'\n'}</pre>
      <textarea ref={box} value={value} aria-label={label} aria-describedby={help} spellCheck={false} autoCapitalize="off" autoCorrect="off" autoComplete="off" onFocus={() => { out.current = true }} onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); onRun?.() }
          else if (e.key === 'Escape') out.current = true
          else if (e.key === 'Tab' && !e.shiftKey && !out.current) { e.preventDefault(); const t = e.currentTarget, a = t.selectionStart; onChange(value.slice(0, a) + '  ' + value.slice(t.selectionEnd)); requestAnimationFrame(() => { box.current?.setSelectionRange(a + 2, a + 2) }) }
          else if (e.key === 'Enter') { const t = e.currentTarget, a = t.selectionStart, pad = /^[ \t]*/.exec(value.slice(value.lastIndexOf('\n', a - 1) + 1, a))![0]; if (pad) { e.preventDefault(); onChange(value.slice(0, a) + '\n' + pad + value.slice(t.selectionEnd)); requestAnimationFrame(() => box.current?.setSelectionRange(a + 1 + pad.length, a + 1 + pad.length)) } }
        }} />
      <span id={help} className="sr">Control and Enter runs the code. While you are typing, Tab adds spaces; press Escape, then Tab, to leave the editor.</span>
    </div>
  )
}
