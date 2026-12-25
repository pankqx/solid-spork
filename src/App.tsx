import { lazy, Suspense, useEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Frame, useNight } from '@/ui/frame'
const Landing = lazy(() => import('@/pages/Landing')), CourseMap = lazy(() => import('@/pages/Map')), Step = lazy(() => import('@/pages/Step')), LabPage = lazy(() => import('@/pages/LabPage')), Dip = lazy(() => import('@/pages/Dip')), Practice = lazy(() => import('@/pages/Practice')), NotFound = lazy(() => import('@/pages/NotFound'))
const ProblemPage = lazy(() => import('@/pages/Practice').then((m) => ({ default: m.ProblemPage })))
const more = (n: 'Tools' | 'Tool' | 'Projects' | 'Project' | 'Phrasebook' | 'You' | 'About' | 'Privacy') => lazy(() => import('@/pages/More').then((m) => ({ default: m[n] })))
const Tools = more('Tools'), Tool = more('Tool'), Projects = more('Projects'), Project = more('Project'), Phrasebook = more('Phrasebook'), You = more('You'), About = more('About'), Privacy = more('Privacy')

export default function App() {
  const night = useNight()
  useEffect(() => { document.documentElement.dataset.theme = night ? 'night' : 'day'; document.querySelector('meta[name=theme-color]')?.setAttribute('content', night ? '#130816' : '#4a1440') }, [night])
  const wait = <p className="soft" role="status" style={{ padding: 24 }}>Loading…</p>
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <Suspense fallback={wait}><Routes>
        <Route path="/" element={<Landing />} />
        <Route path="*" element={<Frame><Suspense fallback={wait}><Routes>
          <Route path="map" element={<CourseMap />} /><Route path="step/:level/:step" element={<Step />} /><Route path="lab" element={<LabPage />} /><Route path="dip" element={<Dip />} />
          <Route path="practice" element={<Practice />} /><Route path="practice/:id" element={<ProblemPage />} /><Route path="tools" element={<Tools />} /><Route path="tools/:name" element={<Tool />} />
          <Route path="projects" element={<Projects />} /><Route path="projects/:slug" element={<Project />} /><Route path="phrasebook" element={<Phrasebook />} /><Route path="you" element={<You />} /><Route path="about" element={<About />} /><Route path="privacy" element={<Privacy />} />
          <Route path="course" element={<Navigate to="/map" replace />} /><Route path="*" element={<NotFound />} />
        </Routes></Suspense></Frame>} />
      </Routes></Suspense>
    </BrowserRouter>
  )
}
