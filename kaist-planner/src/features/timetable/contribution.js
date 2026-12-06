import { graduationProgress } from '../planner/plannerMath.js'
import { catalog } from '../planner/plannerData.js'
import { changesBetween, evaluate, requiredMissing } from '../requirements/requirements.js'
import ruleData from '../requirements/rules.json' with { type: 'json' }
import { timetableCourses } from './applyPlan.js'

// What a timetable adds to the remaining graduation requirements. With a bulletin profile (graduation)
// it uses the same rules as the requirements panel; otherwise the older per-department table.
export function contribution(sections, { history, semesters, requirements, graduation, usage }) {
  const courses = timetableCourses(sections).map((course) => ({ ...course, title: course.name, grade: '', au: 0 }))
  const withTimetable = [...semesters, { id: 'timetable-preview', year: 0, term: 'spring', courses }]
  if (graduation) {
    const before = evaluate(graduation, history, semesters, ruleData, catalog, usage)
    const after = evaluate(graduation, history, withTimetable, ruleData, catalog, usage)
    const total = (categories) => categories.flatMap((category) => category.rules)
      .find((rule) => rule.title === '졸업 이수 학점')
    const [totalBefore, totalAfter] = [total(before), total(after)]
    return {
      categories: changesBetween(before, after),
      total: totalBefore && totalAfter ? totalAfter.planned - totalBefore.planned : 0,
      requiredCourses: requiredMissing(before).filter((code) => !requiredMissing(after).includes(code)),
    }
  }
  if (!requirements) return null
  const before = graduationProgress(history, semesters, requirements)
  const after = graduationProgress(history, withTimetable, requirements)

  const categories = before.categories
    .map((category, index) => ({ name: category.name, unit: category.unit, filled: category.missing - after.categories[index].missing, left: after.categories[index].missing }))
    .filter((category) => category.filled > 0)
  return {
    categories,
    total: Math.max(0, after.plannedCredits - before.plannedCredits),
    requiredCourses: before.requiredMissing.filter((code) => !after.requiredMissing.includes(code)),
  }
}
