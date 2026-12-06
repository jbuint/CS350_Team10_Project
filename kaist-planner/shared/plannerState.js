import { isMeeting, plannedTimesConflict } from './meetingTimes.js'
import { isAcademicProfile } from './academicProfile.js'

export const MAX_PLANS = 5

const terms = ['spring', 'summer', 'fall', 'winter']
const text = (value) => typeof value === 'string'
const nonempty = (value) => text(value) && value.length > 0
const amount = (value) => Number.isFinite(value) && value >= 0

function validCourse(course) {
  return course && nonempty(course.id) && nonempty(course.title) && text(course.category)
    && amount(course.credits) && (course.au === undefined || amount(course.au))
    && (course.placeholder === true || nonempty(course.code))
    && (course.grade === undefined || text(course.grade))
    && (course.meetings === undefined || (Array.isArray(course.meetings) && course.meetings.every(isMeeting)))
}

function validSemester(semester, history = false) {
  return semester && Number.isSafeInteger(semester.year) && (terms.includes(semester.term) || (history && semester.year === 0 && ['prior', 'unassigned'].includes(semester.term)))
    && semester.id === `${semester.year}-${semester.term}`
    && Array.isArray(semester.courses) && semester.courses.every(validCourse)
    && (history || !plannedTimesConflict(semester.courses))
}

export function isPlannerState(data) {
  return data?.version === 1 && Array.isArray(data.history) && data.history.every((semester) => validSemester(semester, true))
    && (data.academicProfile == null || isAcademicProfile(data.academicProfile))
    && ['example', 'xlsx', 'manual', 'empty'].includes(data.historySource)
    && (data.english === null || (nonempty(data.english?.test) && amount(data.english.score)))
    && Array.isArray(data.plans) && data.plans.length > 0 && data.plans.length <= MAX_PLANS
    && data.plans.some((plan) => plan?.id === data.activePlanId)
    && data.plans.every((plan) => plan && nonempty(plan.id) && nonempty(plan.name)
      && (plan.targetGpa == null || (amount(plan.targetGpa) && plan.targetGpa <= 4.3))
      && (plan.usage == null || (typeof plan.usage === 'object' && Object.values(plan.usage).every(nonempty)))
      && Array.isArray(plan.semesters) && plan.semesters.length > 0 && plan.semesters.every((semester) => validSemester(semester)))
}
