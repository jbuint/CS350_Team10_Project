import { useState } from 'react'
import { CircleAlert } from 'lucide-react'
import { Alert, AlertAction, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import ApplyDialog from './ApplyDialog.jsx'
import { courseKey } from './catalogCodes.js'
import ConstraintBar from './ConstraintBar.jsx'
import CourseList from './CourseList.jsx'
import TimetableCompare from './TimetableCompare.jsx'
import WeekGrid from './WeekGrid.jsx'
import { contribution } from './contribution.js'
import { recommend, summarize, unschedulable } from './timetable.js'
import {
  DEFAULT_FORM, addCourse, candidateCodes, candidates, relaxations, removeCourse, setCourseState, setLock, toOptions, toggleCells,
} from './timetableForm.js'
import './timetable.css'

const STATUS_TEXT = {
  none: { title: '조건에 맞는 시간표 못 찾음', hint: '아래 조건 중 하나를 풀고 다시 찾기' },
  limit: { title: '탐색 범위 안에서 시간표를 다 확인하지 못함', hint: '가능한 시간표가 없다는 뜻은 아님 · 조건을 좁히거나 다시 찾기' },
}
const LIMIT_TITLE = { time: '10초 안에 시간표를 다 확인하지 못함' }

const optionName = (index) => `시간표 ${String.fromCharCode(65 + index)}`

function TimetableOption({ name, timetable, filled, selected, onSelect }) {
  const { credits, note } = summarize(timetable.sections)
  return (
    <button type="button" className="timetable-option" aria-pressed={selected} onClick={onSelect}>
      <span className="option-title"><span>{name}</span><span>{timetable.credits}학점</span></span>
      <span className="option-fill">{credits}</span>
      {filled && <span className="option-fill">졸업요건 +{filled.total}학점</span>}
      <span className="option-note">{note}</span>
    </button>
  )
}

function Contribution({ filled }) {
  if (!filled) return null
  const items = [
    ...filled.categories.map((category) => `${category.name} +${category.filled} (${category.left}${category.unit ?? '학점'} 남음)`),
    ...filled.requiredCourses.map((code) => `필수과목 ${code} 충족`),
  ]
  return (
    <p className="calendar-contribution">
      <span>졸업요건 기여</span>
      {items.length ? items.join(' · ') : '남은 요건을 채우지 않음'}
    </p>
  )
}

export default function TimetablePage({
  planName, term, sections, recommendedCodes = [], sampleTermLabel, onOpenSampleTerm, sourceLabel, demoLink, onOpenQa, loadPlan, requirements, creditLimit, initialForm, onSaveForm, onBack, onApply,
}) {
  const termLabel = `${term.year} ${term.semester}`
  const [plan, setPlan] = useState(loadPlan)
  const [form, setForm] = useState(() => ({ ...DEFAULT_FORM, ...initialForm }))
  const completed = new Set(plan.history.flatMap((semester) => semester.courses.map((course) => courseKey(course.code))))
  const offering = sections.filter((section) => !completed.has(courseKey(section.code)))
  const offered = candidates(offering)
  const offeredCode = new Map(offered.map((course) => [courseKey(course.code), course.code]))
  const unsure = unschedulable(offering)
  const plannedHere = plan.courses.filter((course) => !course.placeholder)
    .map((course) => offeredCode.get(courseKey(course.code)) ?? course.code)
  const plannedElsewhere = Object.fromEntries(plan.otherCourses.map((course) => [courseKey(course.code), course.term]))
  const recommended = recommendedCodes.filter((code) => !plannedElsewhere[courseKey(code)] && !completed.has(courseKey(code)))
  const pool = (next) => candidateCodes(next, [...plannedHere, ...recommended])
  const poolSections = (next) => offering.filter((section) => pool(next).includes(section.code))
  const codes = pool(form)
  const courses = offered.filter((course) => codes.includes(course.code) && !unsure.some((item) => item.code === course.code))
  const notOffered = plan.courses
    .filter((course) => !course.placeholder && codes.includes(course.code) && !offeredCode.has(courseKey(course.code)))
    .map((course) => ({ code: course.code, name: course.title, reason: '이 학기 개설 정보 없음 · 적용하면 이 학기에서 빠짐' }))
  const provisional = [...notOffered, ...unsure.filter((item) => codes.includes(item.code))]
  const source = (code) => {
    if (plannedHere.includes(code)) return '이 학기 플랜'
    if (plannedElsewhere[courseKey(code)]) return `${plannedElsewhere[courseKey(code)]} 플랜`
    return form.added.includes(code) ? '직접 추가' : '추천'
  }
  const badges = Object.fromEntries(courses.map((course) => [course.code, source(course.code)]))

  const [appliedForm, setAppliedForm] = useState(form)
  const applied = toOptions(appliedForm, creditLimit)
  const [result, setResult] = useState(() => recommend(poolSections(appliedForm), applied))
  const [pick, setPick] = useState(0)
  const [comparing, setComparing] = useState(false)
  const [previewing, setPreviewing] = useState(false)
  const current = result.timetables[pick]
  const changed = JSON.stringify(form) !== JSON.stringify(appliedForm)
  const filledBy = (timetable) => contribution(timetable.sections, { history: plan.history, semesters: plan.otherSemesters, requirements })

  function run(next = form) {
    setForm(next)
    setAppliedForm(next)
    setResult(recommend(poolSections(next), toOptions(next, creditLimit)))
    setPick(0)
    setComparing(false)
    onSaveForm?.(next)
  }

  function choose(index) {
    setPick(index)
    setComparing(false)
  }

  function openPreview() {
    setPlan(loadPlan())
    setPreviewing(true)
  }

  const header = (
    <header className="timetable-header">
      <button type="button" className="timetable-back" onClick={onBack}>← 플래너로 돌아가기</button>
      <h1>시간표 추천</h1>
      <p>{[planName, termLabel, sourceLabel].filter(Boolean).join(' · ')}</p>
      {onOpenQa && <Button type="button" variant="outline" className="timetable-qa" onClick={onOpenQa}>학사 Q&amp;A</Button>}
    </header>
  )

  if (!sections.length) {
    return (
      <main className="timetable-page">
        {header}
        <Alert className="timetable-notice">
          <CircleAlert aria-hidden="true" />
          <AlertTitle>{termLabel} 확인된 분반 자료 없음</AlertTitle>
          <AlertDescription>
            {[sampleTermLabel && `시연용 분반 데이터는 ${sampleTermLabel}만 있음`, '이 학기 플랜은 그대로'].filter(Boolean).join(' · ')}
          </AlertDescription>
          {onOpenSampleTerm && (
            <AlertAction>
              <Button variant="outline" size="sm" onClick={onOpenSampleTerm}>{sampleTermLabel} 열기</Button>
            </AlertAction>
          )}
        </Alert>
        {demoLink && <a className="timetable-back self-start underline" href={demoLink}>시연용 플랜에서 보기</a>}
      </main>
    )
  }

  return (
    <main className="timetable-page">
      {header}

      <ConstraintBar termLabel={termLabel} form={form} creditLimit={creditLimit} changed={changed} onChange={setForm} onSubmit={() => run()} />

      <div className="timetable-workspace">
        <CourseList
          courses={courses} searchable={offered.filter((course) => !codes.includes(course.code))}
          removed={offered.filter((course) => form.removed.includes(course.code))}
          provisional={provisional} form={form} badges={badges} onChange={setForm}
          onState={(code, state) => setForm(setCourseState(form, code, state))}
          onLock={(code, section) => setForm(setLock(form, code, section))}
          onAdd={(code) => setForm(addCourse(form, code))}
          onRemove={(code) => setForm(removeCourse(form, code))}
        />

        <div className="timetable-results">
          {result.status !== 'ok' && (
            <Alert variant="destructive" className="timetable-notice">
              <CircleAlert aria-hidden="true" />
              <AlertTitle>{LIMIT_TITLE[result.limitBy] ?? STATUS_TEXT[result.status].title}</AlertTitle>
              <AlertDescription>{STATUS_TEXT[result.status].hint}</AlertDescription>
              <AlertAction>
                <Button variant="ghost" size="sm" onClick={() => run()}>다시 찾기</Button>
              </AlertAction>
            </Alert>
          )}

          {result.status === 'none' && (
            <section className="timetable-blockers" aria-label="걸리는 조건">
              <p>걸리는 조건</p>
              <ul>{result.reasons.map((reason) => <li key={reason}>· {reason}</li>)}</ul>
              <div>
                {relaxations(appliedForm, offering).map((option) => (
                  <button type="button" key={option.label} onClick={() => run(option.form)}>{option.label}</button>
                ))}
              </div>
            </section>
          )}

          {current && (
            <div className="timetable-options" data-comparing={comparing}>
              {!comparing && result.timetables.map((timetable, index) => (
                <TimetableOption
                  key={index} name={optionName(index)} timetable={timetable} filled={filledBy(timetable)}
                  selected={index === pick} onSelect={() => choose(index)}
                />
              ))}
              <Button variant="outline" size="lg" className="compare-button" aria-pressed={comparing} onClick={() => setComparing(!comparing)}>
                {comparing ? '하나씩 보기' : '나란히 비교'}
              </Button>
            </div>
          )}
          {current && !result.complete && <p className="form-hint">모든 조합을 다 보진 못함 · 보이는 시간표는 조건을 모두 만족</p>}

          {current && comparing ? (
            <TimetableCompare timetables={result.timetables} pick={pick} mandatory={applied.mandatory} onPick={choose} />
          ) : (
            <div className="timetable-calendar">
              <WeekGrid
                sections={current?.sections} blocked={form.blocked} mandatory={applied.mandatory} locked={applied.locked}
                onToggleCell={(cell) => setForm({ ...form, blocked: toggleCells(form.blocked, [cell]) })}
              />
              {current && (
                <div className="calendar-footer">
                  <Contribution filled={filledBy(current)} />
                  <div className="calendar-actions">
                    <Button variant="outline" size="lg" onClick={openPreview}>미리보기</Button>
                    <Button size="lg" onClick={openPreview}>{termLabel}에 적용</Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {current && previewing && (
        <ApplyDialog
          name={optionName(pick)} termLabel={termLabel} timetable={current} courses={plan.courses}
          otherCourses={plan.otherCourses} locked={applied.locked}
          onApply={onApply && (() => onApply(current.sections, { previewed: plan.courses, offering: sections, options: applied }))}
          onRefresh={() => setPlan(loadPlan())} onClose={() => setPreviewing(false)}
        />
      )}
    </main>
  )
}
