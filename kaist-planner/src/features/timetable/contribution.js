import { graduationProgress } from '@/features/planner/plannerMath.js'
import { timetableCourses } from './applyPlan.js'

export function contribution(sections, { history, semesters, requirements }) {
  if (!requirements) return null
  const courses = timetableCourses(sections).map((course) => ({ ...course, title: course.name, grade: '', au: 0 }))
  const before = graduationProgress(history, semesters, requirements)
  const after = graduationProgress(history, [...semesters, { year: 0, term: 'spring', courses }], requirements)

  const categories = before.categories
    .map((category, index) => ({ name: category.name, unit: category.unit, filled: category.missing - after.categories[index].missing, left: after.categories[index].missing }))
    .filter((category) => category.filled > 0)
  return {
    categories,
    total: categories.filter((category) => category.unit !== 'AU').reduce((sum, category) => sum + category.filled, 0),
    requiredCourses: before.requiredMissing.filter((code) => !after.requiredMissing.includes(code)),
  }
}
