import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { BLOCKED_TIMES, CREDIT_RANGES, GAPS, NONE } from './timetableForm.js'

function ConditionSelect({ label, value, options, onChange, fixed = false }) {
  return (
    <label className="condition-field" data-fixed={fixed}>
      <span>{label}</span>
      <Select items={options} value={value} onValueChange={onChange}>
        <SelectTrigger size="sm"><SelectValue /></SelectTrigger>
        <SelectContent>
          {options.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
        </SelectContent>
      </Select>
    </label>
  )
}

// FR-10.1, UI-8: target term, credit range, mandatory, excluded, locked section, unavailable time, optional gap.
export default function ConstraintForm({ form, onChange, terms, courses, sections, onSubmit }) {
  const withNone = (options) => [{ value: NONE, label: '없음' }, ...options]
  const set = (key) => (value) => onChange({ ...form, [key]: value })

  return (
    <form className="timetable-conditions" onSubmit={(event) => {
      event.preventDefault()
      onSubmit()
    }}>
      <ConditionSelect label="목표 학기" value={form.term} options={terms} onChange={set('term')} fixed />
      <ConditionSelect label="학점 범위" value={form.credit} options={CREDIT_RANGES} onChange={set('credit')} />
      <ConditionSelect label="필수 과목" value={form.must} options={withNone(courses)} onChange={set('must')} />
      <ConditionSelect label="제외 과목" value={form.exclude} options={withNone(courses)} onChange={set('exclude')} fixed />
      <ConditionSelect label="분반 고정" value={form.lock} options={withNone(sections)} onChange={set('lock')} />
      <ConditionSelect label="불가능 시간" value={form.blocked} options={BLOCKED_TIMES} onChange={set('blocked')} />
      <ConditionSelect label="수업 간격 (선택)" value={form.gap} options={GAPS} onChange={set('gap')} />
      <Button type="submit" size="lg">다시 만들기</Button>
    </form>
  )
}
