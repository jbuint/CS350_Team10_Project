import { useState } from 'react'
import { Search, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { BLOCK_PRESETS, COURSE_STATES, searchCourses, toggleCells } from './timetableForm.js'

const courseMeta = (course) => [course.code, course.category, `${course.credits}학점`, course.components.length > 1 && course.components.join('+')]
  .filter(Boolean).join(' · ')

function CourseRow({ course, state, lock, badge, onState, onLock, onRemove }) {
  const lockOptions = [{ value: 'auto', label: '분반 자동' }, ...course.sections.map((section) => ({ value: section, label: `${section}분반 고정` }))]
  return (
    <li className="course-row" data-state={state}>
      <div className="course-row-title">
        <span>
          <strong>{course.name}</strong>
          <small>{courseMeta(course)}</small>
        </span>
        {badge && <Badge variant="secondary" className="course-badge">{badge}</Badge>}
        <button type="button" className="course-remove" aria-label={`${course.name} 후보에서 빼기`} onClick={onRemove}>
          <X className="size-4" aria-hidden="true" />
        </button>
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
          <Select items={lockOptions} value={lock ?? 'auto'} onValueChange={(value) => onLock(value === 'auto' ? null : value)}>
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

function CourseSearch({ courses, onAdd }) {
  const [query, setQuery] = useState('')
  const matches = searchCourses(courses, query)
  return (
    <div className="course-search">
      <span className="course-search-input">
        <Search className="size-4" aria-hidden="true" />
        <Input
          value={query} onChange={(event) => setQuery(event.target.value)}
          placeholder="과목명, 과목번호로 후보 추가" aria-label="후보 과목 검색"
        />
      </span>
      {query.trim() && (
        <ul aria-label="검색 결과">
          {matches.map((course) => (
            <li key={course.code}>
              <button type="button" onClick={() => {
                onAdd(course.code)
                setQuery('')
              }}>
                <strong>{course.name}</strong>
                <small>{courseMeta(course)}</small>
              </button>
            </li>
          ))}
          {matches.length === 0 && <li className="course-search-empty">이 학기 개설 과목 중 없음</li>}
        </ul>
      )}
    </div>
  )
}

export default function CourseList({ courses, searchable, removed, provisional, form, badges, onState, onLock, onAdd, onRemove, onChange }) {
  return (
    <aside className="timetable-courses" aria-label="후보 과목">
      <section>
        <p className="panel-label">후보 과목 {courses.length}</p>
        <CourseSearch courses={searchable} onAdd={onAdd} />
        {courses.length === 0 && <p className="course-empty">후보 과목 없음 · 검색해서 추가</p>}
        <ul>
          {courses.map((course) => (
            <CourseRow
              key={course.code} course={course} state={form.courses[course.code] ?? 'maybe'} lock={form.locks[course.code]}
              badge={badges[course.code]} onState={(state) => onState(course.code, state)}
              onLock={(section) => onLock(course.code, section)} onRemove={() => onRemove(course.code)}
            />
          ))}
        </ul>
        {removed.length > 0 && (
          <p className="course-removed">
            뺀 과목 · {removed.map((course, index) => (
              <span key={course.code}>
                {index > 0 && ', '}
                {course.name} <button type="button" onClick={() => onAdd(course.code)}>되돌리기</button>
              </span>
            ))}
          </p>
        )}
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
