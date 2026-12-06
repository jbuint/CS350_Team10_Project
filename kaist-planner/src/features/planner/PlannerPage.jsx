import { useEffect, useMemo, useRef, useState } from 'react'
import { MessageCircle } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Toaster } from '@/components/ui/sonner'
import {
  catalog, compareTerms, DEMO_PROFILE, getCurrentTerm, initialPlanner, MAX_PLANS,
  makeTerm, newId, nextRegularTerm, normalizeCode, refreshDemoCourses, termLabel, TERM_NAMES,
} from './plannerData.js'
import { calculateGpa, flattenCourses, graduationProgress } from './plannerMath.js'
import { PlannerBoard } from './PlannerBoard.jsx'
import { PlannerDialog } from './PlannerDialogs.jsx'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { academicRequirements, DEMO_ACADEMIC_PROFILE, TRACK_LABELS } from './academicRequirements.js'
import AcademicProfileDialog from './AcademicProfileDialog.jsx'
import PlannerGpaTab from './PlannerGpaTab.jsx'
import ManualGradeDialog from './ManualGradeDialog.jsx'
import { changeManualHistory } from './manualHistory.js'
import { mergePlannerChanges } from '../../../shared/plannerMerge.js'
import { PlannerRightPanel, PlannerSidebar } from './PlannerPanels.jsx'
import RecommendPanel from '../recommend/RecommendPanel.jsx'
import { insertRecommendation, recommendationsForTerm } from '../recommend/recommendStore.js'
import QnaPanel from '../qna/QnaPanel.jsx'
import TimetablePage from '../timetable/TimetablePage.jsx'
import { applyTimetable, plannedCourses } from '../timetable/plannerStorage.js'
import useTermOffering from './useTermOffering.js'
import { courseKey, evaluate, fromAcademicProfile, recognitions, trackLabel } from '../requirements/requirements.js'
import ruleData from '../requirements/rules.json'
import './planner.css'

const trackById = new Map(ruleData.tracks.map((track) => [track.id, track]))

// "2023학번 · 기계공학과 주전공 + 전산학부 복수전공", or the saved single track when the full list is missing.
function profileSummary(profile, graduation) {
  if (!graduation) {
    const secondary = profile.secondaryMajor ? ` ${profile.secondaryMajor}` : ''
    return `${profile.admissionYear}학번 · ${profile.major} · ${TRACK_LABELS[profile.track]}${secondary}`
  }
  const names = graduation.tracks.map((item) => (trackById.has(item.id) ? trackLabel(trackById.get(item.id)) : item.id))
  return `${graduation.admissionYear}학번 · ${names.join(' + ')}`
}

// Course names and terms for the requirement detail list, keyed like the evaluation.
function coursesByKey(history, semesters) {
  const entries = [...history.map((semester) => [semester, false]), ...semesters.map((semester) => [semester, true])]
  return new Map(entries.flatMap(([semester, planned]) => semester.courses.map((course) => {
    const key = courseKey(semester, course)
    return [key, { key, title: course.title, term: termLabel(semester), planned }]
  })))
}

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
  const [initialData] = useState(() => {
    const original = startingData ?? loadPlanner(storageKey, demo)
    return demo ? refreshDemoCourses(original) : original
  })
  const [data, setData] = useState(initialData)
  const latest = useRef(data)
  const lastSaved = useRef(data)
  const saveJob = useRef(null)
  const active = useRef(false)
  const [checkingSave, setCheckingSave] = useState(false)
  const committing = useRef(false)
  const [coursePanel, setCoursePanel] = useState(null)
  const [timetable, setTimetable] = useState(null)
  const offering = useTermOffering(timetable, demo)
  const [qnaOpen, setQnaOpen] = useState(false)
  const [view, setView] = useState('planner')
  const [editingProfile, setEditingProfile] = useState(false)

  useEffect(() => {
    active.current = true
    function warnIfUnsaved(event) {
      if (lastSaved.current === latest.current && !committing.current) return
      event.preventDefault()
      event.returnValue = true
    }
    window.addEventListener('beforeunload', warnIfUnsaved)
    return () => {
      active.current = false
      window.removeEventListener('beforeunload', warnIfUnsaved)
    }
  }, [])
  const boardScroll = useRef(null)
  const [dialog, setDialog] = useState(null)
  const [newSemesterId, setNewSemesterId] = useState(null)
  const profile = account ? { name: account.name || account.email, email: account.email } : DEMO_PROFILE
  const academicProfile = data.academicProfile ?? (demo ? DEMO_ACADEMIC_PROFILE : null)
  const initialSetup = Boolean(account && !academicProfile)
  const requirements = academicRequirements(academicProfile)
  const currentTerm = getCurrentTerm(demo)
  const plan = data.plans.find((item) => item.id === data.activePlanId)
  const progress = graduationProgress(data.history, plan.semesters, requirements)
  // Bulletin rules for the admission year and every chosen track; the table above still drives recommendations.
  const graduation = useMemo(() => fromAcademicProfile(academicProfile, ruleData.tracks), [academicProfile])
  const evaluation = useMemo(
    () => graduation && evaluate(graduation, data.history, plan.semesters, ruleData, catalog),
    [graduation, data.history, plan.semesters],
  )
  const recognized = useMemo(() => evaluation && recognitions(evaluation), [evaluation])
  const courses = useMemo(() => coursesByKey(data.history, plan.semesters), [data.history, plan.semesters])
  const gpa = calculateGpa(data.history, plan.semesters, academicProfile?.major)
  const close = () => setDialog(null)

  async function saveAcademicProfile(next) {
    // First-time setup is also when a legacy browser import would be offered.
    const status = await commitFeature((snapshot) => ({ status: 'saved', data: { ...snapshot, academicProfile: next } }))
    if (status === 'saved') setEditingProfile(false)
    return status
  }

  function persistBrowser() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(latest.current))
      lastSaved.current = latest.current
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
      while (active.current && lastSaved.current !== latest.current) {
        const snapshot = latest.current
        const saved = await saveAccountPlan(snapshot, lastSaved.current)
        lastSaved.current = saved
        if (!active.current) return false
        if (latest.current === snapshot) {
          latest.current = saved
        } else if (saved !== snapshot) {
          latest.current = mergePlannerChanges(snapshot, latest.current, saved, 'local').data
        }
        setData(latest.current)
      }
      if (active.current) toast.dismiss('planner-save-error')
      return true
    } catch (error) {
      if (!active.current || error.code === 'session_expired' || error.code === 'account_changed') return false
      toast(error.message, {
        id: 'planner-save-error',
        duration: Infinity,
        action: {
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
    if (checkingSave || signingOut || committing.current || !onSignOut) return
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
    if (latest.current.history !== initialData.history || latest.current.plans !== initialData.plans) return
    if (window.confirm(`이 브라우저의 기존 플랜을 ${account.email} 계정으로 복사할까요?`)) {
      update((previous) => ({ ...(demo ? refreshDemoCourses(legacyData) : legacyData), academicProfile: previous.academicProfile }))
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
      const saved = saveAccountPlan ? await saveAccountPlan(result.data, lastSaved.current) : result.data
      if (!saveAccountPlan) localStorage.setItem(storageKey, JSON.stringify(saved))
      latest.current = saved
      lastSaved.current = saved
      if (active.current) setData(saved)
      return 'saved'
    } catch (error) {
      return error.code === 'planner_conflict' ? 'stale' : 'failed'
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
    if (semesterId !== currentTerm.id) {
      updateSemesters((semesters) => semesters.length > 1
        ? semesters.filter((semester) => semester.id !== semesterId) : semesters)
    }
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
      const rescheduled = { ...course }
      delete rescheduled.meetings
      delete rescheduled.offeringSource
      delete rescheduled.section
      return updateCourses(withoutCourse, toId, (courses) => [...courses, rescheduled])
    })
  }

  function remove(semesterId, course) {
    const origin = plan.semesters.find((semester) => semester.id === semesterId)
    const index = origin?.courses.findIndex((item) => item.id === course.id) ?? -1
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
          if (flattenCourses(owner.semesters).some((item) => item.id === course.id
              || (!course.placeholder && !item.placeholder && normalizeCode(item.code) === normalizeCode(course.code)))) {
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
      if (!offering?.sections.length) return { status: 'invalid' }
      return applyTimetable(snapshot, timetable, sections, {
        ...check, offering: offering.sections,
        source: { ...offering.source, kind: offering.kind },
      })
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
    replaceHistory: async (history) => {
      const status = await commitFeature((previous) => ({ status: 'saved', data: { ...previous, history, historySource: 'xlsx' } }))
      if (status === 'saved') {
        close()
        toast('이수 기록을 저장했어요.')
      }
      return status
    },
  }

  const timetableTerm = timetable && makeTerm(timetable.year, timetable.term)
  const timetableForm = timetableTerm && plan.timetableForms?.[timetableTerm.id]
  const timetableCodes = offering?.sections.length ? recommendationsForTerm(
    data, plan.id, timetableTerm, requirements, plan.recommendationPreferences, null, offering, true,
  ).result.recommendedCodes : []

  return (
    <div className={timetable ? 'planner-layout timetable-layout' : 'planner-layout'}>
      <PlannerSidebar
        profile={profile} plans={data.plans} activePlanId={plan.id}
        onSignOut={onSignOut ? signOut : undefined} signingOut={checkingSave || signingOut} sessionError={sessionError}
        onImport={legacyData && data.history === initialData.history && data.plans === initialData.plans ? importBrowserPlanner : undefined}
        onEditProfile={() => setEditingProfile(true)}
        onSwitch={(id) => {
          update((previous) => ({ ...previous, activePlanId: id }))
          setCoursePanel(null)
          setTimetable(null)
          setNewSemesterId(null)
        }}
        onCreate={() => setDialog({ kind: 'new-plan' })}
        onUpload={() => setDialog({ kind: 'upload' })}
      />
      {timetable ? (offering.loading || offering.error ? (
        <main className="timetable-page">
          <button type="button" className="timetable-back" onClick={() => setTimetable(null)}>← 플래너로 돌아가기</button>
          <h1>시간표 추천</h1>
          {offering.error ? (
            <div role="alert">
              <p>개설 자료를 읽지 못했어요.</p>
              <Button type="button" variant="outline" onClick={offering.retry}>다시 시도</Button>
            </div>
          ) : <p role="status">개설 자료 불러오는 중…</p>}
        </main>
      ) : (
        <TimetablePage
          key={`${timetable.planId}:${timetableTerm.id}`}
          planName={plan.name} term={{ year: timetable.year, semester: TERM_NAMES[timetable.term] }}
          sections={offering.sections}
          sourceLabel={offering.label}
          projected={offering.kind === 'projected'}
          recommendedCodes={timetableCodes}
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
      )) : (
        <>
          <main className="planner-main">
            <header className="planner-page-header">
              <div>
                <h1>{plan.name}</h1>
                {academicProfile && (
                  <button type="button" className="planner-text-button planner-graduation" onClick={() => setEditingProfile(true)}>
                    {profileSummary(academicProfile, graduation)}
                  </button>
                )}
              </div>
              <div className="planner-quick-actions">
                <Button size="lg" variant="outline" onClick={() => navigate('recommendation')}>과목 추천 받기</Button>
                <Button size="lg" onClick={() => navigate('timetable')}>시간표 추천</Button>
              </div>
            </header>
            <Tabs value={view} onValueChange={setView} className="planner-main-tabs">
              <TabsList variant="line" aria-label="플래너 화면">
                <TabsTrigger value="planner">플래너</TabsTrigger>
                <TabsTrigger value="gpa">GPA</TabsTrigger>
              </TabsList>
              <TabsContent value="planner">
                <PlannerBoard
                  key={plan.id} scrollRef={boardScroll} plan={plan} history={data.history} historySource={data.historySource}
                  currentTermId={currentTerm.id} requirements={requirements} recognized={recognized} newSemesterId={newSemesterId}
                  actions={actions}
                />
              </TabsContent>
              <TabsContent value="gpa">
                {renderGpaTab ? renderGpaTab({ history: data.history, plan }) : (
                  <PlannerGpaTab key={plan.id} history={data.history} plan={plan} values={gpa}
                    onUpload={() => setDialog({ kind: 'upload' })}
                    onManual={(record) => setDialog({ kind: 'manual-grade', record })}
                    onTarget={(targetGpa) => updatePlan(plan.id, (item) => ({ ...item, targetGpa }))} />
                )}
              </TabsContent>
            </Tabs>
            <Button type="button" className="planner-qa" onClick={() => navigate('qa')} aria-label="학사 Q&A">
              <MessageCircle className="size-4" aria-hidden="true" /> 학사 Q&A
            </Button>
          </main>
          <PlannerRightPanel
            values={gpa} progress={progress} requirements={requirements} evaluation={evaluation} courses={courses}
            english={data.english} onEnglish={() => setDialog({ kind: 'english' })}
            onRequired={(requiredCode) => setDialog({ kind: 'search', requiredCode })}
            onGpa={() => setView('gpa')}
            summary={academicProfile && `${profileSummary(academicProfile, graduation)} · KAIST 학사요람 기준`}
            onEditProfile={() => setEditingProfile(true)}
          />
        </>
      )}
      {coursePanel?.planId === plan.id && (
        <RecommendPanel
          key={`${coursePanel.planId}:${coursePanel.year}:${coursePanel.term}:${coursePanel.slot?.id ?? ''}`}
          snapshot={data} context={coursePanel} demo={demo} requirements={requirements} academicProfile={academicProfile}
          onClose={() => setCoursePanel(null)}
          onSavePreferences={(preferences) => updatePlan(plan.id, (item) => ({ ...item, recommendationPreferences: preferences }))}
          onCommit={(input) => commitFeature((snapshot) => (
            input.expected && snapshot !== input.expected ? { status: 'stale' } : insertRecommendation(snapshot, input)
          ))}
        />
      )}
      <QnaPanel
        key={plan.id} open={qnaOpen} planName={plan.name} term={termLabel(timetableTerm ?? currentTerm)}
        progress={progress} gpa={gpa} onClose={() => setQnaOpen(false)}
      />
      {(initialSetup || editingProfile) && (
        <AcademicProfileDialog profile={academicProfile} initialSetup={initialSetup} onClose={() => setEditingProfile(false)}
          onSave={saveAcademicProfile} onSignOut={onSignOut ? signOut : undefined} />
      )}
      {dialog?.kind === 'manual-grade' && (
        <ManualGradeDialog currentTerm={currentTerm} record={dialog.record} onClose={close}
          onSave={(entry, previous) => commitFeature((snapshot) => changeManualHistory(snapshot, entry, previous))} />
      )}
      {dialog && dialog.kind !== 'manual-grade' && (
        <PlannerDialog
          key={dialog.kind} dialog={dialog} close={close} plan={plan}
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
