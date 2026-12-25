import { useMemo } from 'react'
import type { Database } from '@/engine/sql/engine'
import { typeText } from '@/engine/sql/engine'

/** A picture of the tables and the foreign keys between them, drawn from the live schema. */
export function Diagram({ db, version }: { db: Database; version: number }) {
  const g = useMemo(() => {
    void version
    const t = [...db.tables.values()], row = new Map<string, number>(), lc = (s: string) => s.toLowerCase()
    // Parents sit to the left of the tables that point at them.
    const lvl = (n: string, seen: string[] = []): number => { const x = db.tables.get(lc(n)); if (!x || seen.includes(lc(n))) return 0; const p = x.fks.filter((f) => lc(f.table) !== lc(n)); return p.length ? 1 + Math.max(...p.map((f) => lvl(f.table, [...seen, lc(n)]))) : 0 }
    const W = 200, H = 21, cols = new Map<number, number>(), box = new Map<string, { x: number; y: number; h: number }>()
    for (const x of t) { const c = lvl(x.name), y = cols.get(c) ?? 0, h = 30 + x.cols.length * H + 6; box.set(lc(x.name), { x: c * (W + 74), y, h }); cols.set(c, y + h + 26); row.set(lc(x.name), c) }
    const lines = t.flatMap((x) => x.fks.flatMap((f) => { const a = box.get(lc(x.name)), b = box.get(lc(f.table)), p = db.tables.get(lc(f.table)); if (!a || !b || !p) return []; const y1 = a.y + 30 + (x.col(f.cols[0]!) + 0.5) * H, y2 = b.y + 30 + (p.col(f.refCols[0]!) + 0.5) * H; return a === b ? [`M${a.x + W} ${y1}h16V${y2}h-16`] : [`M${a.x} ${y1}H${a.x - 34 + ((y1 * 7) % 22) - 11}V${y2}H${b.x + W}`] }))
    return { t, box, lines, W, H, w: (Math.max(0, ...cols.keys()) + 1) * (W + 74) - 50, h: Math.max(60, ...cols.values()) - 20 }
  }, [db, version])
  if (!g.t.length) return null
  return (
    <section style={{ marginTop: 26 }}><h2 style={{ fontSize: '1.15rem' }}>How the tables connect</h2>
      <div className="scroll-x" tabIndex={0} role="region" aria-label="Table diagram"><svg viewBox={`-4 -4 ${g.w + 24} ${g.h + 8}`} style={{ width: g.w * 1.02, maxWidth: 'none', display: 'block' }} role="img" aria-label={g.t.map((t) => `${t.name}${t.fks.length ? ` points to ${t.fks.map((f) => f.table).join(' and ')}` : ''}`).join('; ')}>
        {g.lines.map((d, i) => <path key={i} d={d} fill="none" stroke="var(--rani)" strokeWidth="2.5" />)}
        {g.t.map((t) => { const b = g.box.get(t.name.toLowerCase())!; return <g key={t.name} transform={`translate(${b.x} ${b.y})`}><rect width={g.W} height={b.h} fill="var(--slab)" /><rect width={g.W} height="26" fill="var(--act)" /><text x="10" y="18.5" fontWeight="700" fontSize="15" fill="var(--act-ink)">{t.name}</text>{t.cols.map((c, i) => { const pk = t.primary?.at.includes(i), fk = t.fks.some((f) => f.cols.some((x) => x.toLowerCase() === c.name.toLowerCase())); return <g key={c.name} transform={`translate(0 ${30 + i * g.H})`}>{pk && <rect x="0" y="2" width="5" height={g.H - 4} fill="var(--pool)" />}{fk && <rect x={g.W - 5} y="2" width="5" height={g.H - 4} fill="var(--rani)" />}<text x="12" y="15" fontSize="13.5" fontWeight={pk ? 700 : 480} fill="var(--ink)">{c.name}</text><text x={g.W - 12} y="15" textAnchor="end" fontSize="11.5" fill="var(--soft)">{typeText(c.type).slice(0, 14)}</text></g> })}</g> })}
      </svg></div><p className="soft small">Turquoise marks the primary key, pink a foreign key.</p></section>
  )
}
