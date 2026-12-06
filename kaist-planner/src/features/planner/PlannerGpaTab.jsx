import { useState } from 'react'
import { Input } from '@/components/ui/input'
import { calculatePlannerTarget, formatGpa } from './plannerMath.js'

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

export default function PlannerGpaTab({ history, plan, values, onTarget }) {
  const [draft, setDraft] = useState(plan.targetGpa == null ? '' : String(plan.targetGpa))
  const result = draft === '' ? null : describe(calculatePlannerTarget(history, plan.semesters, draft))

  function change(value) {
    setDraft(value)
    const next = Number(value)
    if (value === '' || (Number.isFinite(next) && next >= 0 && next <= 4.3)) onTarget(value === '' ? null : next)
  }

  return (
    <div className="planner-gpa">
      <div className="major-gpa">
        <span>전공 평점 (지금 → 예상)</span>
        <strong>{formatGpa(values.major)} → {formatGpa(values.projectedMajor)}</strong>
      </div>
      <label className="grid gap-1 font-semibold">
        목표 누적 평점
        <Input type="number" min="0" max="4.3" step="0.01" placeholder="0.00 ~ 4.30" value={draft}
          aria-invalid={draft !== '' && (Number(draft) < 0 || Number(draft) > 4.3)}
          onChange={(event) => change(event.target.value)} />
      </label>
      {result && (
        <div className={result[2] ? 'planner-required-alert' : 'major-gpa'} role="status">
          <div><strong>{result[0]}</strong><p>{result[1]}</p></div>
        </div>
      )}
      <p className="requirements-label">S/U(P/F) 과목은 평점 계산 제외</p>
    </div>
  )
}
