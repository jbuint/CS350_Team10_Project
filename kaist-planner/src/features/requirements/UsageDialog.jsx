import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'

const AUTO = 'auto'

// Where one course is used: automatic, kept for one track, or left as a free elective only.
export default function UsageDialog({ title, tracks, value, recognized, onSave, onClose }) {
  const [choice, setChoice] = useState(value ?? AUTO)
  const options = [
    { value: AUTO, label: '자동', hint: '정해진 순서대로 맞는 요건에 인정해요.' },
    ...tracks.map((track) => ({ value: track, label: `${track}에만`, hint: '다른 전공 요건에는 쓰지 않아요.' })),
    { value: 'none', label: '사용하지 않기', hint: '졸업 이수 학점에만 더하고 자유선택으로 둬요.' },
  ]

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent className="planner-dialog" showCloseButton={false}>
        <DialogTitle>과목 사용처</DialogTitle>
        <DialogDescription>{title}</DialogDescription>
        <form className="planner-form" onSubmit={(event) => {
          event.preventDefault()
          onSave(choice === AUTO ? null : choice)
        }}>
          <RadioGroup value={choice} onValueChange={setChoice} aria-label="과목 사용처">
            {options.map((option) => (
              <label key={option.value} className="planner-plan-option" data-selected={choice === option.value}>
                <RadioGroupItem value={option.value} />
                <span>{option.label}<small>{option.hint}</small></span>
              </label>
            ))}
          </RadioGroup>
          <p className="form-hint">
            지금 인정 · {recognized?.length ? recognized.join(' · ') : '전공 요건에 인정 안 됨'}
          </p>
          <div className="planner-form-buttons">
            <Button type="button" variant="outline" size="lg" onClick={onClose}>취소</Button>
            <Button type="submit" size="lg">저장</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
