import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { planChanges } from './applyPlan.js'
import { summarize } from './timetable.js'

const sectionMeta = (section, locked) => [
  section.code, `${section.section}분반${locked[section.code] === section.section ? ' 고정' : ''}`, `${section.credits}학점`,
].join(' · ')

function ChangeGroup({ title, rows }) {
  if (rows.length === 0) return null
  return (
    <div className="apply-group">
      <p>{title}</p>
      <ul>{rows.map(({ id, label, meta }) => <li key={id}><span>{label}</span><small>{meta}</small></li>)}</ul>
    </div>
  )
}

// FR-10.9: show what changes, apply only after confirmation and only to this term.
export default function ApplyDialog({ name, termLabel, timetable, courses, otherCourses, locked, onApply, onClose }) {
  const [failed, setFailed] = useState(false)
  const changes = planChanges(courses, timetable.sections, otherCourses)
  const row = (prefix) => (section) => ({ id: section.code, label: `${prefix}${section.name}`, meta: sectionMeta(section, locked) })

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="planner-dialog apply-dialog">
        <DialogTitle>{termLabel}에 {name} 적용</DialogTitle>
        <ChangeGroup title={`추가 ${changes.added.length}과목`} rows={changes.added.map(row('+ '))} />
        <ChangeGroup
          title={`바뀜 ${changes.replaced.length}과목`}
          rows={changes.replaced.map(({ from, to }) => ({ id: from.id, label: `${from.title} → ${to.name}`, meta: sectionMeta(to, locked) }))}
        />
        <ChangeGroup
          title={`빠짐 ${changes.removed.length}과목`}
          rows={changes.removed.map((course) => ({ id: course.id, label: `− ${course.title}`, meta: [course.code, `${course.credits}학점`].filter(Boolean).join(' · ') }))}
        />
        <ChangeGroup title="그대로" rows={changes.kept.map(row(''))} />
        <ChangeGroup title="결과" rows={[{ id: 'total', label: `${termLabel} ${timetable.credits}학점`, meta: summarize(timetable.sections).credits }]} />
        {changes.moved.length > 0 && (
          <p className="form-hint">다른 학기에 담긴 {changes.moved.map((section) => section.name).join(', ')}은 이 학기로 옮겨짐</p>
        )}
        {failed && <p className="planner-warning" role="alert">이 브라우저에 저장하지 못함 · 다시 시도</p>}
        <div className="planner-form-buttons">
          <Button type="button" variant="outline" size="lg" onClick={onClose}>취소</Button>
          <Button type="button" size="lg" disabled={!onApply} onClick={() => setFailed(!onApply())}>적용</Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
