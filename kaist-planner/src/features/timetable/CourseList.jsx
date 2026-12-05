import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { BLOCK_PRESETS, COURSE_STATES, toggleCells } from './timetableForm.js'

function CourseRow({ course, state, lock, badge, onState, onLock }) {
  const lockOptions = [{ value: 'auto', label: '분반 자동' }, ...course.sections.map((section) => ({ value: section, label: `${section}분반 고정` }))]
  return (
    <li className="course-row" data-state={state}>
      <div className="course-row-title">
        <strong>{course.name}</strong>
        <small>
          {[course.code, course.category, `${course.credits}학점`, course.components.length > 1 && course.components.join('+')].filter(Boolean).join(' · ')}
        </small>
        {badge && <span className="course-badge">{badge}</span>}
      </div>
      <div className="course-row-controls">
        <div className="course-state" role="radiogroup" aria-label={`${course.name} 조건`}>
          {COURSE_STATES.map((option) => (
            <button
              key={option.value} type="button" role="radio" aria-checked={state === option.value}
              onClick={() => onState(option.value)}
            >
              {option.label}
            </button>
          ))}
        </div>
        {course.sections.length > 1 && (
          <Select items={lockOptions} value={lock ?? 'auto'} disabled={state === 'exclude'} onValueChange={(value) => onLock(value === 'auto' ? null : value)}>
            <SelectTrigger size="sm" className="course-lock" aria-label={`${course.name} 분반`}><SelectValue /></SelectTrigger>
            <SelectContent>
              {lockOptions.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
      </div>
    </li>
  )
}

export default function CourseList({ courses, provisional, form, badges, onState, onLock, onChange }) {
  return (
    <aside className="timetable-courses" aria-label="후보 과목">
      <section>
        <p className="panel-label">후보 과목 {courses.length}</p>
        <ul>
          {courses.map((course) => (
            <CourseRow
              key={course.code} course={course} state={form.courses[course.code] ?? 'maybe'} lock={form.locks[course.code]}
              badge={badges[course.code]} onState={(state) => onState(course.code, state)} onLock={(section) => onLock(course.code, section)}
            />
          ))}
        </ul>
      </section>

      {provisional.length > 0 && (
        <section className="provisional-courses">
          <p className="panel-label">시간표에 못 넣는 과목 {provisional.length}</p>
          {provisional.map((course) => (
            <div key={course.code}>
              <strong>{course.name}</strong>
              <small>{course.code} · {course.reason}</small>
            </div>
          ))}
        </section>
      )}

      <section className="blocked-presets">
        <p className="panel-label">불가능 시간</p>
        <div>
          {BLOCK_PRESETS.map((preset) => (
            <button
              key={preset.value} type="button" aria-pressed={preset.cells.every((cell) => form.blocked.includes(cell))}
              onClick={() => onChange({ ...form, blocked: toggleCells(form.blocked, preset.cells) })}
            >
              {preset.label}
            </button>
          ))}
          {form.blocked.length > 0 && <button type="button" onClick={() => onChange({ ...form, blocked: [] })}>모두 지우기</button>}
        </div>
        <small>시간표 빈 칸을 눌러 한 시간씩 지정</small>
      </section>
    </aside>
  )
}
