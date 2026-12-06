import { useId, useState } from 'react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import GpaGradeCombinations from '@/components/GpaGradeCombinations.jsx'
import { termLabel } from './plannerData.js'
import { calculatePlannerTarget, formatGpa, gpa } from './plannerMath.js'

function describe(result) {
  switch (result.status) {
    case 'invalid': return ['목표 평점 확인', result.message, true]
    case 'no-data': return ['계산할 성적 없음', '이수 기록이나 GPA 반영 과목을 추가해 주세요.']
    case 'retake-pending': return ['재수강 예상 성적 필요', '재수강 성적에 따라 기존 점수의 반영이 달라집니다.']
    case 'impossible': return ['현재 계획으로 달성 불가', `가능한 최고 평점 ${formatGpa(result.maxPossible)}`, true]
    case 'already-met': return ['목표 달성', '예상 성적을 입력하지 않은 과목이 없습니다.']
    case 'minimum-enough': return ['최소 합격 성적으로 목표 달성', `남은 GPA 반영 ${result.remainingCredits}학점 기준`]
    default: return [`남은 과목 평균 ${formatGpa(result.neededAverage)} 필요`, `예상 성적을 입력하지 않은 ${result.remainingCredits}학점 기준`]
  }
}

export default function PlannerGpaPanel({ history, plan, values, onTarget, onUpload, onManual }) {
  const targetId = useId()
  const [input, setInput] = useState(null)
  const draft = input ?? (plan.targetGpa == null ? '' : String(plan.targetGpa))
  const analysis = draft === '' ? null : calculatePlannerTarget(history, plan.semesters, draft)
  const result = analysis && describe(analysis)

  function change(value) {
    setInput(value)
    const next = Number(value)
    if (value === '' || (Number.isFinite(next) && next >= 0 && next <= 4.3)) onTarget(value === '' ? null : next)
  }

  return (
    <div className="planner-gpa">
      <dl className="major-gpa">
        <dt>전공 평점 (현재 → 예상)</dt>
        <dd>{formatGpa(values.major)} → {formatGpa(values.projectedMajor)}</dd>
      </dl>
      <div className="planner-field">
        <label htmlFor={targetId}>목표 누적 평점</label>
        <div className="gpa-target-input">
          <Input id={targetId} type="number" min="0" max="4.3" step="0.01" value={draft}
            aria-describedby={`${targetId}-range`} aria-invalid={analysis?.status === 'invalid'}
            onBlur={() => setInput(null)} onChange={(event) => change(event.target.value)} />
          <span aria-hidden="true">/ 4.3</span>
        </div>
        <p id={`${targetId}-range`} className="requirements-label">0.00 ~ 4.30</p>
      </div>
      {result && (
        <Alert className="gpa-target-result" variant={result[2] ? 'destructive' : 'default'} role="status">
          <AlertTitle>{result[0]}</AlertTitle>
          <AlertDescription>{result[1]}</AlertDescription>
        </Alert>
      )}
      <GpaGradeCombinations analysis={analysis} formatGpa={formatGpa} />
      <p className="requirements-label">AP와 S/P는 이수학점에 반영하며 평점 계산에서 제외합니다.</p>
      <div className="gpa-record-actions" aria-label="성적 기록 관리" role="group">
        <Button type="button" variant="outline" onClick={onUpload}>성적표 업로드</Button>
        <Button type="button" variant="outline" onClick={() => onManual()}>성적 직접 입력</Button>
      </div>
      <p className="requirements-label">평점 반영 학점 · 현재 {values.currentCredits}학점 / 예상 {values.projectedCredits}학점</p>
      {history.length > 0 && (
        <div className="gpa-history">
          <h3>학기별 성적</h3>
          {history.map((semester) => (
            <details className="academic-grade-term" key={semester.id}>
              <summary>{termLabel(semester)} · 학기 평점 {formatGpa(gpa(semester.courses))}</summary>
              <ul>{semester.courses.map((course) => (
                <li key={course.id}>
                  <span>{course.title} · {course.grade}</span>
                  <button type="button" className="planner-text-button" onClick={() => onManual({ semester, course })}
                    aria-label={`${course.title} 성적 수정`}>수정</button>
                </li>
              ))}</ul>
            </details>
          ))}
        </div>
      )}
      {values.retakes.some((record) => record.attemptCount > 1 || record.selectedGrade === null) && (
        <div className="gpa-history">
          <h3>재수강 및 미확정 성적</h3>
          <ul>{values.retakes.filter((record) => record.attemptCount > 1 || record.selectedGrade === null).map((record) => (
            <li key={record.courseCode}>
              <span>{record.courseName ?? record.courseCode}</span>
              <strong>{record.selectedGrade ?? '최종 성적 확인 필요'}</strong>
            </li>
          ))}</ul>
        </div>
      )}
    </div>
  )
}
