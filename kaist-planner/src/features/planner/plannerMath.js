import { calculateGpa as summarizeRows, earnsCredit, normalizeGrade, resolveRetakes, suggestGradeCombinations } from '../../lib/gpa.js'
import { findCatalogCourse } from '../../lib/courseCodes.js'
import { GRADE_POINTS, categoryName, compareTerms, normalizeCode, termLabel, TERM_NAMES } from './plannerData.js'

export const totalCredits = (courses) => courses.reduce((sum, course) => sum + course.credits, 0)
export const totalAu = (courses) => courses.reduce((sum, course) => sum + (course.au ?? 0), 0)
export const creditLabel = (courses) => {
  const credits = totalCredits(courses)
  const au = totalAu(courses)
  return au ? `${credits}학점 · ${au}AU` : `${credits}학점`
}

export const flattenCourses = (semesters) => semesters.flatMap((semester) => semester.courses)

export function gpaTotals(courses) {
  return courses.reduce((total, course) => {
    const grade = normalizeGrade(course.grade)
    if (!course.placeholder && !course.passFail && Object.hasOwn(GRADE_POINTS, grade)) {
      total.points += GRADE_POINTS[grade] * course.credits
      total.credits += course.credits
    }
    return total
  }, { points: 0, credits: 0 })
}

function average({ points, credits }) {
  return credits ? points / credits : null
}

export const gpa = (courses) => average(gpaTotals(courses))
export function formatGpa(value) {
  if (value === null) return '—'
  const tolerance = Number.EPSILON * Math.max(1, Math.abs(value))
  return (Math.round((value + tolerance) * 100) / 100).toFixed(2)
}

const plannedPass = (course) => !course.grade || earnsCredit(course.grade)
const departmentOf = (course) => findCatalogCourse(course.code)?.department || course.department
const categoryOf = (course) => categoryName(findCatalogCourse(course.code)?.category || course.category)
const isMajor = (course, department) => ['전공필수', '전공선택'].includes(categoryOf(course))
  && (!department || departmentOf(course) === department)
const codesContain = (codes, course) => codes?.some((code) => normalizeCode(code) === normalizeCode(course.code))

// Research and seminar courses (category 연구/세미나, or serial 90000 and above, like 개별연구 ID.91100)
// earn credit every term they are taken, so each passing attempt counts instead of only the latest.
export const isRepeatable = (course) => /연구|세미나/.test(String(course.category ?? ''))
  || Number(String(course.code ?? '').split('.')[1]) >= 90000

export function completedAttempts(history) {
  const rows = toGradeRows(history)
  const repeated = rows.filter((row) => isRepeatable(row.course) && earnsCredit(row.grade))
  const resolved = resolveRetakes(rows.filter((row) => !isRepeatable(row.course))).rows.filter((row) => earnsCredit(row.grade))
  return [...resolved, ...repeated]
}

export function completedCourses(history) {
  return completedAttempts(history).map((row) => row.course)
}

function toGradeRows(semesters, department) {
  return [...semesters].sort(compareTerms).flatMap((semester) => semester.courses.flatMap((course) => (
    course.placeholder ? [] : [{
      course,
      semester,
      id: `${semester.id}:${course.id ?? course.code}`,
      courseCode: course.code,
      courseName: course.title,
      term: termLabel(semester),
      grade: course.grade,
      credit: course.credits,
      counted: !course.passFail,
      courseProcess: course.courseProcess || findCatalogCourse(course.code)?.courseProcess,
      retake: course.retake,
      isMajor: isMajor(course, department),
    }]
  )))
}

export function calculateGpa(history, semesters, department) {
  const earned = toGradeRows(history, department)
  const projected = [...earned, ...toGradeRows(semesters, department).filter((row) => row.grade && row.counted)]
  const currentResult = summarizeRows(earned)
  const projectedResult = summarizeRows(projected)
  return {
    current: currentResult.gpa,
    projected: projectedResult.gpa,
    major: summarizeRows(earned.filter((row) => row.isMajor)).gpa,
    projectedMajor: summarizeRows(projected.filter((row) => row.isMajor)).gpa,
    currentCredits: currentResult.countedCredits,
    projectedCredits: projectedResult.countedCredits,
    retakes: currentResult.retakeDecisions,
  }
}

export function calculatePlannerTarget(history, semesters, targetGpa) {
  return suggestGradeCombinations({ earnedRows: toGradeRows(history), plannedRows: toGradeRows(semesters), targetGpa })
}

function creditForRule(courses, rule) {
  const externalMajors = (course) => isMajor(course) && departmentOf(course) && departmentOf(course) !== rule.department
  if (rule.kind === 'fusionDepartments') return new Set(courses.filter(externalMajors).map(departmentOf)).size
  if (rule.kind === 'fusion') return totalCredits(courses.filter(externalMajors))
  if (rule.unit === 'AU') return totalAu(courses.filter((course) => categoryName(course.category) === '교양필수'
    || /^(체육|인성|리더십)/.test(course.category)))
  if (!rule.kind) return totalCredits(courses.filter((course) => categoryName(course.category) === rule.name))

  const match = (course) => {
    if (codesContain(rule.codes, course)) return true
    if (rule.kind === 'research' || (rule.kind === 'required' && rule.codes)) return false
    if (!isMajor(course, rule.department)) return false
    if (rule.kind === 'major') return true
    return categoryOf(course) === (rule.kind === 'elective' ? '전공선택' : '전공필수')
  }
  // A reserved minimum must also be satisfied by distinct elective credits.
  const matched = courses.filter(match)
  const distinct = rule.alternatives?.reduce((result, codes) => {
    const group = result.filter((course) => codesContain(codes, course))
    if (group.length <= 1) return result
    const preferred = group.reduce((best, course) => course.credits > best.credits ? course : best)
    return result.filter((course) => course === preferred || !codesContain(codes, course))
  }, matched) ?? matched
  if (rule.unit === '과목') return distinct.length
  const excessCredits = rule.excess
    ? Math.max(0, totalCredits(courses.filter((course) => codesContain(rule.excess.codes, course))) - rule.excess.required)
    : 0
  const eligible = totalCredits(distinct) + excessCredits
  if (!rule.reserve) return eligible
  const upperLevel = totalCredits(courses.filter((course) => match(course)
    && Number(findCatalogCourse(course.code)?.code.split('.')[1]?.[0]) >= rule.minLevel))
  return Math.min(upperLevel, Math.max(0, eligible - rule.reserve))
}

export function graduationProgress(history, semesters, requirements) {
  const completed = completedCourses(history)
  const completedCodes = new Set(completed.map((course) => normalizeCode(course.code)))
  const scheduled = new Map()
  for (const course of flattenCourses([...semesters].sort(compareTerms))) {
    const key = normalizeCode(course.code)
    if (!course.placeholder && key && plannedPass(course) && !completedCodes.has(key)) scheduled.set(key, course)
  }
  const planned = [...scheduled.values()]
  const covered = [...completed, ...planned]
  const coveredCodes = new Set(covered.filter((course) => !course.placeholder).map((course) => normalizeCode(course.code)))

  const categories = requirements.categories.map((rule) => {
    const { name, required, unit = '학점' } = rule
    const done = creditForRule(completed, rule)
    const expected = creditForRule(covered, rule) - done
    return { name, required, unit, done, expected, missing: Math.max(0, required - done - expected) }
  })
  const groups = (requirements.groups ?? []).map(({ name, codes, min }) => {
    const keys = new Set(codes.map(normalizeCode))
    const done = [...keys].filter((key) => completedCodes.has(key)).length
    const withPlan = [...keys].filter((key) => coveredCodes.has(key)).length
    return { name, min, done, expected: withPlan - done, missing: Math.max(0, min - withPlan), missingCodes: codes.filter((code) => !coveredCodes.has(normalizeCode(code))) }
  })
  const earnedCredits = totalCredits(completed)
  const plannedCredits = totalCredits(planned)
  return {
    completed, planned, categories, groups, earnedCredits, plannedCredits,
    unearned: requirements.total == null ? null : Math.max(0, requirements.total - earnedCredits),
    afterPlan: requirements.total == null ? null : Math.max(0, requirements.total - earnedCredits - plannedCredits),
    requiredMissing: requirements.requiredCourses.filter((code) => !coveredCodes.has(normalizeCode(code))),
  }
}

export function courseWarnings(course, semester, history, semesters) {
  const warnings = []
  const prerequisite = course.prerequisite
  if (prerequisite) {
    const prior = [...completedCourses(history), ...flattenCourses(semesters.filter((term) => compareTerms(term, semester) < 0)).filter(plannedPass)]
    if (!prior.some((candidate) => normalizeCode(candidate.code) === normalizeCode(prerequisite.code))) {
      warnings.push(`선수과목: ${prerequisite.title} 미이수`)
    }
  }
  if (course.usualTerm && semester.term !== course.usualTerm) warnings.push(`보통 ${TERM_NAMES[course.usualTerm]}에만 개설`)
  return warnings
}
