import { calculateGpa as summarizeRows, calculateTarget, suggestGradeCombinations } from '@/lib/gpa.js'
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
    if (!course.placeholder && !course.passFail && Object.hasOwn(GRADE_POINTS, course.grade)) {
      total.points += GRADE_POINTS[course.grade] * course.credits
      total.credits += course.credits
    }
    return total
  }, { points: 0, credits: 0 })
}

function average({ points, credits }) {
  return credits ? points / credits : null
}

export const gpa = (courses) => average(gpaTotals(courses))
export const formatGpa = (value) => value === null ? '—' : value.toFixed(2)

const passed = (course) => !['F', 'U', 'NP', 'W', 'I', 'NR', 'R'].includes(course.grade)
const isMajor = (course) => ['전공필수', '전공선택'].includes(categoryName(course.category))

function latestAttempts(courses) {
  return [...new Map(courses.filter((course) => !course.placeholder)
    .map((course) => [normalizeCode(course.code), course])).values()]
}

export function completedCourses(history) {
  return latestAttempts(flattenCourses([...history].sort(compareTerms))).filter(passed)
}

function toGradeRows(semesters) {
  return [...semesters].sort(compareTerms).flatMap((semester) => semester.courses.flatMap((course) => (
    course.placeholder ? [] : [{
      courseCode: normalizeCode(course.code),
      courseName: course.title,
      term: termLabel(semester),
      grade: course.grade,
      credit: course.credits,
      counted: !course.passFail,
      courseProcess: course.courseProcess,
      retake: course.retake,
      isMajor: isMajor(course),
    }]
  )))
}

export function calculateGpa(history, semesters) {
  const earned = toGradeRows(history)
  const projected = [...earned, ...toGradeRows(semesters).filter((row) => row.grade && row.counted)]
  return {
    current: summarizeRows(earned).gpa,
    projected: summarizeRows(projected).gpa,
    major: summarizeRows(earned.filter((row) => row.isMajor)).gpa,
    projectedMajor: summarizeRows(projected.filter((row) => row.isMajor)).gpa,
  }
}

export function calculatePlannerTarget(history, semesters, targetGpa) {
  return calculateTarget({ earnedRows: toGradeRows(history), plannedRows: toGradeRows(semesters), targetGpa })
}

export function suggestPlannerGradeCombinations(history, semesters, targetGpa) {
  return suggestGradeCombinations({ earnedRows: toGradeRows(history), plannedRows: toGradeRows(semesters), targetGpa })
}

export function graduationProgress(history, semesters, requirements) {
  const completed = completedCourses(history)
  const completedCodes = new Set(completed.map((course) => normalizeCode(course.code)))
  const scheduled = flattenCourses(semesters)
  const planned = scheduled.filter((course) => passed(course) && !completedCodes.has(normalizeCode(course.code)))
  const coveredCodes = new Set([...completed, ...planned].map((course) => normalizeCode(course.code)))

  const categories = requirements.categories.map(({ name, required, unit = '학점' }) => {
    const count = unit === 'AU' ? totalAu
      : (courses) => totalCredits(courses.filter((course) => categoryName(course.category) === name))
    const done = count(completed)
    const expected = count(planned)
    return { name, required, unit, done, expected, missing: Math.max(0, required - done - expected) }
  })

  return {
    completed, planned, categories,
    unearned: Math.max(0, requirements.total - totalCredits(completed)),
    requiredMissing: requirements.requiredCourses.filter((code) => !coveredCodes.has(normalizeCode(code))),
  }
}

export function courseWarnings(course, semester, history, semesters) {
  const warnings = []
  const prerequisite = course.prerequisite
  if (prerequisite) {
    const prior = [...completedCourses(history), ...flattenCourses(semesters.filter((term) => compareTerms(term, semester) < 0)).filter(passed)]
    if (!prior.some((candidate) => normalizeCode(candidate.code) === normalizeCode(prerequisite.code))) {
      warnings.push(`선수과목: ${prerequisite.title} 미이수`)
    }
  }
  if (course.usualTerm && semester.term !== course.usualTerm) warnings.push(`보통 ${TERM_NAMES[course.usualTerm]}에만 개설`)
  return warnings
}
