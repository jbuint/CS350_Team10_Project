import {
  compareTerms, DEMO_PROFILE, DEMO_REQUIREMENTS, getCurrentTerm, newId, normalizeCode,
} from '../planner/plannerData.js'
import { flattenCourses, graduationProgress } from '../planner/plannerMath.js'
import { recommend } from './recommend.js'
import catalog from './recommendCourses.json'

export const CREDIT_OPTIONS = [
  { value: '9-15', label: '9 ~ 15', min: 9, max: 15 },
  { value: '12-18', label: '12 ~ 18', min: 12, max: 18 },
  { value: '15-21', label: '15 ~ 21', min: 15, max: 21 },
  { value: 'none', label: '제한 없음' },
]
export const RECOMMEND_DEPARTMENTS = Object.keys(catalog).filter((name) => name !== '요약')

const RECOMMENDED_CATEGORIES = ['기초필수', '전공필수', '전공선택', '인문사회']

export function futureSemesters(plan, demo) {
  const current = getCurrentTerm(demo)
  return plan.semesters.filter((semester) => compareTerms(semester, current) >= 0)
}

function secondaryDepartment(requirements) {
  return String(requirements.secondaryMajor?.label ?? '').split('·').at(-1).trim()
}

function mainDepartment(profile, departments) {
  return departments.find((name) => name.startsWith(profile.department))
}

export function buildNeeds(progress, departments, requirements = DEMO_REQUIREMENTS, profile = DEMO_PROFILE) {
  const needs = []
  const mainDept = mainDepartment(profile, departments)
  for (const category of progress.categories) {
    if (!(category.missing > 0) || !RECOMMENDED_CATEGORIES.includes(category.name)) continue
    const isMajor = category.name === '전공필수' || category.name === '전공선택'
    if (isMajor) needs.push({ category: category.name, missing: category.missing, dept: mainDept, label: '주전공' })
    else needs.push({ category: category.name, missing: category.missing })
  }

  const secondary = requirements.secondaryMajor
  const secondaryDept = secondaryDepartment(requirements)
  if (secondary && departments.includes(secondaryDept)) {
    const prefix = secondary.prefix.toUpperCase()
    const credits = [...progress.completed, ...progress.planned]
      .filter((course) => String(course.code).toUpperCase().startsWith(prefix))
      .reduce((sum, course) => sum + course.credits, 0)
    const missing = Math.max(0, secondary.required - credits)
    if (missing > 0) {
      needs.push({ category: '전공필수', missing, dept: secondaryDept, label: '복수전공' })
      needs.push({ category: '전공선택', missing, dept: secondaryDept, label: '복수전공' })
    }
  }
  return needs
}

export function slotNeeds(progress, departments, slot, requirements = DEMO_REQUIREMENTS, profile = DEMO_PROFILE) {
  const matching = buildNeeds(progress, departments, requirements, profile)
    .filter((need) => need.category === slot.category)
    .map((need) => ({ ...need, missing: need.missing + slot.credits }))
  if (matching.length > 0) return matching
  const isMajor = slot.category === '전공필수' || slot.category === '전공선택'
  if (!isMajor) return [{ category: slot.category, missing: slot.credits }]
  const secondaryDept = secondaryDepartment(requirements)
  return [
    { category: slot.category, missing: slot.credits, dept: mainDepartment(profile, departments), label: '주전공' },
    ...(departments.includes(secondaryDept)
      ? [{ category: slot.category, missing: slot.credits, dept: secondaryDept, label: '복수전공' }]
      : []),
  ].filter((need) => need.dept)
}

export function buildContext(data, planId, targetId, departments, requirements = DEMO_REQUIREMENTS, slot = null) {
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

export function recommendationsForTerm(snapshot, planId, target, requirements, preferences = {}, slot) {
  const context = buildContext(snapshot, planId, target.id, RECOMMEND_DEPARTMENTS, requirements, slot)
  const range = CREDIT_OPTIONS.find((option) => option.value === (preferences.credits ?? '9-15')) ?? {}
  return { context, result: recommend({
    data: catalog, completed: context.completed, planned: context.planned, needs: context.needs,
    include: preferences.include, exclude: preferences.exclude, requiredCodes: context.progress.requiredMissing, credits: { min: range.min, max: range.max },
    plannedCredits: Math.max(0, context.plannedCredits - (slot?.credits ?? 0)),
    targetTerm: target.term, interest: preferences.interest, retake: preferences.retake === 'include',
  }) }
}

export function afterAddingText(progress, course) {
  const category = progress.categories.find((item) => item.name === course.requirement)
  if (!category) return null
  const total = Math.min(category.required, category.done + category.expected + course.credits)
  return `담으면 ${category.name} ${total} / ${category.required}`
}

export function isRequiredMissing(progress, course) {
  return progress.requiredMissing.some((code) => normalizeCode(code) === normalizeCode(course.code))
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
