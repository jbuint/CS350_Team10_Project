import { useState } from 'react'
import { Check, ChevronDown, CircleAlert } from 'lucide-react'

const UNITS = { credits: '학점', count: '과목', activityUnits: 'AU' }

function RuleRow({ rule, courses, index }) {
  const [open, setOpen] = useState(false)
  const unit = UNITS[rule.measure]
  const missing = Math.max(0, rule.required - rule.done - rule.planned)
  const doneWidth = Math.min(100, (rule.done / rule.required) * 100)
  const planWidth = Math.min(100 - doneWidth, (rule.planned / rule.required) * 100)
  const counted = rule.courses.map((key) => courses.get(key)).filter(Boolean)
  const detailId = `requirement-detail-${index}`

  return (
    <li className="requirement-row bulletin-requirement-row">
      <button
        type="button" className="requirement-toggle" aria-expanded={open}
        aria-controls={open ? detailId : undefined} onClick={() => setOpen(!open)}
      >
        <span className="requirement-name">{rule.title}<ChevronDown className="size-3" aria-hidden="true" /></span>
        <span className="requirement-count">
          <strong>{rule.done + rule.planned}</strong> / {rule.required} {unit}
          <small>이수 {rule.done}{unit} · 계획 {rule.planned}{unit}</small>
        </span>
      </button>
      <div
        className="requirement-track" role="img"
        aria-label={`${rule.title} 이수 ${rule.done}${unit}, 계획 ${rule.planned}${unit}, 부족 ${missing}${unit}`}
      >
        <span style={{ width: `${doneWidth}%` }} />
        <span style={{ width: `${planWidth}%` }} />
      </div>
      {missing > 0 && <p className="planner-warning"><CircleAlert className="size-3" aria-hidden="true" /> {missing}{unit} 부족</p>}
      {rule.checks.length > 0 && (
        <ul className="requirement-checks">
          {rule.checks.map((check) => {
            const met = check.done + check.planned >= check.required
            return (
              <li key={check.label} data-met={met}>
                {met ? <Check className="size-3" aria-hidden="true" /> : <CircleAlert className="size-3" aria-hidden="true" />}
                {check.label} {check.done + check.planned}/{check.required}{UNITS[check.measure]}
              </li>
            )
          })}
        </ul>
      )}
      {open && (
        <div className="requirement-detail" id={detailId}>
          {counted.length ? (
            <ul>
              {counted.map((course) => (
                <li key={course.key} data-planned={course.planned}>
                  <span>{course.title}</span>
                  <small>{course.term}{course.planned ? ' · 계획' : ''}</small>
                </li>
              ))}
            </ul>
          ) : <p>아직 인정된 과목이 없어요.</p>}
          {rule.note && <p className="form-hint">{rule.note}</p>}
        </div>
      )}
    </li>
  )
}

// Requirements grouped as in the bulletin: common, general education, basic, then each track.
// A rule opens to list the courses it counted.
export function RequirementGroups({ evaluation, courses }) {
  return (
    <>
      <div className="requirement-legend" aria-label="요건 막대 범례">
        <span>이수</span><span>계획</span><span>부족</span>
      </div>
      {evaluation.map((category, groupIndex) => (
        <section key={category.title} className="requirements-group" aria-labelledby={`requirement-group-${groupIndex}`}>
          <h3 id={`requirement-group-${groupIndex}`} className="requirements-label">{category.title}</h3>
          <ul className="requirements-list">
            {category.rules.map((rule, ruleIndex) => (
              <RuleRow key={rule.title} rule={rule} courses={courses} index={`${groupIndex}-${ruleIndex}`} />
            ))}
          </ul>
        </section>
      ))}
    </>
  )
}
