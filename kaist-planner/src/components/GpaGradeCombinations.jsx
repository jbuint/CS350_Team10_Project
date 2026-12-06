import { useState } from 'react'

const labels = { mixed: '두 등급 조합', balanced: '같은 등급' }

export default function GpaGradeCombinations({ analysis, formatGpa }) {
  const [selectedId, setSelectedId] = useState(null)
  const scenarios = analysis?.scenarios ?? []
  if (!scenarios.length) return null
  const selected = scenarios.find((scenario) => scenario.id === selectedId) ?? scenarios[0]

  return (
    <section className="gpa-grade-combos" aria-label="목표 GPA 성적 조합">
      <div className="gpa-grade-combos-heading">
        <strong>과목별 성적 조합</strong>
        <span aria-live="polite">예상 GPA {formatGpa(selected.projectedGpa)}</span>
      </div>
      <div className="gpa-combo-options" role="group" aria-label="추천 성적 조합">
        {scenarios.map((scenario) => (
          <button type="button" key={scenario.id} className="gpa-combo-option"
            aria-pressed={scenario.id === selected.id} onClick={() => setSelectedId(scenario.id)}>
            <strong>{labels[scenario.id]}</strong>
            <span>{scenario.distribution.map(({ grade, count }) => `${grade} ${count}과목`).join(' · ')}</span>
          </button>
        ))}
      </div>
      <ul className="gpa-combo-assignments">
        {selected.assignments.map((assignment) => (
          <li key={assignment.id}>
            <span>{assignment.courseName} · {assignment.credit}학점</span>
            <strong>{assignment.grade}</strong>
          </li>
        ))}
      </ul>
    </section>
  )
}
