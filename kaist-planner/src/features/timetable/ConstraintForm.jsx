import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { BLOCKED_TIMES, CREDIT_RANGES, GAPS } from './timetableForm.js'

function selectedLabel(options, value, unit) {
  if (!Array.isArray(value)) return options.find((option) => option.value === value)?.label
  if (value.length === 0) return '없음'
  if (value.length === 1) return options.find((option) => option.value === value[0])?.label
  return `${value.length}${unit}`
}

function ConditionSelect({ label, value, options, onChange, unit, fixed = false }) {
  const multiple = Array.isArray(value)
  return (
    <label className="condition-field" data-fixed={fixed}>
      <span>{label}</span>
      <Select items={options} value={value} onValueChange={onChange} multiple={multiple}>
        <SelectTrigger size="sm"><SelectValue>{(current) => selectedLabel(options, current, unit)}</SelectValue></SelectTrigger>
        <SelectContent className="condition-options">
          {options.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
        </SelectContent>
      </Select>
    </label>
  )
}

const courseOf = (value) => value.split('|')[0]

export default function ConstraintForm({ form, onChange, terms, courses, sections, onSubmit }) {
  const set = (key) => (value) => onChange({ ...form, [key]: value })
  const setCourses = (key, other) => (value) => onChange({
    ...form, [key]: value, [other]: form[other].filter((code) => !value.includes(code)),
  })
  const setLock = (value) => {
    const added = value.find((item) => !form.lock.includes(item))
    onChange({ ...form, lock: added ? value.filter((item) => item === added || courseOf(item) !== courseOf(added)) : value })
  }

  return (
    <form className="timetable-conditions" onSubmit={(event) => {
      event.preventDefault()
      onSubmit()
    }}>
      <ConditionSelect label="목표 학기" value={form.term} options={terms} onChange={set('term')} fixed />
      <ConditionSelect label="학점 범위" value={form.credit} options={CREDIT_RANGES} onChange={set('credit')} />
      <ConditionSelect label="필수 과목" value={form.must} options={courses} onChange={setCourses('must', 'exclude')} unit="과목" />
      <ConditionSelect label="제외 과목" value={form.exclude} options={courses} onChange={setCourses('exclude', 'must')} unit="과목" fixed />
      <ConditionSelect label="분반 고정" value={form.lock} options={sections} onChange={setLock} unit="개 분반" />
      <ConditionSelect label="불가능 시간" value={form.blocked} options={BLOCKED_TIMES} onChange={set('blocked')} unit="개 시간대" />
      <ConditionSelect label="수업 간격 (선택)" value={form.gap} options={GAPS} onChange={set('gap')} />
      <Button type="submit" size="lg">다시 만들기</Button>
    </form>
  )
}
