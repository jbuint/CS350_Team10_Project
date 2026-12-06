import { componentOf } from './timetable.js'

import { DAYS } from '../../../shared/meetingTimes.js'
export { DAYS } from '../../../shared/meetingTimes.js'

export const HOURS = Array.from({ length: 24 }, (_, hour) => hour)
export const MIN_GAP = 30

export const CREDIT_RANGES = [
  { value: '12-15', label: '12 ~ 15' },
  { value: '15-18', label: '15 ~ 18' },
  { value: '12-18', label: '12 ~ 18' },
  { value: '18-21', label: '18 ~ 21' },
]

export const COURSE_STATES = [
  { value: 'must', label: '필수' },
  { value: 'maybe', label: '후보' },
]

export const cellKey = (day, hour) => `${day}-${hour}`
const cellsOf = (days, hours) => days.flatMap((day) => hours.map((hour) => cellKey(day, hour)))

export const BLOCK_PRESETS = [
  { value: 'mornings', label: '오전 전체', cells: cellsOf([0, 1, 2, 3, 4], [9, 10, 11]) },
  { value: 'friday', label: '금요일 전체', cells: cellsOf([4], HOURS) },
]

export const DEFAULT_FORM = {
  credit: '15-18',
  avoidBackToBack: false,
  courses: {},
  locks: {},
  blocked: [],
  added: [],
  removed: [],
}

export function candidates(sections) {
  const courses = new Map()
  for (const section of sections) {
    if (!courses.has(section.code)) {
      courses.set(section.code, { code: section.code, name: section.name, category: section.category, credits: 0, sections: [], parts: new Set() })
    }
    const course = courses.get(section.code)
    if (!course.parts.has(componentOf(section))) {
      course.parts.add(componentOf(section))
      course.credits += section.credits
    }
    if (componentOf(section) === '강의' && section.times && !course.sections.includes(section.section)) course.sections.push(section.section)
  }
  return [...courses.values()].map(({ parts, ...course }) => ({ ...course, components: [...parts] }))
}

export function blockedRanges(cells) {
  const ranges = []
  DAYS.forEach((_, day) => {
    const hours = HOURS.filter((hour) => cells.includes(cellKey(day, hour)))
    for (const hour of hours) {
      const last = ranges.at(-1)
      if (last && last.day === day && last.end === hour * 60) last.end += 60
      else ranges.push({ day, start: hour * 60, end: (hour + 1) * 60 })
    }
  })
  return ranges
}

export function candidateCodes(form, base) {
  return [...new Set([...base, ...form.added])].filter((code) => !form.removed.includes(code))
}

export function toOptions(form, creditLimit) {
  const [minCredits, maxCredits] = form.credit.split('-').map(Number)

  return {
    mandatory: Object.keys(form.courses).filter((code) => form.courses[code] === 'must' && !form.removed.includes(code)),
    excluded: form.removed,
    locked: form.locks,
    blocked: blockedRanges(form.blocked),
    gap: form.avoidBackToBack ? MIN_GAP : 0,
    minCredits,
    maxCredits: creditLimit ? Math.min(maxCredits, creditLimit) : maxCredits,
  }
}

export function toggleCells(blocked, cells) {
  const allIn = cells.every((cell) => blocked.includes(cell))
  return allIn ? blocked.filter((cell) => !cells.includes(cell)) : [...new Set([...blocked, ...cells])]
}

const omit = (object, key) => Object.fromEntries(Object.entries(object).filter(([name]) => name !== key))
const without = (list, value) => list.filter((item) => item !== value)

export function setCourseState(form, code, state) {
  return { ...form, courses: { ...form.courses, [code]: state } }
}

export function setLock(form, code, section) {
  const locks = omit(form.locks, code)
  return { ...form, locks: section ? { ...locks, [code]: section } : locks }
}

export function addCourse(form, code) {
  if (form.removed.includes(code)) return { ...form, removed: without(form.removed, code) }
  return { ...form, added: [...without(form.added, code), code] }
}

export function removeCourse(form, code) {
  return {
    ...form,
    removed: [...without(form.removed, code), code],
    courses: omit(form.courses, code),
    locks: omit(form.locks, code),
  }
}

const WIDER_CREDITS = { '15-18': '12-18', '18-21': '15-18' }

export function relaxations(form, sections) {
  const name = (code) => sections.find((section) => section.code === code)?.name ?? code
  const label = CREDIT_RANGES.find((range) => range.value === WIDER_CREDITS[form.credit])?.label
  const options = []

  for (const code of Object.keys(form.locks)) {
    options.push({ label: `${name(code)} 분반 고정 풀기`, form: setLock(form, code, null) })
  }
  const presets = BLOCK_PRESETS.filter((preset) => preset.cells.every((cell) => form.blocked.includes(cell)))
  for (const preset of presets) {
    options.push({ label: `${preset.label} 허용`, form: { ...form, blocked: toggleCells(form.blocked, preset.cells) } })
  }
  const covered = presets.flatMap((preset) => preset.cells)
  DAYS.forEach((day, index) => {
    const cells = form.blocked.filter((cell) => cell.startsWith(`${index}-`) && !covered.includes(cell))
    if (cells.length) options.push({ label: `${day}요일 불가능 시간 풀기`, form: { ...form, blocked: toggleCells(form.blocked, cells) } })
  })
  if (label) options.push({ label: `학점 범위 ${label}`, form: { ...form, credit: WIDER_CREDITS[form.credit] } })
  if (form.avoidBackToBack) options.push({ label: '연강 허용', form: { ...form, avoidBackToBack: false } })
  for (const [code, state] of Object.entries(form.courses)) {
    if (state === 'must') options.push({ label: `${name(code)} 필수 빼기`, form: setCourseState(form, code, 'maybe') })
  }
  for (const code of form.removed) options.push({ label: `${name(code)} 다시 넣기`, form: addCourse(form, code) })
  return options
}

export function searchCourses(courses, query, limit = 6) {
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  if (tokens.length === 0) return []
  return courses
    .filter((course) => tokens.every((token) => `${course.name} ${course.code} ${course.category}`.toLowerCase().includes(token)))
    .slice(0, limit)
}
