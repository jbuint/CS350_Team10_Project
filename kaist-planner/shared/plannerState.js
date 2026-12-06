const terms = ['spring', 'summer', 'fall', 'winter']
const text = (value) => typeof value === 'string'
const nonempty = (value) => text(value) && value.length > 0
const amount = (value) => Number.isFinite(value) && value >= 0

function validCourse(course) {
  return course && nonempty(course.id) && nonempty(course.title) && text(course.category)
    && amount(course.credits) && (course.au === undefined || amount(course.au))
    && (course.placeholder === true || nonempty(course.code))
    && (course.grade === undefined || text(course.grade))
}

function validSemester(semester) {
  return semester && Number.isSafeInteger(semester.year) && terms.includes(semester.term)
    && semester.id === `${semester.year}-${semester.term}`
    && Array.isArray(semester.courses) && semester.courses.every(validCourse)
}

function validHistorySemester(semester) {
  const recognizedCredits = semester?.term === 'recognized' && semester.year === null
    && semester.id === 'null-recognized'
  return (recognizedCredits || validSemester(semester))
    && Array.isArray(semester.courses) && semester.courses.every(validCourse)
}

export function isPlannerState(data) {
  return data?.version === 1 && Array.isArray(data.history) && data.history.every(validHistorySemester)
    && ['example', 'xlsx', 'empty'].includes(data.historySource)
    && (data.english === null || (nonempty(data.english?.test) && amount(data.english.score)))
    && Array.isArray(data.plans) && data.plans.length > 0 && data.plans.length <= 5
    && data.plans.some((plan) => plan?.id === data.activePlanId)
    && data.plans.every((plan) => plan && nonempty(plan.id) && nonempty(plan.name)
      && (plan.targetGpa == null || (amount(plan.targetGpa) && plan.targetGpa <= 4.3))
      && Array.isArray(plan.semesters) && plan.semesters.length > 0 && plan.semesters.every(validSemester))
}
