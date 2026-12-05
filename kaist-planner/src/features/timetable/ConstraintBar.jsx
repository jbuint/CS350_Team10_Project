import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { CREDIT_RANGES } from './timetableForm.js'

export default function ConstraintBar({ termLabel, form, creditLimit, changed, onChange, onSubmit }) {
  return (
    <form className="timetable-conditions" onSubmit={(event) => {
      event.preventDefault()
      onSubmit()
    }}>
      <div className="condition-field" data-fixed="true">
        <span>목표 학기</span>
        <strong className="condition-static">{termLabel}</strong>
      </div>
      <label className="condition-field" data-fixed="true">
        <span>학점 범위</span>
        <Select items={CREDIT_RANGES} value={form.credit} onValueChange={(credit) => onChange({ ...form, credit })}>
          <SelectTrigger size="sm"><SelectValue /></SelectTrigger>
          <SelectContent>
            {CREDIT_RANGES.map((range) => <SelectItem key={range.value} value={range.value}>{range.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </label>
      <label className="condition-toggle">
        <input
          type="checkbox" checked={form.avoidBackToBack}
          onChange={(event) => onChange({ ...form, avoidBackToBack: event.target.checked })}
        />
        <span>연강 피하기<small>수업 사이 30분 이상</small></span>
      </label>
      {creditLimit && <p className="condition-hint">학기 최대 {creditLimit}학점 기준 적용</p>}
      <div className="condition-submit">
        {changed && <small>조건 바뀜</small>}
        <Button type="submit" size="lg" data-changed={changed}>다시 만들기</Button>
      </div>
    </form>
  )
}
