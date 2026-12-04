import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { planChanges } from './applyPlan.js'

function ChangeList({ title, items, sign }) {
  if (items.length === 0) return null
  return (
    <div className="apply-group">
      <p>{title} {items.length}</p>
      <ul>
        {items.map((item) => (
          <li key={item.id ?? item.code}>
            <strong>{sign} {item.name ?? item.title}</strong>
            <small>{[item.code, item.section && `${item.section}분반`, `${item.credits}학점`].filter(Boolean).join(' · ')}</small>
          </li>
        ))}
      </ul>
    </div>
  )
}

// FR-10.9: show what changes, apply only after confirmation and only to this term.
export default function ApplyDialog({ open, termLabel, planName, timetable, courses, otherCourses, onApply, onClose }) {
  const changes = planChanges(courses, timetable.sections, otherCourses)
  const [failed, setFailed] = useState(false)

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="planner-dialog">
        <DialogTitle>{termLabel}에 적용</DialogTitle>
        <DialogDescription>{[planName, termLabel].filter(Boolean).join(' · ')} 과목 변경 · 이미 담긴 과목은 예상 성적 유지</DialogDescription>
        <div className="apply-changes">
          <ChangeList title="추가" items={changes.added} sign="+" />
          <ChangeList title="그대로" items={changes.kept} sign="·" />
          <ChangeList title="빠짐" items={changes.removed} sign="−" />
          {changes.moved.length > 0 && (
            <p className="form-hint">다른 학기에 담겨 있던 {changes.moved.map((section) => section.name).join(', ')}은 이 학기로 옮겨짐</p>
          )}
        </div>
        {failed && <p className="planner-warning" role="alert">이 브라우저에 저장하지 못함 · 다시 시도</p>}
        <div className="planner-form-buttons">
          <Button type="button" variant="outline" size="lg" onClick={onClose}>취소</Button>
          <Button type="button" size="lg" disabled={!onApply} onClick={() => setFailed(!onApply())}>적용</Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
