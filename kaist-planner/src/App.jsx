import { useState } from 'react'
import { PlannerSidebar } from '@/features/planner/PlannerPanels.jsx'
import PlannerPage from '@/features/planner/PlannerPage.jsx'
import { DEMO_PROFILE, DEMO_REQUIREMENTS, TERM_NAMES } from '@/features/planner/plannerData.js'
import TimetablePage from '@/features/timetable/TimetablePage.jsx'
import {
  applyTimetable, plannedCourses, readPlanner, readTimetableForm, saveTimetableForm, selectPlan,
} from '@/features/timetable/plannerStorage.js'
import sample from '@/features/timetable/sections.sample.json'

export default function App() {
  const demo = new URLSearchParams(window.location.search).get('demo') === '1'
  const [timetable, setTimetable] = useState(null)

  if (timetable) {
    const planner = readPlanner(demo)
    const backToPlanner = () => setTimetable(null)
    const sampleTermKey = Object.keys(TERM_NAMES).find((key) => TERM_NAMES[key] === sample.term.semester)
    const sampleTerm = timetable.year === sample.term.year && timetable.term === sampleTermKey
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
          key={`${timetable.planId}-${timetable.year}-${timetable.term}`}
          planName={plannedCourses(planner, timetable).planName}
          term={{ year: timetable.year, semester: TERM_NAMES[timetable.term] }}
          sections={sampleTerm ? sample.sections : []}
          recommendedCodes={sampleTerm ? sample.recommended : []}
          sampleTermLabel={`${sample.term.year} ${sample.term.semester}`}
          onOpenSampleTerm={() => setTimetable({ ...timetable, year: sample.term.year, term: sampleTermKey })}
          loadPlan={() => plannedCourses(readPlanner(demo), timetable)}
          requirements={DEMO_REQUIREMENTS}
          creditLimit={DEMO_REQUIREMENTS.termLimit?.[timetable.term]}
          initialForm={readTimetableForm(demo, timetable)}
          onSaveForm={(form) => saveTimetableForm(demo, timetable, form)}
          onBack={backToPlanner}
          onApply={(sections, check) => {
            const outcome = applyTimetable(demo, timetable, sections, check)
            if (outcome === 'saved') backToPlanner()
            return outcome
          }}
        />
      </div>
    )
  }
  return <PlannerPage demo={demo} onOpenTimetableRecommendation={setTimetable} />
}
