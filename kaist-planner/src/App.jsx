import { useState } from 'react'
import PlannerPage from '@/features/planner/PlannerPage.jsx'
import RecommendPanel from '@/features/recommend/RecommendPanel.jsx'

export default function App() {
  const demo = new URLSearchParams(window.location.search).get('demo') === '1'
  const [recommend, setRecommend] = useState(null)
  const [plannerKey, setPlannerKey] = useState(0)
  return (
    <>
      <PlannerPage key={plannerKey} demo={demo} onOpenCourseRecommendation={setRecommend} />
      {recommend && (
        <RecommendPanel
          context={recommend}
          demo={demo}
          onClose={() => setRecommend(null)}
          onAdded={() => setPlannerKey((key) => key + 1)}
        />
      )}
    </>
  )
}