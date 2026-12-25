import { useEffect, useRef, useState } from 'react'
import { WellPlan } from '@/ui/art'
import type { Well } from './scene'

/** The 3D well behind the landing page. Falls back to a drawing where WebGL is missing. */
export function WellCanvas({ night }: { night: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null), well = useRef<Well | null>(null), [flat, setFlat] = useState(false)
  useEffect(() => {
    let frame = 0, alive = true, still = matchMedia('(prefers-reduced-motion: reduce)').matches, smooth = -1
    const at = () => Math.min(1, scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight))
    let resize = () => {}, scroll = () => {}
    import('./scene').then(({ buildWell }) => {
      if (!alive || !ref.current) return
      try { well.current = buildWell(ref.current, night, still) } catch { setFlat(true); return }
      const w = well.current
      resize = () => { w.resize(); w.draw(at(), performance.now() / 1000) }
      const tick = (now: number) => { frame = requestAnimationFrame(tick); if (document.hidden) return; const t = at(); smooth = smooth < 0 ? t : smooth + (t - smooth) * 0.09; w.draw(smooth, now / 1000) }
      if (still) { scroll = () => w.draw(at(), 0); addEventListener('scroll', scroll, { passive: true }); w.draw(at(), 0) } else frame = requestAnimationFrame(tick)
      addEventListener('resize', resize)
      document.documentElement.dataset.well = 'ready'
    }, () => setFlat(true))
    return () => { alive = false; cancelAnimationFrame(frame); removeEventListener('resize', resize); removeEventListener('scroll', scroll); well.current?.dispose(); well.current = null; delete document.documentElement.dataset.well }
  }, []) // eslint-disable-line
  useEffect(() => { well.current?.theme(night); well.current?.draw(Math.min(1, scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight)), 0) }, [night])
  return <div className="wellbox" aria-hidden="true">{flat ? <WellPlan className="wellflat" rings={11} /> : <canvas ref={ref} />}</div>
}
