import { compareTerms, initialPlanner, makeTerm, newId, termLabel } from '@/features/planner/plannerData.js'
import { applySections } from './applyPlan.js'
import { courseKey } from './catalogCodes.js'
import { validate } from './timetable.js'

const storageKey = (demo) => demo ? 'kaist-planner:demo:v1' : 'kaist-planner:main:v1'
const formKey = (demo) => demo ? 'kaist-planner:demo:timetable:v2' : 'kaist-planner:main:timetable:v2'
const isTarget = ({ year, term }) => (semester) => semester.year === year && semester.term === term
const targetId = ({ planId, year, term }) => `${planId}:${year}-${term}`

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
  const others = semesters.filter((semester) => !isTarget(target)(semester))
  return {
    planName: plan?.name ?? '',
    courses: semesters.find(isTarget(target))?.courses ?? [],
    otherCourses: others.flatMap((semester) => semester.courses.map((course) => ({ ...course, term: termLabel(semester) }))),
    otherSemesters: others,
    history: planner.history ?? [],
  }
}

const signature = (courses) => JSON.stringify(courses.map(({ code, section, credits, placeholder, category }) => [code, section, credits, placeholder, category]))

export function applyTimetable(demo, target, sections, { previewed, offering, options }) {
  const planner = readPlanner(demo)
  if (signature(plannedCourses(planner, target).courses) !== signature(previewed)) return 'stale'
  if (validate(sections, offering, options).length > 0) return 'invalid'

  const plans = planner.plans.map((plan) => {
    if (plan.id !== target.planId) return plan
    const semesters = plan.semesters.some(isTarget(target))
      ? plan.semesters
      : [...plan.semesters, makeTerm(target.year, target.term)].sort(compareTerms)
    return {
      ...plan,
      semesters: semesters.map((semester) => isTarget(target)(semester)
        ? { ...semester, courses: applySections(semester.courses, sections, newId, courseKey) }
        : semester),
    }
  })
  try {
    localStorage.setItem(storageKey(demo), JSON.stringify({ ...planner, plans }))
    return 'saved'
  } catch {
    return 'failed'
  }
}

export function selectPlan(demo, planId) {
  try {
    localStorage.setItem(storageKey(demo), JSON.stringify({ ...readPlanner(demo), activePlanId: planId }))
  } catch {
    // The planner still opens; it just keeps its previous plan.
  }
}

function readForms(demo) {
  try {
    return JSON.parse(localStorage.getItem(formKey(demo))) ?? {}
  } catch {
    return {}
  }
}

export const readTimetableForm = (demo, target) => readForms(demo)[targetId(target)]

export function saveTimetableForm(demo, target, form) {
  try {
    localStorage.setItem(formKey(demo), JSON.stringify({ ...readForms(demo), [targetId(target)]: form }))
  } catch {
    // Conditions then reset the next time the page opens.
  }
}
