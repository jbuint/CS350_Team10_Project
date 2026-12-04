import { useState } from 'react'
import PlannerPage from '@/features/planner/PlannerPage.jsx'
import QnaPanel from '@/features/qna/QnaPanel.jsx'

export default function App() {
  const demo = new URLSearchParams(window.location.search).get('demo') === '1'
  const [qnaOpen, setQnaOpen] = useState(false)
  return (
    <>
      <PlannerPage demo={demo} onOpenQa={() => setQnaOpen(true)} />
      {qnaOpen && <QnaPanel onClose={() => setQnaOpen(false)} />}
    </>
  )
}