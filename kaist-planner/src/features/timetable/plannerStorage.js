import { compareTerms, initialPlanner, makeTerm, newId } from '@/features/planner/plannerData.js'
import { applySections, withoutCourses } from './applyPlan.js'

// Reads and writes the same storage as PlannerPage until the planner exposes an update API.
const storageKey = (demo) => demo ? 'kaist-planner:demo:v1' : 'kaist-planner:main:v1'
const isTarget = ({ year, term }) => (semester) => semester.year === year && semester.term === term

export function readPlanner(demo) {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey(demo)))
    if (value?.version === 1 && Array.isArray(value.plans)) return value
  } catch {
    // Storage may be unavailable; the planner then starts from its own example.
  }
  return initialPlanner(demo)
}

export function plannedCourses(planner, target) {
  const plan = planner.plans.find((item) => item.id === target.planId)
  const semesters = plan?.semesters ?? []
  return {
    planName: plan?.name ?? '',
    courses: semesters.find(isTarget(target))?.courses ?? [],
    otherCourses: semesters.filter((semester) => !isTarget(target)(semester)).flatMap((semester) => semester.courses),
  }
}

export function saveTimetable(demo, target, sections) {
  const planner = readPlanner(demo)
  const plans = planner.plans.map((plan) => {
    if (plan.id !== target.planId) return plan
    const semesters = plan.semesters.some(isTarget(target))
      ? plan.semesters
      : [...plan.semesters, makeTerm(target.year, target.term)].sort(compareTerms)
    return {
      ...plan,
      semesters: semesters.map((semester) => isTarget(target)(semester)
        ? { ...semester, courses: applySections(semester.courses, sections, newId) }
        : { ...semester, courses: withoutCourses(semester.courses, sections) }),
    }
  })
  try {
    localStorage.setItem(storageKey(demo), JSON.stringify({ ...planner, plans }))
    return true
  } catch {
    return false
  }
}

export function selectPlan(demo, planId) {
  try {
    localStorage.setItem(storageKey(demo), JSON.stringify({ ...readPlanner(demo), activePlanId: planId }))
  } catch {
    // The planner still opens; it just keeps its previous plan.
  }
}
