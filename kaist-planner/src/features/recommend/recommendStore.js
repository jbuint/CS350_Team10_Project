import { academicRequirements } from '../planner/academicRequirements.js'
import {
  catalog, compareTerms, getCurrentTerm, newId, normalizeCode,
} from '../planner/plannerData.js'
import { flattenCourses, graduationProgress } from '../planner/plannerMath.js'
import { recommend } from './recommend.js'
import { afterAddingCourse, requirementNeeds } from './requirementNeeds.js'
import { evaluate, fromAcademicProfile, requiredMissing } from '../requirements/requirements.js'
import ruleData from '../requirements/rules.json' with { type: 'json' }
import { offeredCourses } from '../planner/termOfferings.js'

export const CREDIT_OPTIONS = [
  { value: '9-15', label: '9 ~ 15', min: 9, max: 15 },
  { value: '12-18', label: '12 ~ 18', min: 12, max: 18 },
  { value: '15-21', label: '15 ~ 21', min: 15, max: 21 },
  { value: 'none', label: '제한 없음' },
]
export const RECOMMEND_DEPARTMENTS = [...new Set(catalog.map((course) => course.department).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ko'))

export const REQUIRED_LIMITS = { 기초필수: 2, 전공필수: 3 }

const RECOMMENDED_CATEGORIES = ['기초필수', '전공필수', '전공선택', '인문사회']

export function futureSemesters(plan, demo) {
  const current = getCurrentTerm(demo)
  return plan.semesters.filter((semester) => compareTerms(semester, current) >= 0)
}

export function buildNeeds(progress, departments, requirements = academicRequirements()) {
  return progress.categories.flatMap((category) => {
    if (!(category.missing > 0)) return []
    const rule = requirements.categories.find((item) => item.name === category.name)
    if (rule?.department && !departments.includes(rule.department)) return []
    if (rule && ['major', 'required', 'elective'].includes(rule.kind)) {
      const kinds = rule.kind === 'major' ? ['전공필수', '전공선택'] : [rule.kind === 'required' ? '전공필수' : '전공선택']
      return kinds.map((kind) => ({ category: kind, missing: category.missing, dept: rule.department, label: category.name }))
    }
    if (!RECOMMENDED_CATEGORIES.includes(category.name)) return []
    return [{ category: category.name, missing: category.missing }]
  })
}

export function slotNeeds(progress, departments, slot, requirements = academicRequirements()) {
  const matching = buildNeeds(progress, departments, requirements)
    .filter((need) => need.category === slot.category)
  if (matching.length) return matching
  const dept = ['전공필수', '전공선택'].includes(slot.category) ? requirements.mainDepartment : undefined
  return [{ category: slot.category, missing: slot.credits, dept }]
}

export function buildContext(data, planId, targetId, departments, requirements = academicRequirements(), slot = null) {
  const plan = data.plans.find((item) => item.id === planId)
  const progress = graduationProgress(data.history, plan.semesters, requirements)
  const target = plan.semesters.find((semester) => semester.id === targetId)
  const inPlan = flattenCourses(plan.semesters).filter((course) => course.code)
  return {
    plan,
    progress,
    completed: progress.completed.map((course) => course.code),
    planned: inPlan.map((course) => course.code),
    plannedCredits: (target?.courses ?? []).reduce((sum, course) => sum + (course.credits ?? 0), 0),
    needs: slot ? slotNeeds(progress, departments, slot, requirements) : buildNeeds(progress, departments, requirements),
  }
}

export function recommendationsForTerm(snapshot, planId, target, requirements, preferences = {}, slot, offering, forTimetable = false, academicProfile) {
  const built = buildContext(snapshot, planId, target.id, RECOMMEND_DEPARTMENTS, requirements, slot)
  // Required courses come from the bulletin rules when the profile has them, as in the requirements panel.
  const graduation = academicProfile && fromAcademicProfile(academicProfile, ruleData.tracks)
  const context = graduation
    ? { ...built, requiredMissing: requiredMissing(evaluate(graduation, snapshot.history, built.plan.semesters, ruleData, catalog, built.plan.usage)) }
    : { ...built, requiredMissing: built.progress.requiredMissing }
  const range = CREDIT_OPTIONS.find((option) => option.value === (preferences.credits ?? '9-15')) ?? {}
  const rows = offeredCourses(offering)
  const fromRules = academicProfile && offering.kind !== 'missing'
    ? requirementNeeds({ academicProfile, history: snapshot.history, semesters: context.plan.semesters, target, rows })
    : null
  const slotMatches = fromRules && slot ? fromRules.filter((need) => need.category === slot.category) : []
  const needs = fromRules && (!slot || slotMatches.length) ? (slot ? slotMatches : fromRules) : context.needs
  const available = new Map(rows.map((course) => [normalizeCode(course.code), course.credits]))
  const plannedCredits = (context.plan.semesters.find((semester) => semester.id === target.id)?.courses ?? [])
    .reduce((credits, course) => credits + (available.get(normalizeCode(course.code)) ?? 0), 0)
  if (offering.kind === 'missing') return {
    context, rows, result: { status: 'empty', message: offering.label, results: [], recommendedCodes: [], notes: [] },
  }
  const result = recommend({
    offeringRows: rows, offeringLabel: offering.label, projected: offering.kind === 'projected', completed: context.completed, planned: context.planned, needs,
    include: preferences.include, exclude: preferences.exclude, requiredCodes: context.requiredMissing,
    max: forTimetable ? 12 : undefined, credits: forTimetable ? undefined : { min: range.min, max: range.max },
    plannedCredits,
    limits: forTimetable ? undefined : REQUIRED_LIMITS,
    targetTerm: target.term, interest: preferences.interest, retake: preferences.retake === 'include',
  })
  if (!fromRules || forTimetable) return { context, rows, result }
  // The "담으면" line follows the same bulletin rules as the requirements panel.
  const byCode = new Map(rows.map((row) => [row.code, row]))
  const results = result.results.map((item) => ({
    ...item,
    after: afterAddingCourse({
      academicProfile, history: snapshot.history, semesters: context.plan.semesters, target,
      course: { ...item, ...byCode.get(item.code) }, usage: context.plan.usage,
    }),
  }))
  return { context, rows, result: { ...result, results } }
}

export function afterAddingText(progress, course) {
  const category = progress.categories.find((item) => item.name === course.requirement)
  if (!category) return null
  const total = Math.min(category.required, category.done + category.expected + course.credits)
  return `담으면 ${category.name} ${total} / ${category.required}`
}

export function isRequiredMissing(context, course) {
  return context.requiredMissing.some((code) => normalizeCode(code) === normalizeCode(course.code))
}

export function insertRecommendation(data, { planId, semesterId, course, slotId, placeholder }) {
  const plan = data.plans.find((item) => item.id === planId)
  const target = plan?.semesters.find((semester) => semester.id === semesterId)
  if (!target) return { status: 'no-semester' }
  if (slotId && !target.courses.some((item) => item.id === slotId && item.placeholder)) return { status: 'stale' }
  if (!placeholder && flattenCourses(plan.semesters).some((item) => item.code && normalizeCode(item.code) === normalizeCode(course.code))) {
    return { status: 'duplicate' }
  }

  const added = placeholder
    ? { id: newId(), title: `${course.category} (과목 미정)`, category: course.category, credits: course.credits, placeholder: true }
    : { ...course, id: newId(), courseProcess: course.courseProcess ?? '학사', grade: '', au: course.au ?? 0 }
  const courses = slotId ? target.courses.map((item) => (item.id === slotId ? added : item)) : [...target.courses, added]
  return {
    status: 'saved',
    data: { ...data, plans: data.plans.map((item) => item.id !== planId ? item : {
      ...item,
      semesters: item.semesters.map((semester) => semester.id !== semesterId ? semester : { ...semester, courses }),
    }) },
  }
}
