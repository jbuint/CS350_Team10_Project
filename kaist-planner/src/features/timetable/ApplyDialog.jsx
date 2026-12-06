import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { planChanges } from './applyPlan.js'
import { courseKey } from './catalogCodes.js'
import { summarize } from './timetable.js'

const RESULT_TEXT = {
  stale: '그사이 플랜이 바뀜 · 바뀐 내용으로 다시 확인 후 적용',
  invalid: '개설 정보나 조건이 바뀌어 적용하지 않음 · 시간표 다시 만들기',
  failed: '저장하지 못함 · 다시 시도',
}

const courseMeta = (course, locked) => [
  course.code,
  locked[course.code] ? course.sectionLabel.replace(`${locked[course.code]}분반`, `${locked[course.code]}분반 고정`) : course.sectionLabel,
  `${course.credits}학점`,
  course.seats && `잔여 ${course.seats.left}/${course.seats.total}석`,
].filter(Boolean).join(' · ')

function ChangeGroup({ title, rows }) {
  if (rows.length === 0) return null
  return (
    <div className="apply-group">
      <p>{title}</p>
      <ul>{rows.map(({ id, label, meta }) => <li key={id}><span>{label}</span><small>{meta}</small></li>)}</ul>
    </div>
  )
}

export default function ApplyDialog({ name, termLabel, timetable, courses, otherCourses, locked, onApply, onRefresh, onClose }) {
  const [result, setResult] = useState('')
  const [applying, setApplying] = useState(false)
  const changes = planChanges(courses, timetable.sections, otherCourses, courseKey)
  const row = (prefix) => (course) => ({ id: course.code, label: `${prefix}${course.name}`, meta: courseMeta(course, locked) })
  const termsOf = (code) => [...new Set(otherCourses.filter((course) => courseKey(course.code) === courseKey(code)).map((course) => course.term))].join(', ')

  async function apply() {
    if (applying) return
    setApplying(true)
    try {
      const outcome = await onApply()
      if (outcome === 'saved') return
      if (outcome === 'stale') onRefresh()
      setResult(outcome)
    } catch {
      setResult('failed')
    } finally {
      setApplying(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !applying && onClose()}>
      <DialogContent className="planner-dialog apply-dialog">
        <DialogTitle>{termLabel}에 {name} 적용</DialogTitle>
        <ChangeGroup title={`추가 ${changes.added.length}과목`} rows={changes.added.map(row('+ '))} />
        <ChangeGroup
          title={`바뀜 ${changes.replaced.length}과목`}
          rows={changes.replaced.map(({ from, to }) => ({ id: from.id, label: `${from.title} → ${to.name}`, meta: courseMeta(to, locked) }))}
        />
        <ChangeGroup
          title={`분반 바뀜 ${changes.sectionChanged.length}과목`}
          rows={changes.sectionChanged.map(({ from, to }) => ({ id: to.code, label: `${to.name} ${from.section} → ${to.section}`, meta: courseMeta(to, locked) }))}
        />
        <ChangeGroup
          title={`빠짐 ${changes.removed.length}과목`}
          rows={changes.removed.map((course) => ({ id: course.id, label: `− ${course.title}`, meta: [course.code, `${course.credits}학점`].filter(Boolean).join(' · ') }))}
        />
        <ChangeGroup title="그대로" rows={changes.kept.map(row(''))} />
        <ChangeGroup title="결과" rows={[{ id: 'total', label: `${termLabel} ${timetable.credits}학점`, meta: summarize(timetable.sections).credits }]} />
        {changes.elsewhere.length > 0 && (
          <p className="form-hint">
            {changes.elsewhere.map((course) => `${course.name}(${termsOf(course.code)})`).join(', ')}은 다른 학기에도 있음 · 그 학기는 그대로 둠
          </p>
        )}
        <p className="form-hint">플래너에만 반영 · 수강신청은 따로 해야 함{timetable.sections.some((section) => section.seats) && ' · 잔여석은 신청 보장 아님'}</p>
        {result && <p className="planner-warning" role="alert">{RESULT_TEXT[result]}</p>}
        <div className="planner-form-buttons">
          <Button type="button" variant="outline" size="lg" disabled={applying} onClick={onClose}>취소</Button>
          <Button type="button" size="lg" disabled={!onApply || applying} onClick={apply}>적용</Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
