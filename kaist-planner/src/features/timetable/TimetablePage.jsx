import { useState } from 'react'
import { CircleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import ApplyDialog from './ApplyDialog.jsx'
import ConstraintForm from './ConstraintForm.jsx'
import TimetableCompare from './TimetableCompare.jsx'
import WeekGrid from './WeekGrid.jsx'
import { recommend, summarize } from './timetable.js'
import { DEFAULT_FORM, courseOptions, relaxations, sectionOptions, toOptions } from './timetableForm.js'
import './timetable.css'

const STATUS_TEXT = {
  none: { title: '조건에 맞는 시간표 못 찾음', hint: '조건 하나를 빼고 다시 찾기' },
  limit: { title: '10초 안에 시간표를 다 확인하지 못함', hint: '가능한 시간표가 없다는 뜻은 아님 · 조건을 좁히거나 다시 찾기' },
}

const optionName = (index) => `시간표 ${String.fromCharCode(65 + index)}`

// FR-10.6: total credits, credits by category and one preference note.
function TimetableOption({ name, timetable, selected, onSelect }) {
  const { credits, note } = summarize(timetable.sections)
  return (
    <button type="button" className="timetable-option" aria-pressed={selected} onClick={onSelect}>
      <span className="option-title"><span>{name}</span><span>{timetable.credits}학점</span></span>
      <span className="option-fill">{credits}</span>
      {note && <span className="option-note">{note}</span>}
    </button>
  )
}

// FR-10.5: courses without published times are listed apart and never scheduled.
function ProvisionalCourses({ sections }) {
  return (
    <div className="provisional-courses">
      <p>시간 미정 {sections.length}과목</p>
      {sections.map((section) => (
        <div key={section.code + section.section}>
          <strong>{section.name}</strong>
          <small>{section.code} · 시간표 공개 후 다시 생성</small>
        </div>
      ))}
    </div>
  )
}

export default function TimetablePage({
  planName, term, sections, initialForm = DEFAULT_FORM, courses = [], otherCourses = [], onBack, onApply,
}) {
  const termLabel = `${term.year} ${term.semester}`
  const [form, setForm] = useState({ ...initialForm, term: termLabel })
  // Results follow the conditions of the last [다시 만들기], not every form change.
  const [applied, setApplied] = useState(() => toOptions(initialForm))
  const [result, setResult] = useState(() => recommend(sections, applied))
  const [pick, setPick] = useState(0)
  const [comparing, setComparing] = useState(false)
  const [previewing, setPreviewing] = useState(false)
  const current = result.timetables[pick]

  function run(next = form) {
    const options = toOptions(next)
    setForm(next)
    setApplied(options)
    setResult(recommend(sections, options))
    setPick(0)
    setComparing(false)
  }

  function choose(index) {
    setPick(index)
    setComparing(false)
  }

  return (
    <main className="timetable-page">
      <header className="timetable-header">
        <button type="button" className="timetable-back" onClick={onBack}>← 플래너로 돌아가기</button>
        <h1>시간표 추천</h1>
        <p>{[planName, termLabel, '시연용 데이터'].filter(Boolean).join(' · ')}</p>
      </header>

      <ConstraintForm
        form={form} onChange={setForm} terms={[{ value: termLabel, label: termLabel }]}
        courses={courseOptions(sections)} sections={sectionOptions(sections)} onSubmit={run}
      />

      {result.status !== 'ok' && (
        <div className="timetable-notice" role="status">
          <CircleAlert className="size-4" aria-hidden="true" />
          <div>
            <strong>{STATUS_TEXT[result.status].title}</strong>
            <p>{STATUS_TEXT[result.status].hint}</p>
          </div>
          <button type="button" onClick={() => run()}>다시 찾기</button>
        </div>
      )}

      {result.status === 'none' && (
        <section className="timetable-blockers" aria-label="걸리는 조건">
          <p>걸리는 조건</p>
          <ul>{result.reasons.map((reason) => <li key={reason}>· {reason}</li>)}</ul>
          <div>
            {relaxations(form, sections).map((option) => (
              <button type="button" key={option.label} onClick={() => run(option.form)}>{option.label}</button>
            ))}
          </div>
        </section>
      )}

      {current && comparing && (
        <TimetableCompare timetables={result.timetables} pick={pick} mandatory={applied.mandatory} onPick={choose} />
      )}

      {current && !comparing && (
        <div className="timetable-result">
          <div className="timetable-options">
            {result.timetables.map((timetable, index) => (
              <TimetableOption
                key={index} name={optionName(index)} timetable={timetable}
                selected={index === pick} onSelect={() => setPick(index)}
              />
            ))}
            <Button variant="outline" size="lg" className="compare-button" onClick={() => setComparing(true)}>나란히 비교</Button>
            {result.provisional.length > 0 && <ProvisionalCourses sections={result.provisional} />}
          </div>

          <div className="timetable-calendar">
            <WeekGrid sections={current.sections} blocked={applied.blocked} mandatory={applied.mandatory} locked={applied.locked} />
            <div className="calendar-actions">
              <Button variant="outline" size="lg" onClick={() => setPreviewing(true)}>미리보기</Button>
              <Button size="lg" onClick={() => setPreviewing(true)}>{termLabel}에 적용</Button>
            </div>
          </div>
        </div>
      )}

      {current && previewing && (
        <ApplyDialog
          name={optionName(pick)} termLabel={termLabel} timetable={current} courses={courses}
          otherCourses={otherCourses} locked={applied.locked}
          onApply={onApply && (() => onApply(current.sections))} onClose={() => setPreviewing(false)}
        />
      )}
    </main>
  )
}
