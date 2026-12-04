import { useState } from 'react'
import { PlannerSidebar } from '@/features/planner/PlannerPanels.jsx'
import PlannerPage from '@/features/planner/PlannerPage.jsx'
import { DEMO_PROFILE, TERM_NAMES } from '@/features/planner/plannerData.js'
import TimetablePage from '@/features/timetable/TimetablePage.jsx'
import { plannedCourses, readPlanner, saveTimetable, selectPlan } from '@/features/timetable/plannerStorage.js'
import sample from '@/features/timetable/sections.sample.json'

export default function App() {
  const demo = new URLSearchParams(window.location.search).get('demo') === '1'
  // { planId, year, term } of the semester the planner opened the timetable for.
  const [timetable, setTimetable] = useState(null)

  if (timetable) {
    const planner = readPlanner(demo)
    const { planName, courses, otherCourses } = plannedCourses(planner, timetable)
    const backToPlanner = () => setTimetable(null)
    return (
      <div className="planner-layout timetable-layout">
        <PlannerSidebar
          profile={DEMO_PROFILE} plans={planner.plans} activePlanId={timetable.planId}
          onSwitch={(planId) => {
            selectPlan(demo, planId)
            backToPlanner()
          }}
          onCreate={backToPlanner} onUpload={backToPlanner}
        />
        <TimetablePage
          planName={planName} term={{ year: timetable.year, semester: TERM_NAMES[timetable.term] }}
          sections={sample.sections} courses={courses} otherCourses={otherCourses}
          onBack={backToPlanner}
          onApply={(sections) => {
            const saved = saveTimetable(demo, timetable, sections)
            if (saved) backToPlanner()
            return saved
          }}
        />
      </div>
    )
  }
  return <PlannerPage demo={demo} onOpenTimetableRecommendation={setTimetable} />
}
