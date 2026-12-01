import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { cn } from 'cn'
import { BLOCKED_TIMES, CREDIT_RANGES, GAPS, NONE } from '@/lib/timetableForm'

function Field({ label, value, options, onChange, fixed }) {
  return (
    <label className={cn('flex min-w-0 flex-col items-start gap-1', fixed ? 'w-39 shrink-0' : 'flex-auto')}>
      <span className="text-xs leading-[1.45] text-muted-foreground">{label}</span>
      <Select items={options} value={value} onValueChange={onChange}>
        <SelectTrigger size="sm" className="max-w-full min-w-30 rounded-md">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </label>
  )
}

// FR-10.1 · UI-8: 목표 학기, 학점 범위, 필수 과목, 제외 과목, 분반 고정, 불가능 시간, 수업 간격(선택)
export default function ConstraintForm({ form, onChange, terms, courses, sections, onSubmit }) {
  const withNone = (options) => [{ value: NONE, label: '없음' }, ...options]
  const set = (key) => (value) => onChange({ ...form, [key]: value })

  return (
    <form
      className="flex w-full items-end gap-4 rounded-lg border bg-card p-4"
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit()
      }}
    >
      <Field label="목표 학기" value={form.term} options={terms} onChange={set('term')} fixed />
      <Field label="학점 범위" value={form.credit} options={CREDIT_RANGES} onChange={set('credit')} />
      <Field label="필수 과목" value={form.must} options={withNone(courses)} onChange={set('must')} />
      <Field label="제외 과목" value={form.exclude} options={withNone(courses)} onChange={set('exclude')} fixed />
      <Field label="분반 고정" value={form.lock} options={withNone(sections)} onChange={set('lock')} />
      <Field label="불가능 시간" value={form.blocked} options={BLOCKED_TIMES} onChange={set('blocked')} />
      <Field label="수업 간격 (선택)" value={form.gap} options={GAPS} onChange={set('gap')} />
      <Button type="submit" size="lg">다시 만들기</Button>
    </form>
  )
}
