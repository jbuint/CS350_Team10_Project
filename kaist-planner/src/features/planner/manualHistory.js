import { findCatalogCourse, courseKey } from '../../lib/courseCodes.js'
import { isRetake, NON_GPA_GRADES, normalizeGrade } from '../../lib/gpa.js'
import { AP_CREDIT_TOTAL_CODE, compareTerms, makeTerm, TERM_NAMES } from './plannerData.js'

export function manualCourse(fields) {
  const storedCode = fields.code.trim().toUpperCase()
  const match = findCatalogCourse(storedCode)
  const title = fields.title.trim() || match?.title
  const grade = normalizeGrade(fields.grade)
  const value = Number(fields.amount)
  const year = Number(fields.year)
  const priorTotal = storedCode === AP_CREDIT_TOTAL_CODE && fields.term === 'prior'
  const hasCode = priorTotal || /^[A-Z][A-Z0-9._ -]*\d[A-Z0-9._ -]*$/.test(storedCode)
  const validTerm = fields.term === 'prior' ? grade === 'AP'
    : fields.term === 'unassigned' ? grade === 'R'
      : Object.hasOwn(TERM_NAMES, fields.term) && Number.isInteger(year) && year >= 1900 && year <= 2200
  if (!hasCode || !title || !grade || !validTerm || fields.amount === '' || !Number.isFinite(value)
      || value < 0 || value > (priorTotal ? 220 : 30)) return null

  const code = match?.code ?? storedCode
  return {
    semester: makeTerm(['prior', 'unassigned'].includes(fields.term) ? 0 : year, fields.term),
    course: {
      id: grade === 'R' ? `${code}:R` : code,
      code, title, grade, category: priorTotal ? '' : fields.category || match?.category || '',
      credits: fields.unit === 'au' ? 0 : value, au: fields.unit === 'au' ? value : 0,
      passFail: NON_GPA_GRADES.has(grade), department: match?.department,
      courseProcess: match?.courseProcess,
      retake: grade === 'R' || isRetake(fields.retake) ? 'R' : '',
    },
  }
}

export function changeManualHistory(snapshot, entry, previous) {
  const term = previous && snapshot.history.find((item) => item.id === previous.semesterId)
  if (previous && !term?.courses.some((course) => course.id === previous.courseId)) return { status: 'stale' }
  const without = previous ? snapshot.history.map((item) => item === term
    ? { ...item, courses: item.courses.filter((course) => course.id !== previous.courseId) }
    : item).filter((item) => item.courses.length) : snapshot.history
  if (entry) {
    const { semester, course } = entry
    const destination = without.find((item) => item.id === semester.id)
    const duplicate = destination?.courses.some((item) => courseKey(item.code) === courseKey(course.code)
      && (item.grade === 'R') === (course.grade === 'R'))
    if (duplicate) return { status: 'duplicate' }
    const history = destination ? without.map((item) => item === destination ? { ...item, courses: [...item.courses, course] } : item)
      : [...without, { ...semester, courses: [course] }]
    return { status: 'saved', data: { ...snapshot, history: history.sort(compareTerms), historySource: 'manual' } }
  }
  return { status: 'saved', data: { ...snapshot, history: without, historySource: without.length ? 'manual' : 'empty' } }
}
