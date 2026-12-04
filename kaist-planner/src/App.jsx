import { useState } from 'react'
import PlannerPage from '@/features/planner/PlannerPage.jsx'
import { TERM_NAMES } from '@/features/planner/plannerData.js'
import TimetablePage from '@/features/timetable/TimetablePage.jsx'
import { plannedCourses, readPlanner, saveTimetable } from '@/features/timetable/plannerStorage.js'
import sample from '@/features/timetable/sections.sample.json'

export default function App() {
  const demo = new URLSearchParams(window.location.search).get('demo') === '1'
  // { planId, year, term } of the semester the planner opened the timetable for.
  const [timetable, setTimetable] = useState(null)

  if (timetable) {
    const { planName, courses, otherCourses } = plannedCourses(readPlanner(demo), timetable)
    return (
      <TimetablePage
        planName={planName} term={{ year: timetable.year, semester: TERM_NAMES[timetable.term] }}
        sections={sample.sections} courses={courses} otherCourses={otherCourses}
        onBack={() => setTimetable(null)}
        onApply={(sections) => {
          const saved = saveTimetable(demo, timetable, sections)
          if (saved) setTimetable(null)
          return saved
        }}
      />
    )
  }
  return <PlannerPage demo={demo} onOpenTimetableRecommendation={setTimetable} />
}
