import { useEffect, useState } from 'react'
import { ChevronDown, CircleAlert, Ellipsis, Lock, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DAYS } from '../../../shared/meetingTimes.js'
import { clockLabel } from '../timetable/gridLayout.js'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { courseMeta, GRADE_POINTS, nextSeasonalTerm, TERM_NAMES, termLabel } from './plannerData.js'
import { completedCourses, courseWarnings, creditLabel, formatGpa, gpa, totalCredits } from './plannerMath.js'
import { courseKey } from '../requirements/requirements.js'
import { earnsCredit } from '../../lib/gpa.js'

// A completed term, read-only: grades are final, so the only action is where each course is used.
// Labels drop the department ("주전공 전공필수"); the full label stays in the tooltip.
function PastSemesterCard({ semester, recognized, actions }) {
  return (
    <section className="planner-term planner-past" aria-label={`${termLabel(semester)} 이수`}>
      <header className="term-header">
        <div>
          <h3>{termLabel(semester)}</h3>
          <p>{creditLabel(completedCourses([semester]))}{semester.year > 0 && ` · ${formatGpa(gpa(semester.courses))}`}</p>
        </div>
        <span className="term-marker"><Lock className="size-3" aria-hidden="true" /> 이수</span>
      </header>
      {semester.courses.map((course) => {
        const key = courseKey(semester, course)
        const labels = recognized?.get(key) ?? []
        return (
          <article className="planner-course planner-course-done" key={course.id ?? course.code}>
            <header>
              <h4>{course.title}</h4>
              <strong className="course-final-grade">{course.grade}</strong>
              {earnsCredit(course.grade) && (
                <DropdownMenu modal={false}>
                  <DropdownMenuTrigger className="course-menu-trigger" aria-label={`${course.title} 과목 메뉴`}>
                    <Ellipsis className="size-3.5" aria-hidden="true" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="planner-menu">
                    <DropdownMenuItem onClick={() => actions.usage(key, course.title)}>사용처 설정</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </header>
            <div className="course-meta"><span>{courseMeta(course)}</span></div>
            {labels.length > 0 && (
              <p className="course-recognition" title={labels.join(' · ')}>
                {labels.map((label) => label.split(' ').slice(1).join(' ')).join(' · ')}
              </p>
            )}
          </article>
        )
      })}
    </section>
  )
}

function GradeMenu({ course, onChange }) {
  if (course.passFail) return <span className="grade-chip">S/U</span>

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        className="grade-chip"
        data-graded={Boolean(course.grade)}
        aria-label={`${course.title} 예상 성적${course.grade ? ` ${course.grade}` : ''}`}
      >
        {course.grade ? `예상 ${course.grade}` : '예상'} <ChevronDown className="size-3" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="planner-menu grade-menu">
        {Object.keys(GRADE_POINTS).map((grade) => (
          <DropdownMenuItem key={grade} data-selected={grade === course.grade} onClick={() => onChange(grade)}>
            {grade}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator className="grade-wide" />
        <DropdownMenuItem className="grade-wide" onClick={() => onChange('S/U')}>S / U (평점 제외)</DropdownMenuItem>
        <DropdownMenuItem className="grade-wide" onClick={() => onChange('')}>비우기</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function CourseCard({ course, semester, recognized, history, semesters, currentTermId, dragging, setDragging, actions }) {
  const warnings = courseWarnings(course, semester, history, semesters)
  const destinations = semesters.filter((term) => term.id !== semester.id && term.id !== currentTermId)
  if (course.placeholder) {
    return (
      <div className="course-placeholder-row">
        <button type="button" className="course-placeholder" onClick={() => actions.search(semester.id, course)}>
          <span>{course.title}</span>
          <strong>{courseMeta(course)} · 눌러서 과목 고르기</strong>
        </button>
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger className="course-menu-trigger" aria-label={`${course.title} 과목 메뉴`}>
            <Ellipsis className="size-3.5" aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="planner-menu">
            <DropdownMenuItem variant="destructive" onClick={() => actions.remove(semester.id, course)}>
              과목 미정 자리 삭제
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    )
  }

  function startDrag(event) {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', course.id)
    setDragging({ semesterId: semester.id, course })
  }

  return (
    <article
      className="planner-course"
      data-warning={warnings.length > 0}
      data-dragging={dragging?.course.id === course.id}
      draggable
      onDragStart={startDrag}
      onDragEnd={() => setDragging(null)}
    >
      <header>
        <h4 title={course.title}>{course.title}</h4>
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger className="course-menu-trigger" aria-label={`${course.title} 과목 메뉴`}>
            <ChevronDown className="size-3.5" aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="planner-menu">
            {destinations.map((term) => (
              <DropdownMenuItem
                key={term.id} className="move-menu-item"
                onClick={() => actions.move(semester.id, term.id, course.id)}
              >
                {termLabel(term)}로 옮기기
                {course.usualTerm && term.term !== course.usualTerm && (
                  <small>보통 {TERM_NAMES[course.usualTerm]}에 개설</small>
                )}
              </DropdownMenuItem>
            ))}
            {destinations.length > 0 && <DropdownMenuSeparator />}
            <DropdownMenuItem onClick={() => actions.usage(courseKey(semester, course), course.title)}>
              사용처 설정
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={!course.grade || course.passFail}
              onClick={() => actions.grade(semester.id, course.id, '')}
            >
              예상 성적 지우기
            </DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onClick={() => actions.remove(semester.id, course)}>
              계획에서 빼기
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </header>
      <div className="course-meta">
        <span>{courseMeta(course)}</span>
        <GradeMenu course={course} onChange={(grade) => actions.grade(semester.id, course.id, grade)} />
      </div>
      {course.meetings?.length > 0 && (
        <p className="form-hint">
          {course.section}분반{course.offeringSource?.kind === 'projected'
            && ` · ${termLabel(course.offeringSource)} 자료 기준 예상`}
          <br />
          {course.meetings.map((time) => `${DAYS[time.day]} ${clockLabel(time.start)}–${clockLabel(time.end)}`).join(' · ')}
        </p>
      )}
      {recognized?.length > 0 && <p className="course-recognition">{recognized.join(' · ')} 인정</p>}
      {warnings.map((warning) => (
        <p className="planner-warning course-warning" key={warning}>
          <CircleAlert className="size-3" aria-hidden="true" /> {warning}
        </p>
      ))}
    </article>
  )
}

function SemesterCard({ semester, recognized, currentTermId, semesters, history, requirements, dragging, setDragging, newSemesterId, actions }) {
  const [over, setOver] = useState(false)
  const current = semester.id === currentTermId
  const wasAdded = semester.id === newSemesterId
  const credits = totalCredits(semester.courses)
  const grade = gpa(semester.courses)
  const creditLimit = requirements.termLimit[semester.term]
  const season = nextSeasonalTerm(semester)
  const canAddSeason = season && !semesters.some((term) => term.id === season.id)
  const destination = dragging && dragging.semesterId !== semester.id
  const dropTarget = destination && !current

  function allowDrop(event) {
    if (!dropTarget) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
    if (!over) setOver(true)
  }

  function dropCourse(event) {
    if (!dropTarget) return
    event.preventDefault()
    setOver(false)
    setDragging(null)
    actions.move(dragging.semesterId, semester.id, dragging.course.id)
  }

  return (
    <section
      className="planner-term" data-new={wasAdded} data-over={Boolean(dropTarget && over)} data-current-term={current}
      aria-label={termLabel(semester)}
      onDragOver={allowDrop}
      onDragLeave={(event) => {
        if (!event.relatedTarget || !event.currentTarget.contains(event.relatedTarget)) setOver(false)
      }}
      onDrop={dropCourse}
    >
      <header className="term-header">
        <div>
          <h3>{termLabel(semester)}</h3>
          <p>{creditLabel(semester.courses)}{semester.courses.length > 0 && ` · 예상 ${formatGpa(grade)}`}</p>
        </div>
        <span className="term-marker" data-current={current}>{current ? '이번 학기' : '계획'}</span>
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger className="semester-menu-trigger" aria-label={`${termLabel(semester)} 학기 메뉴`}>
            <Ellipsis className="size-4" aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="planner-menu">
            <DropdownMenuItem onClick={() => actions.navigate('recommendation', semester)}>
              이 학기 과목 추천
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => actions.navigate('timetable', semester)}>
              이 학기 시간표 만들기
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            {season && (
              <DropdownMenuItem disabled={!canAddSeason} onClick={() => actions.addSemester(season)}>
                {termLabel(season)} 계절학기 추가
              </DropdownMenuItem>
            )}
            <DropdownMenuItem variant="destructive" disabled={current || semesters.length === 1} onClick={() => actions.deleteSemester(semester)}>
              학기 삭제
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </header>
      {creditLimit && credits > creditLimit && <p className="planner-warning term-notice">학점 초과 · 상한 {creditLimit}학점</p>}
      {destination && (
        <p className="term-notice" data-unavailable={Boolean(dropTarget && dragging.course.usualTerm && semester.term !== dragging.course.usualTerm)}>
          {current ? '이번 학기는 불가'
            : dragging.course.usualTerm ? `보통 ${TERM_NAMES[dragging.course.usualTerm]}에만 개설`
              : '열리는지 아직 몰라요'}
        </p>
      )}
      {semester.courses.length === 0 && (current || wasAdded) && (
        <div className="semester-empty">
          <strong>{wasAdded ? '새 학기 추가됨' : '담은 과목 없음'}</strong>
          <span>{wasAdded ? '과목 추가' : '추천 또는 직접 추가'}</span>
        </div>
      )}
      {semester.courses.map((course) => (
        <CourseCard
          recognized={recognized?.get(courseKey(semester, course))}
          key={course.id} course={course} semester={semester} history={history} semesters={semesters}
          currentTermId={currentTermId} dragging={dragging} setDragging={setDragging} actions={actions}
        />
      ))}
      <button type="button" className="semester-add-course" onClick={() => actions.search(semester.id)}>
        <Plus className="size-3.5" aria-hidden="true" /> 과목 추가
        <span className="sr-only"> ({termLabel(semester)})</span>
      </button>
    </section>
  )
}

export function PlannerBoard({ recognized, scrollRef, plan, history, historySource, currentTermId, requirements, newSemesterId, actions }) {
  const [dragging, setDragging] = useState(null)

  // Past terms sit to the left, so the board opens with the current term at the left edge.
  // With only a few planned terms there is not enough to scroll, so the tail makes room for it.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const scroller = scrollRef?.current
      const current = scroller?.querySelector('[data-current-term="true"]')
      const tail = scroller?.querySelector('.semester-tail')
      if (!scroller || !current || !tail) return
      const start = current.getBoundingClientRect().left - scroller.getBoundingClientRect().left + scroller.scrollLeft
      const after = tail.getBoundingClientRect().left - current.getBoundingClientRect().left
      tail.style.width = `${Math.max(0, scroller.clientWidth - after)}px`
      scroller.scrollLeft = start
    })
    return () => cancelAnimationFrame(frame)
  }, [scrollRef, plan.id, history.length, plan.semesters.length])

  return (
    <section className="planner-board" aria-labelledby="semester-board-title">
      <header className="board-title">
        <h2 id="semester-board-title">학기별 계획</h2>
        {historySource === 'example' && <span className="history-example">예시 이수 기록</span>}
        <Button type="button" variant="outline" size="lg" onClick={() => actions.addSemester()}>학기 추가</Button>
      </header>
      <div className="semester-scroll" ref={scrollRef}>
        <div className="semester-list">
          {history.filter((semester) => semester.courses.length > 0).map((semester) => (
            <PastSemesterCard key={semester.id} semester={semester} recognized={recognized} actions={actions} />
          ))}
          {history.length > 0 && <div className="semester-divider" aria-hidden="true" />}
          {plan.semesters.map((semester) => (
            <SemesterCard
              recognized={recognized}
              key={semester.id} semester={semester} currentTermId={currentTermId} semesters={plan.semesters}
              history={history} requirements={requirements} dragging={dragging} setDragging={setDragging}
              newSemesterId={newSemesterId} actions={actions}
            />
          ))}
          <div className="semester-tail" aria-hidden="true" />
        </div>
      </div>
    </section>
  )
}
