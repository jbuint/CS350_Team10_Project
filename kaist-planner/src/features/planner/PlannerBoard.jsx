import { useState } from 'react'
import { ChevronDown, ChevronRight, CircleAlert, Ellipsis, Lock, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DAYS } from '../../../shared/meetingTimes.js'
import { clockLabel } from '../timetable/gridLayout.js'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { categoryName, courseMeta, GRADE_POINTS, nextSeasonalTerm, TERM_NAMES, termLabel } from './plannerData.js'
import { calculateGpa, completedCourses, courseWarnings, creditLabel, formatGpa, gpa, totalCredits } from './plannerMath.js'
import { courseKey } from '../requirements/requirements.js'

const HISTORY_CATEGORIES = ['전공필수', '전공선택', '기초필수', '인문사회', '자유선택']

function HistoryCard({ history, source, recognized, actions }) {
  const [expanded, setExpanded] = useState(false)
  const [activeTerm, setActiveTerm] = useState(null)
  const completed = completedCourses(history)

  return (
    <section className="planner-term planner-history" data-expanded={expanded} aria-label="이수 완료">
      <header className="term-header">
        <div>
          <h3>이수 완료</h3>
          <p>{history.filter((semester) => semester.year > 0).length}학기 · {totalCredits(completed)}학점</p>
        </div>
        <span className="term-marker"><Lock className="size-3" aria-hidden="true" /> 이수</span>
      </header>
      {expanded ? (
        <div id="planner-history-terms" className="history-terms">
          {history.map((semester) => {
            const open = activeTerm === semester.id
            return (
              <div key={semester.id}>
                <button
                  type="button" className="history-term" aria-expanded={open}
                  aria-controls={open ? `history-${semester.id}` : undefined}
                  onClick={() => setActiveTerm(open ? null : semester.id)}
                >
                  <strong>{termLabel(semester)}</strong>
                  <span>{creditLabel(completedCourses([semester]))} · {formatGpa(gpa(semester.courses))}</span>
                  <ChevronRight className="size-3" aria-hidden="true" />
                </button>
                {open && (
                  <ul id={`history-${semester.id}`}>
                    {semester.courses.map((course) => (
                      <li className="history-course" key={course.id}>
                        <span>{course.title}</span>
                        <strong>{course.grade}</strong>
                        <small>{courseMeta(course)}</small>
                        {recognized?.get(courseKey(semester, course)) && (
                          <small className="course-recognition">{recognized.get(courseKey(semester, course)).join(' · ')} 인정</small>
                        )}
                        <button
                          type="button" className="planner-text-button history-usage"
                          aria-label={`${course.title} 사용처 설정`}
                          onClick={() => actions.usage(courseKey(semester, course), course.title)}
                        >
                          사용처
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )
          })}
        </div>
      ) : (
        <dl className="history-summary">
          <div><dt>평점</dt><dd>{formatGpa(calculateGpa(history, []).current)}</dd></div>
          {HISTORY_CATEGORIES.map((label) => (
            <div key={label}>
              <dt>{label}</dt><dd>{totalCredits(completed.filter((course) => categoryName(course.category) === label))}</dd>
            </div>
          ))}
        </dl>
      )}
      {history.length > 0 && (
        <button
          className="planner-text-button history-toggle" type="button" aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? '접기' : '학기별로 보기'} <ChevronDown className="size-3" aria-hidden="true" />
        </button>
      )}
      {source === 'example' && <span className="history-example">예시 이수 기록</span>}
      {history.length === 0 && <span className="history-example">이수 기록 없음</span>}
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
      className="planner-term" data-new={wasAdded} data-over={Boolean(dropTarget && over)}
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

  return (
    <section className="planner-board" aria-labelledby="semester-board-title">
      <header className="board-title">
        <h2 id="semester-board-title">학기별 계획</h2>
        <Button type="button" variant="outline" size="lg" onClick={() => actions.addSemester()}>학기 추가</Button>
      </header>
      <div className="semester-scroll" ref={scrollRef}>
        <div className="semester-list">
          <HistoryCard history={history} source={historySource} recognized={recognized} actions={actions} />
          {plan.semesters.map((semester) => (
            <SemesterCard
              recognized={recognized}
              key={semester.id} semester={semester} currentTermId={currentTermId} semesters={plan.semesters}
              history={history} requirements={requirements} dragging={dragging} setDragging={setDragging}
              newSemesterId={newSemesterId} actions={actions}
            />
          ))}
        </div>
      </div>
    </section>
  )
}
