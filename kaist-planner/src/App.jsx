import { useState } from 'react'
import PlannerPage from '@/features/planner/PlannerPage.jsx'
import { TERM_NAMES } from '@/features/planner/plannerData.js'
import TimetablePage from '@/features/timetable/TimetablePage.jsx'
import sample from '@/features/timetable/sections.sample.json'

export default function App() {
  const demo = new URLSearchParams(window.location.search).get('demo') === '1'
  // 플래너에서 [시간표 추천]을 누르면 { planId, year, term }이 들어옴
  const [timetable, setTimetable] = useState(null)

  if (timetable) {
    return (
      <TimetablePage
        term={{ year: timetable.year, semester: TERM_NAMES[timetable.term] }}
        sections={sample.sections}
        onBack={() => setTimetable(null)}
      />
    )
  }
  return <PlannerPage demo={demo} onOpenTimetableRecommendation={setTimetable} />
}
