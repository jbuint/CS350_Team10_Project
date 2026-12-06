import { compareTerms, makeTerm, newId, termLabel } from '../planner/plannerData.js'
import { applySections } from './applyPlan.js'
import { courseKey } from './catalogCodes.js'
import { completedCourses } from '../planner/plannerMath.js'
import { validate } from './timetable.js'

const isTarget = ({ year, term }) => (semester) => semester.year === year && semester.term === term

export function plannedCourses(planner, target) {
  const plan = planner.plans.find((item) => item.id === target.planId)
  const semesters = plan?.semesters ?? []
  const others = semesters.filter((semester) => !isTarget(target)(semester))
  return {
    planName: plan?.name ?? '',
    courses: semesters.find(isTarget(target))?.courses ?? [],
    otherCourses: others.flatMap((semester) => semester.courses.map((course) => ({ ...course, term: termLabel(semester) }))),
    otherSemesters: others,
    history: planner.history,
  }
}

export function applyTimetable(planner, target, sections, { previewed, offering, options, source }) {
  const plan = planner.plans.find((item) => item.id === target.planId)
  if (!plan || JSON.stringify(plannedCourses(planner, target).courses) !== JSON.stringify(previewed)) {
    return { status: 'stale' }
  }
  const blocked = new Set([...completedCourses(planner.history), ...plannedCourses(planner, target).otherCourses]
    .map((course) => courseKey(course.code)).filter(Boolean))
  if (!offering.length || sections.some((section) => blocked.has(courseKey(section.code)))
      || validate(sections, offering, options).length > 0) return { status: 'invalid' }

  const semesters = plan.semesters.some(isTarget(target))
    ? plan.semesters
    : [...plan.semesters, makeTerm(target.year, target.term)].sort(compareTerms)
  return {
    status: 'saved',
    data: {
      ...planner,
      plans: planner.plans.map((item) => item.id !== target.planId ? item : {
        ...item,
        semesters: semesters.map((semester) => isTarget(target)(semester)
          ? { ...semester, courses: applySections(semester.courses, sections, newId, courseKey, source) }
          : semester),
      }),
    },
  }
}
