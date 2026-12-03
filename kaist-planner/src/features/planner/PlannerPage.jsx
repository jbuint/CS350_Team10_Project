import { useRef, useState } from 'react'
import { MessageCircle } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Toaster } from '@/components/ui/sonner'
import {
  compareTerms, DEMO_PROFILE, DEMO_REQUIREMENTS, getCurrentTerm, initialPlanner, MAX_PLANS,
  newId, nextRegularTerm, normalizeCode,
} from './plannerData.js'
import { flattenCourses, graduationProgress } from './plannerMath.js'
import { PlannerBoard } from './PlannerBoard.jsx'
import { PlannerDialog } from './PlannerDialogs.jsx'
import { PlannerRightPanel, PlannerSidebar } from './PlannerPanels.jsx'
import './planner.css'

function loadPlanner(key, demo) {
  try {
    const value = JSON.parse(localStorage.getItem(key))
    if (value?.version === 1 && Array.isArray(value.history)
        && value.plans?.some((plan) => plan.id === value.activePlanId)
        && value.plans.every((plan) => Array.isArray(plan.semesters))) {
      return value
    }
  } catch {
    // The planner can still open when browser storage is unavailable.
  }
  return initialPlanner(demo)
}

export default function PlannerPage({
  demo = false,
  onOpenCourseRecommendation,
  onOpenTimetableRecommendation,
  onOpenQa,
  renderGpaTab,
}) {
  const storageKey = demo ? 'kaist-planner:demo:v1' : 'kaist-planner:main:v1'
  const [data, setData] = useState(() => loadPlanner(storageKey, demo))
  const latest = useRef(data)
  const boardScroll = useRef(null)
  const [dialog, setDialog] = useState(null)
  const [newSemesterId, setNewSemesterId] = useState(null)
  const profile = DEMO_PROFILE
  const requirements = DEMO_REQUIREMENTS
  const currentTerm = getCurrentTerm(demo)
  const plan = data.plans.find((item) => item.id === data.activePlanId)
  const progress = graduationProgress(data.history, plan.semesters, requirements)
  const close = () => setDialog(null)

  function persist() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(latest.current))
      toast.dismiss('planner-save-error')
      return true
    } catch {
      toast('이 브라우저에 저장하지 못했어요.', {
        id: 'planner-save-error',
        duration: Infinity,
        action: {
          label: '다시 시도',
          onClick: (event) => {
            if (persist()) toast('플랜을 저장했어요.')
            else event.preventDefault()
          },
        },
      })
      return false
    }
  }

  function update(transform) {
    const next = transform(latest.current)
    if (next === latest.current) return
    latest.current = next
    setData(next)
    persist()
  }

  function updatePlan(planId, transform) {
    update((previous) => ({
      ...previous,
      plans: previous.plans.map((item) => item.id === planId ? transform(item) : item),
    }))
  }

  function updateSemesters(transform, planId = plan.id) {
    updatePlan(planId, (previous) => ({ ...previous, semesters: transform(previous.semesters) }))
  }

  function updateCourses(semesters, semesterId, transform) {
    return semesters.map((semester) => (
      semester.id === semesterId ? { ...semester, courses: transform(semester.courses) } : semester
    ))
  }

  function addSemester(requested) {
    const next = requested ?? nextRegularTerm([...plan.semesters, currentTerm].sort(compareTerms).at(-1))
    if (plan.semesters.some((semester) => semester.id === next.id)) return
    updateSemesters((semesters) => [...semesters, next].sort(compareTerms))
    setNewSemesterId(next.id)
    requestAnimationFrame(() => {
      const target = boardScroll.current?.querySelector('[data-new="true"]')
      if (target) target.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    })
  }

  function confirmDelete(semesterId) {
    if (semesterId !== currentTerm.id && plan.semesters.length > 1) updateSemesters((semesters) => semesters.filter((semester) => semester.id !== semesterId))
    close()
  }

  function deleteSemester(semester) {
    if (semester.courses.length) setDialog({ kind: 'delete-term', semester })
    else confirmDelete(semester.id)
  }

  function addCourse(semesterId, course, slotId) {
    if (flattenCourses(plan.semesters).some((item) => normalizeCode(item.code) === normalizeCode(course.code))) {
      toast('이미 이 플랜에 담은 과목이에요.')
      return
    }
    const newCourse = { ...course, id: newId(), grade: '' }
    updateSemesters((semesters) => updateCourses(semesters, semesterId, (courses) => (
      slotId ? courses.map((item) => item.id === slotId ? newCourse : item) : [...courses, newCourse]
    )))
    close()
  }

  function move(fromId, toId, courseId) {
    if (fromId === toId || toId === currentTerm.id) return
    updateSemesters((semesters) => {
      const course = semesters.find((semester) => semester.id === fromId)?.courses.find((item) => item.id === courseId)
      if (!course || !semesters.some((semester) => semester.id === toId)) return semesters
      const withoutCourse = updateCourses(semesters, fromId, (courses) => courses.filter((item) => item.id !== courseId))
      return updateCourses(withoutCourse, toId, (courses) => [...courses, course])
    })
  }

  function remove(semesterId, course) {
    const origin = plan.semesters.find((semester) => semester.id === semesterId)
    const index = origin.courses.findIndex((item) => item.id === course.id)
    if (index < 0) return
    const planId = plan.id
    updateSemesters((semesters) => updateCourses(semesters, semesterId, (courses) => courses.filter((item) => item.id !== course.id)))
    toast(`계획에서 뺌: ${course.title}`, {
      action: {
        label: '되돌리기',
        onClick: () => {
          const owner = latest.current.plans.find((item) => item.id === planId)
          if (!owner?.semesters.some((semester) => semester.id === semesterId)) {
            toast('이 과목이 들어 있던 학기가 삭제됐어요.')
            return
          }
          if (flattenCourses(owner.semesters).some((item) => normalizeCode(item.code) === normalizeCode(course.code))) {
            toast('이미 이 플랜에 담은 과목이에요.')
            return
          }
          updateSemesters((semesters) => updateCourses(semesters, semesterId, (courses) => (
            [...courses.slice(0, index), course, ...courses.slice(index)]
          )), planId)
        },
      },
    })
  }

  function createPlan(name, copy) {
    const next = {
      id: newId(),
      name,
      semesters: copy ? structuredClone(plan.semesters) : [currentTerm],
    }
    update((previous) => (
      previous.plans.length < MAX_PLANS
        ? { ...previous, activePlanId: next.id, plans: [...previous.plans, next] }
        : previous
    ))
    setNewSemesterId(null)
    close()
  }

  function navigate(screen, semester = currentTerm) {
    const callbacks = { recommendation: onOpenCourseRecommendation, timetable: onOpenTimetableRecommendation, qa: onOpenQa }
    const labels = { recommendation: '과목 추천', timetable: '시간표 추천', qa: '학사 Q&A' }
    const handler = callbacks[screen]
    if (handler) handler({ planId: plan.id, year: semester.year, term: semester.term })
    else toast(`${labels[screen]} 화면이 아직 연결되지 않았어요.`)
  }

  const actions = {
    addSemester, deleteSemester, confirmDelete, addCourse, move, remove, createPlan, navigate,
    search: (semesterId, slot) => setDialog({ kind: 'search', semesterId, slot }),
    grade: (semesterId, courseId, grade) => updateSemesters((semesters) => updateCourses(
      semesters, semesterId, (courses) => courses.map((course) => course.id === courseId ? { ...course, grade } : course),
    )),
    saveEnglish: (english) => {
      update((previous) => ({ ...previous, english }))
      close()
    },
    replaceHistory: (history) => {
      update((previous) => ({ ...previous, history, historySource: 'xlsx' }))
      close()
      toast('이수 기록을 교체했어요.')
    },
  }

  return (
    <div className="planner-layout">
      <PlannerSidebar
        profile={profile} plans={data.plans} activePlanId={plan.id}
        onSwitch={(id) => {
          update((previous) => ({ ...previous, activePlanId: id }))
          setNewSemesterId(null)
        }}
        onCreate={() => setDialog({ kind: 'new-plan' })}
        onUpload={() => setDialog({ kind: 'upload' })}
      />
      <main className="planner-main">
        <header className="planner-page-header">
          <div>
            <h1>{plan.name}</h1>
            <p>{profile.admissionYear}학번 요람 기준 · {profile.programLabel}</p>
          </div>
          <div className="planner-quick-actions">
            <Button size="lg" variant="outline" onClick={() => navigate('recommendation')}>과목 추천 받기</Button>
            <Button size="lg" onClick={() => navigate('timetable')}>시간표 추천</Button>
          </div>
        </header>
        <PlannerBoard
          key={plan.id} scrollRef={boardScroll} plan={plan} history={data.history} historySource={data.historySource}
          currentTermId={currentTerm.id} requirements={requirements} newSemesterId={newSemesterId}
          actions={actions}
        />
        <Button type="button" className="planner-qa" onClick={() => navigate('qa')} aria-label="학사 Q&A">
          <MessageCircle className="size-4" aria-hidden="true" /> 학사 Q&A
        </Button>
      </main>
      <PlannerRightPanel
        plan={plan} history={data.history} progress={progress} requirements={requirements}
        english={data.english} onEnglish={() => setDialog({ kind: 'english' })}
        onRequired={(requiredCode) => setDialog({ kind: 'search', requiredCode })}
        renderGpaTab={renderGpaTab}
      />
      {dialog && (
        <PlannerDialog
          key={dialog.kind} dialog={dialog} close={close} plan={plan} rules={requirements}
          english={data.english} actions={actions} defaultName={`플랜 ${String.fromCharCode(65 + data.plans.length)}`}
        />
      )}
      <Toaster
        position="bottom-center" theme="dark" offset={{ bottom: '64px' }}
        toastOptions={{ className: 'planner-toast' }}
      />
    </div>
  )
}
