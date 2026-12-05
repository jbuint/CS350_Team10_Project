import {
  compareTerms, DEMO_PROFILE, DEMO_REQUIREMENTS, getCurrentTerm, initialPlanner, newId, normalizeCode,
} from '../planner/plannerData.js'
import { flattenCourses, graduationProgress } from '../planner/plannerMath.js'

const RECOMMENDED_CATEGORIES = ['기초필수', '전공필수', '전공선택', '인문사회']

const storageKey = (demo) => (demo ? 'kaist-planner:demo:v1' : 'kaist-planner:main:v1')

export function loadSnapshot(demo) {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey(demo)))
    if (value?.version === 1 && Array.isArray(value.history)
        && value.plans?.some((plan) => plan.id === value.activePlanId)
        && value.plans.every((plan) => Array.isArray(plan.semesters))) {
      return value
    }
  } catch {
    return initialPlanner(demo)
  }
  return initialPlanner(demo)
}

export function findPlan(data, planId) {
  return data.plans.find((plan) => plan.id === planId)
    ?? data.plans.find((plan) => plan.id === data.activePlanId)
}

export function futureSemesters(plan, demo) {
  const current = getCurrentTerm(demo)
  return plan.semesters.filter((semester) => compareTerms(semester, current) > 0)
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
  const plan = findPlan(data, planId)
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

export function afterAddingText(progress, course) {
  const category = progress.categories.find((item) => item.name === course.requirement)
  if (!category) return null
  const total = Math.min(category.required, category.done + category.expected + course.credits)
  return `담으면 ${category.name} ${total} / ${category.required}`
}

export function isRequiredMissing(progress, course) {
  return progress.requiredMissing.some((code) => normalizeCode(code) === normalizeCode(course.code))
}

function appendToSemester(demo, planId, semesterId, course, isDuplicate, slotId = null) {
  const data = loadSnapshot(demo)
  const plan = findPlan(data, planId)
  if (!plan.semesters.some((semester) => semester.id === semesterId)) return { ok: false, reason: 'no-semester' }
  if (isDuplicate && flattenCourses(plan.semesters).some((item) => item.code && normalizeCode(item.code) === normalizeCode(course.code))) {
    return { ok: false, reason: 'duplicate' }
  }
  const next = {
    ...data,
    plans: data.plans.map((item) => (item.id === plan.id
      ? {
        ...item,
        semesters: item.semesters.map((semester) => {
          if (semester.id !== semesterId) return semester
          const hasSlot = slotId && semester.courses.some((existing) => existing.id === slotId && existing.placeholder)
          return {
            ...semester,
            courses: hasSlot
              ? semester.courses.map((existing) => (existing.id === slotId ? course : existing))
              : [...semester.courses, course],
          }
        }),
      }
      : item)),
  }
  try {
    localStorage.setItem(storageKey(demo), JSON.stringify(next))
  } catch {
    return { ok: false, reason: 'storage' }
  }
  return { ok: true }
}

export function addCourseToPlan({ demo, planId, semesterId, course, slotId = null }) {
  const added = {
    id: newId(),
    code: course.code,
    previousCode: course.previousCode ?? undefined,
    title: course.title,
    category: course.category,
    department: course.department,
    credits: course.credits,
    au: course.au ?? 0,
    passFail: course.passFail ?? false,
    grade: '',
  }
  return appendToSemester(demo, planId, semesterId, added, true, slotId)
}

export function addPlaceholderToPlan({ demo, planId, semesterId, category, credits = 3 }) {
  const slot = { id: newId(), title: `${category} (과목 미정)`, category, credits, placeholder: true }
  return appendToSemester(demo, planId, semesterId, slot, false)
}
