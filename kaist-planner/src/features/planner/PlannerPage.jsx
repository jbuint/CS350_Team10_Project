import { useEffect, useRef, useState } from 'react'
import { MessageCircle } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Toaster } from '@/components/ui/sonner'
import {
  compareTerms, DEMO_PROFILE, DEMO_REQUIREMENTS, getCurrentTerm, initialPlanner, MAX_PLANS,
  makeTerm, newId, nextRegularTerm, normalizeCode, termLabel, TERM_NAMES,
} from './plannerData.js'
import { calculateGpa, flattenCourses, graduationProgress } from './plannerMath.js'
import { PlannerBoard } from './PlannerBoard.jsx'
import { PlannerDialog } from './PlannerDialogs.jsx'
import { PlannerRightPanel, PlannerSidebar } from './PlannerPanels.jsx'
import RecommendPanel from '../recommend/RecommendPanel.jsx'
import { insertRecommendation, recommendationsForTerm } from '../recommend/recommendStore.js'
import QnaPanel from '../qna/QnaPanel.jsx'
import TimetablePage from '../timetable/TimetablePage.jsx'
import { applyTimetable, plannedCourses } from '../timetable/plannerStorage.js'
import sectionsSample from '../timetable/sections.sample.json'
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
  account,
  startingData,
  legacyData,
  saveAccountPlan,
  onSignOut,
  signingOut,
  sessionError,
  onOpenCourseRecommendation,
  onOpenTimetableRecommendation,
  onOpenQa,
  renderGpaTab,
}) {
  const storageKey = demo ? 'kaist-planner:demo:v1' : 'kaist-planner:main:v1'
  const [data, setData] = useState(() => startingData ?? loadPlanner(storageKey, demo))
  const latest = useRef(data)
  const lastSaved = useRef(data)
  const pendingSave = useRef(null)
  const saveJob = useRef(null)
  const active = useRef(false)
  const [checkingSave, setCheckingSave] = useState(false)
  const committing = useRef(false)
  const [coursePanel, setCoursePanel] = useState(null)
  const [timetable, setTimetable] = useState(null)
  const [qnaOpen, setQnaOpen] = useState(false)

  useEffect(() => {
    active.current = true
    return () => { active.current = false }
  }, [])
  const boardScroll = useRef(null)
  const [dialog, setDialog] = useState(null)
  const [newSemesterId, setNewSemesterId] = useState(null)
  const profile = account ? { name: account.name || account.email, email: account.email } : DEMO_PROFILE
  const requirements = DEMO_REQUIREMENTS
  const currentTerm = getCurrentTerm(demo)
  const plan = data.plans.find((item) => item.id === data.activePlanId)
  const progress = graduationProgress(data.history, plan.semesters, requirements)
  const close = () => setDialog(null)

  function persistBrowser() {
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
            if (persistBrowser()) toast('플랜을 저장했어요.')
            else event.preventDefault()
          },
        },
      })
      return false
    }
  }

  async function flushAccountChanges() {
    try {
      while (active.current && (pendingSave.current || lastSaved.current !== latest.current)) {
        // Keep a failed snapshot so a retry can also recover a lost success response.
        const snapshot = pendingSave.current ?? latest.current
        pendingSave.current = snapshot
        await saveAccountPlan(snapshot)
        lastSaved.current = snapshot
        pendingSave.current = null
      }
      if (active.current) toast.dismiss('planner-save-error')
      return true
    } catch (error) {
      if (!active.current || error.code === 'session_expired' || error.code === 'account_changed') return false
      const conflict = error.code === 'planner_conflict'
      toast(error.message, {
        id: 'planner-save-error',
        duration: Infinity,
        action: conflict ? {
          label: '저장본 불러오기',
          onClick: (event) => {
            if (window.confirm('저장되지 않은 변경을 지우고 서버에서 최신 플랜을 불러올까요?')) window.location.reload()
            else event.preventDefault()
          },
        } : {
          label: '다시 시도',
          onClick: (event) => {
            event.preventDefault()
            void persistAccount()
          },
        },
      })
      return false
    }
  }

  function persistAccount() {
    saveJob.current ??= flushAccountChanges().then((saved) => {
      saveJob.current = null
      return saved && active.current && lastSaved.current !== latest.current ? persistAccount() : saved
    })
    return saveJob.current
  }

  async function signOut() {
    if (checkingSave || signingOut || committing.current) return
    setCheckingSave(true)
    try {
      const saved = await persistAccount()
      if (active.current && (saved || window.confirm('저장되지 않은 변경이 있어요. 로그아웃할까요?'))) {
        await onSignOut()
      }
    } finally {
      if (active.current) setCheckingSave(false)
    }
  }

  function importBrowserPlanner() {
    if (latest.current !== startingData) return
    if (window.confirm(`이 브라우저의 기존 플랜을 ${account.email} 계정으로 복사할까요?`)) {
      update(() => legacyData)
    }
  }

  async function commitFeature(transform) {
    if (committing.current || checkingSave || signingOut) return 'failed'
    committing.current = true
    try {
      if (saveAccountPlan && !(await persistAccount())) return 'failed'
      if (!active.current) return 'failed'
      const result = transform(latest.current)
      if (result.status !== 'saved') return result.status
      if (saveAccountPlan) await saveAccountPlan(result.data)
      else localStorage.setItem(storageKey, JSON.stringify(result.data))
      latest.current = result.data
      lastSaved.current = result.data
      if (active.current) setData(result.data)
      return 'saved'
    } catch (error) {
      if (error.code === 'planner_conflict') {
        toast('다른 탭이나 기기에서 플랜이 바뀌었습니다. 저장본을 새로 불러와 주세요.', {
          action: { label: '새로고침', onClick: () => window.location.reload() },
        })
        return 'stale'
      }
      return 'failed'
    } finally {
      committing.current = false
    }
  }

  function update(transform) {
    if (committing.current || checkingSave || signingOut) {
      toast('플랜을 저장하는 중입니다.')
      return
    }
    const next = transform(latest.current)
    if (next === latest.current) return
    latest.current = next
    setData(next)
    if (saveAccountPlan) void persistAccount()
    else persistBrowser()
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
      ...(copy && plan.targetGpa != null ? { targetGpa: plan.targetGpa } : {}),
      semesters: copy ? structuredClone(plan.semesters) : [currentTerm],
    }
    update((previous) => (
      previous.plans.length < MAX_PLANS
        ? { ...previous, activePlanId: next.id, plans: [...previous.plans, next] }
        : previous
    ))
    setNewSemesterId(null)
    setCoursePanel(null)
    setTimetable(null)
    close()
  }

  function navigate(screen, semester = currentTerm, slot) {
    const context = { planId: plan.id, year: semester.year, term: semester.term, slot }
    const callbacks = { recommendation: onOpenCourseRecommendation, timetable: onOpenTimetableRecommendation, qa: onOpenQa }
    if (callbacks[screen]) return callbacks[screen](context)
    if (screen === 'recommendation') setCoursePanel(context)
    if (screen === 'timetable') {
      setCoursePanel(null)
      setTimetable(context)
    }
    if (screen === 'qa') setQnaOpen(true)
  }

  async function applySchedule(sections, check) {
    const status = await commitFeature((snapshot) => {
      if (!demo || timetable.year !== sectionsSample.term.year || TERM_NAMES[timetable.term] !== sectionsSample.term.semester) {
        return { status: 'invalid' }
      }
      return applyTimetable(snapshot, timetable, sections, { ...check, offering: sectionsSample.sections })
    })
    if (status === 'saved' && active.current) setTimetable(null)
    return status
  }

  const actions = {
    addSemester, deleteSemester, confirmDelete, addCourse, move, remove, createPlan, navigate,
    search: (semesterId, slot) => {
      const semester = plan.semesters.find((item) => item.id === semesterId)
      if (!semester) return
      if (compareTerms(semester, currentTerm) < 0) setDialog({ kind: 'search', semesterId, slot })
      else navigate('recommendation', semester, slot ? { ...slot, semesterId } : undefined)
    },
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

  const sampleTermKey = Object.keys(TERM_NAMES).find((key) => TERM_NAMES[key] === sectionsSample.term.semester)
  const canUseSample = demo && timetable?.year === sectionsSample.term.year && timetable?.term === sampleTermKey
  const timetableTerm = timetable && makeTerm(timetable.year, timetable.term)
  const timetableForm = timetableTerm && plan.timetableForms?.[timetableTerm.id]
  const timetableRecommendationCodes = canUseSample ? recommendationsForTerm(
    data, plan.id, timetableTerm, requirements, plan.recommendationPreferences,
  ).result.recommendedCodes : []
  const timetableCandidates = timetableRecommendationCodes.filter((code) => sectionsSample.sections.some((section) => section.code === code))

  return (
    <div className={timetable ? 'planner-layout timetable-layout' : 'planner-layout'}>
      <PlannerSidebar
        profile={profile} plans={data.plans} activePlanId={plan.id}
        onSignOut={onSignOut ? signOut : undefined} signingOut={checkingSave || signingOut} sessionError={sessionError}
        onImport={legacyData && data === startingData ? importBrowserPlanner : undefined}
        onSwitch={(id) => {
          update((previous) => ({ ...previous, activePlanId: id }))
          setCoursePanel(null)
          setTimetable(null)
          setNewSemesterId(null)
        }}
        onCreate={() => setDialog({ kind: 'new-plan' })}
        onUpload={() => setDialog({ kind: 'upload' })}
      />
      {timetable ? (
        <TimetablePage
          key={`${timetable.planId}:${timetableTerm.id}`}
          planName={plan.name} term={{ year: timetable.year, semester: TERM_NAMES[timetable.term] }}
          sections={canUseSample ? sectionsSample.sections : []}
          sourceLabel={canUseSample ? '시연용 데이터' : undefined}
          recommendedCodes={canUseSample ? [...new Set([...timetableCandidates, ...sectionsSample.recommended])] : []}
          sampleTermLabel={demo ? `${sectionsSample.term.year} ${sectionsSample.term.semester}` : undefined}
          onOpenSampleTerm={demo && !canUseSample ? () => setTimetable({ ...timetable, year: sectionsSample.term.year, term: sampleTermKey }) : undefined}
          demoLink={demo ? undefined : '/planner?demo=1'}
          loadPlan={() => plannedCourses(latest.current, timetable)}
          requirements={requirements}
          creditLimit={requirements.termLimit[timetable.term]}
          initialForm={timetableForm}
          onSaveForm={(form) => updatePlan(timetable.planId, (item) => ({
            ...item, timetableForms: { ...item.timetableForms, [timetableTerm.id]: form },
          }))}
          onBack={() => setTimetable(null)} onApply={applySchedule}
          onOpenQa={() => navigate('qa', timetableTerm)}
        />
      ) : (
        <>
          <main className="planner-main">
            <header className="planner-page-header">
              <div>
                <h1>{plan.name}</h1>
                {(!account || demo) && <p>{DEMO_PROFILE.admissionYear}학번 요람 기준 · {DEMO_PROFILE.programLabel}</p>}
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
            onTarget={(targetGpa) => updatePlan(plan.id, (item) => ({ ...item, targetGpa }))}
          />
        </>
      )}
      {coursePanel?.planId === plan.id && (
        <RecommendPanel
          key={`${coursePanel.planId}:${coursePanel.year}:${coursePanel.term}:${coursePanel.slot?.id ?? ''}`}
          snapshot={data} context={coursePanel} demo={demo} requirements={requirements}
          onClose={() => setCoursePanel(null)}
          onSavePreferences={(preferences) => updatePlan(plan.id, (item) => ({ ...item, recommendationPreferences: preferences }))}
          onCommit={(input) => commitFeature((snapshot) => (
            input.expected && snapshot !== input.expected ? { status: 'stale' } : insertRecommendation(snapshot, input)
          ))}
        />
      )}
      <QnaPanel
        key={plan.id} open={qnaOpen} planName={plan.name} term={termLabel(timetableTerm ?? currentTerm)}
        progress={progress} gpa={calculateGpa(data.history, plan.semesters)} onClose={() => setQnaOpen(false)}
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
