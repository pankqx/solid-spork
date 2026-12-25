import type { CSSProperties } from 'react'
/** The mark: a stepwell cut in half. Steps come down from both sides to the water. */
export function Logo({ size = 34, water = 'var(--pool)' }: { size?: number; water?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <path fill="currentColor" d="M0 4h8v8h6v8h6v8h8v-8h6v-8h6V4h8v40H0z" />
      <path fill={water} d="M14 20h20v8h-6v-2H20v2h-6z" /><path fill={water} d="M14 24h20v4h-6v0H20v0h-6z" />
    </svg>
  )
}
const ICONS: Record<string, string> = {
  map: 'M2 3h5v4h4v4h4v4h5v5H2z', lab: 'M3 3h16v16H3zM6 8l3 3-3 3M11 14h5', dip: 'M11 2c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z', practice: 'M3 17h4v-4h4V9h4V5h4', tools: 'M3 6h16M3 11h16M3 16h16M7 4v4M14 9v4M9 14v4',
  phrase: 'M3 3h7v7H3zM12 12h7v7h-7zM12 3h7v7h-7zM3 12h7v7H3z', me: 'M11 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM3 19c1-5 4-6 8-6s7 1 8 6z', build: 'M3 19V9l8-6 8 6v10h-6v-6H9v6z',
}
export const Icon = ({ name, size = 20 }: { name: string; size?: number }) => <svg width={size} height={size} viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="miter" aria-hidden="true"><path d={ICONS[name]} /></svg>

/** Colours of the thirteen levels, from the sunlit rim down to the water. */
const STOPS: [number, [number, number, number]][] = [[0, [240, 196, 188]], [3, [221, 146, 153]], [6, [167, 76, 115]], [9, [96, 37, 82]], [12, [44, 16, 46]]]
export function depthColor(n: number): string { let i = 0; while (i < STOPS.length - 2 && n > STOPS[i + 1]![0]) i++; const [a, x] = STOPS[i]!, [b, y] = STOPS[i + 1]!, t = Math.min(1, Math.max(0, (n - a) / (b - a))); return `rgb(${x.map((v, k) => Math.round(v + (y[k]! - v) * t)).join(' ')})` }
/** Level 6 is where the shade begins: the colour jumps a little there, so that text is readable on every level. */
export const levelStyle = (n: number) => ({ '--n': n, '--d': depthColor(n <= 5 ? (n - 1) * 0.95 : 7 + ((n - 6) * 5) / 7), '--on': n <= 5 ? '#2b0f24' : '#fdeeec' }) as CSSProperties

/** The well seen from straight above: rings of paired stairs, darker toward the water. `wet` rings are under water. */
export function WellPlan({ rings = 9, wet = 1, className }: { rings?: number; wet?: number; className?: string }) {
  const S = 400, step = S / 2 / (rings + 0.6), out = []
  for (let r = 0; r < rings; r++) {
    const a = r * step, w = S - 2 * a, c = depthColor((r / rings) * 12), n = Math.max(1, rings - r), under = r >= rings - wet
    out.push(<rect key={r} x={a} y={a} width={w} height={w} fill={under ? 'var(--pool-2)' : c} />)
    if (under) continue
    const light = depthColor(Math.max(0, (r / rings) * 12 - 1.6)), dark = depthColor(Math.min(12, (r / rings) * 12 + 2.4)), u = (w - 2 * step) / n
    for (let side = 0; side < 4; side++) out.push(<g key={`${r}-${side}`} transform={`rotate(${side * 90} ${S / 2} ${S / 2})`}>{Array.from({ length: n }, (_, i) => { const x = a + step + i * u, m = x + u / 2; return <g key={i}><path d={`M${x} ${a + step}L${m} ${a + 2}V${a + step}z`} fill={light} /><path d={`M${x + u} ${a + step}L${m} ${a + 2}V${a + step}z`} fill={dark} /></g> })}</g>)
  }
  return <svg viewBox={`0 0 ${S} ${S}`} className={className} aria-hidden="true">{out}<rect x={S / 2 - step * wet * 0.55} y={S / 2 - step * wet * 0.55} width={step * wet * 1.1} height={step * wet * 1.1} fill="var(--pool)" /></svg>
}
