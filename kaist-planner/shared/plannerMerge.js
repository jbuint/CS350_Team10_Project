import { courseKey } from '../src/lib/courseCodes.js'
import { plannedTimesConflict } from './meetingTimes.js'
import { MAX_PLANS } from './plannerState.js'

const object = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
const keyed = (value) => Array.isArray(value) && value.every((item) => object(item) && typeof item.id === 'string')
const fields = (...records) => [...new Set(records.flatMap((record) => Object.keys(record ?? {})))]

export function samePlannerValue(left, right) {
  if (left === right) return true
  if (Array.isArray(left) && Array.isArray(right)) {
    return left.length === right.length && left.every((value, index) => samePlannerValue(value, right[index]))
  }
  return object(left) && object(right)
    && fields(left, right).every((key) => samePlannerValue(left[key], right[key]))
}

const fieldLabels = {
  history: '이수 기록', historySource: '이수 기록 출처', plans: '플랜', semesters: '학기', courses: '과목',
  grade: '성적', credits: '학점', au: 'AU', academicProfile: '학사 프로필',
  admissionYear: '입학년도', major: '주전공', track: '추가전공 유형', secondaryMajor: '추가전공 학과',
  english: '영어 점수', targetGpa: '목표 평점', usage: '과목 사용처', recommendationPreferences: '과목 추천 조건', timetableForms: '시간표 조건',
}
const order = ['prior', 'unassigned', 'spring', 'summer', 'fall', 'winter']
const termOrder = (term) => term.year * order.length + order.indexOf(term.term)
const termLabels = { spring: '봄', fall: '가을', summer: '여름', winter: '겨울', prior: '기이수', unassigned: '학기 미상' }

function itemLabel(item) {
  if (item?.name || item?.title) return item.name ?? item.title
  if (item?.term) return item.year ? `${item.year} ${termLabels[item.term] ?? item.term}` : termLabels[item.term] ?? item.term
  return item?.id ?? ''
}

const plannedCourseKey = (course) => course.placeholder ? `slot:${course.id}` : courseKey(course.code)

export function mergePlannerChanges(base, local, remote, preference) {
  const conflicts = []

  function merge(before, ours, theirs, path) {
    if (samePlannerValue(ours, theirs) || samePlannerValue(before, theirs)) return ours
    if (samePlannerValue(before, ours)) return theirs

    if (keyed(before) && keyed(ours) && keyed(theirs)) {
      const originals = new Map(before.map((entry) => [entry.id, entry]))
      const localItems = new Map(ours.map((entry) => [entry.id, entry]))
      const remoteItems = new Map(theirs.map((entry) => [entry.id, entry]))
      const ids = new Set([...remoteItems.keys(), ...localItems.keys()])
      return [...ids].map((id) => {
        const localItem = localItems.get(id)
        const remoteItem = remoteItems.get(id)
        return merge(originals.get(id), localItem, remoteItem, [...path, itemLabel(localItem ?? remoteItem)])
      }).filter(Boolean)
    }
    if ((object(before) || before === undefined || before === null) && object(ours) && object(theirs)) {
      return Object.fromEntries(fields(ours, theirs).flatMap((key) => {
        if (key === 'activePlanId') return [[key, ours[key] ?? theirs[key]]]
        if (key === 'historySource' && ['manual', 'xlsx'].includes(ours[key]) && ['manual', 'xlsx'].includes(theirs[key])) {
          return [[key, ours[key] === 'manual' || theirs[key] === 'manual' ? 'manual' : 'xlsx']]
        }
        const result = merge(before?.[key], ours[key], theirs[key], [...path, fieldLabels[key] ?? key])
        return result === undefined ? [] : [[key, result]]
      }))
    }

    conflicts.push(path.join(' / '))
    return preference === 'remote' ? theirs : ours
  }

  const result = merge(base, local, remote, [])
  const data = { ...result, plans: [...result.plans], history: [...result.history] }
  const preferred = preference === 'remote' ? remote.plans : local.plans
  const other = preference === 'remote' ? local.plans : remote.plans
  if (data.plans.length > MAX_PLANS) {
    conflicts.push(`플랜 ${MAX_PLANS}개 한도`)
    const priority = new Set(preferred.map((plan) => plan.id))
    data.plans = data.plans.filter((plan) => priority.has(plan.id))
      .concat(data.plans.filter((plan) => !priority.has(plan.id))).slice(0, MAX_PLANS)
  }
  data.history.sort((first, second) => termOrder(first) - termOrder(second))
  data.plans = data.plans.map((plan) => {
    const preferredPlan = preferred.find((entry) => entry.id === plan.id)
    if (!plan.semesters.length) {
      conflicts.push(`${plan.name} / 마지막 학기`)
      return { ...plan, semesters: preferredPlan?.semesters ?? other.find((entry) => entry.id === plan.id).semesters }
    }
    const preferredPlacement = new Map(preferredPlan?.semesters.flatMap((term) => term.courses.map((course) => [
      plannedCourseKey(course), { termId: term.id, courseId: course.id },
    ])) ?? [])
    const placements = new Map()
    for (const term of plan.semesters) {
      for (const course of term.courses) {
        const key = plannedCourseKey(course)
        const previous = placements.get(key)
        const desired = preferredPlacement.get(key)
        if (previous) conflicts.push(`${plan.name} / ${course.title} 배치`)
        if (!previous || (desired?.termId === term.id && desired.courseId === course.id)) {
          placements.set(key, { termId: term.id, courseId: course.id })
        }
      }
    }
    const semesters = plan.semesters.map((term) => {
      const courses = term.courses.filter((course) => {
        const placement = placements.get(plannedCourseKey(course))
        return placement.termId === term.id && placement.courseId === course.id
      })
      if (!plannedTimesConflict(courses)) return { ...term, courses }

      conflicts.push(`${plan.name} / ${itemLabel(term)} 시간표가 겹침`)
      const preferredTerm = preferredPlan?.semesters.find((entry) => entry.id === term.id)
      const alternateTerm = other.find((entry) => entry.id === plan.id)?.semesters.find((entry) => entry.id === term.id)
      const assigned = (preferredTerm ?? alternateTerm)?.courses.filter((course) => course.meetings?.length) ?? []
      const chosen = new Set(assigned.map(plannedCourseKey))
      return { ...term, courses: [...courses.filter((course) => !course.meetings?.length && !chosen.has(plannedCourseKey(course))), ...assigned] }
    }).sort((first, second) => termOrder(first) - termOrder(second))
    return { ...plan, semesters }
  })
  if (!data.plans.some((plan) => plan.id === data.activePlanId)) data.activePlanId = data.plans[0].id
  return { data, conflicts: [...new Set(conflicts)] }
}
