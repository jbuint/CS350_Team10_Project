import { compactCode } from './courseCodes.js'
import { componentOf } from './timetable.js'

const CATEGORY_NAMES = {
  전필: '전공필수', 전선: '전공선택', 기필: '기초필수', 기선: '기초선택', 인선: '인문사회', 자선: '자유선택',
}


export function timetableCourses(sections) {
  const courses = new Map()
  for (const section of sections) courses.set(section.code, [...(courses.get(section.code) ?? []), section])
  return [...courses.values()].map((parts) => {
    const ordered = [...parts].sort((a, b) => (componentOf(a) !== '강의') - (componentOf(b) !== '강의'))
    return {
      ...ordered[0],
      credits: parts.reduce((total, part) => total + part.credits, 0),
      section: ordered.map((part) => part.section).join('/'),
      sectionLabel: ordered.map((part) => componentOf(part) === '강의' ? `${part.section}분반` : `${componentOf(part)} ${part.section}`).join(' · '),
      meetings: ordered.flatMap((part) => part.times ?? []),
      seats: ordered.find((part) => part.seats)?.seats,
    }
  })
}

export function planChanges(courses, sections, otherCourses = [], key = compactCode) {
  const next = timetableCourses(sections)
  const nextCodes = new Set(next.map((course) => key(course.code)))
  const before = new Map(courses.filter((course) => !course.placeholder).map((course) => [key(course.code), course]))
  const elsewhere = new Set(otherCourses.map((course) => key(course.code)))
  const newCourses = next.filter((course) => !before.has(key(course.code)))
  const replaced = []
  const removed = []
  for (const course of courses) {
    if (!course.placeholder) {
      if (!nextCodes.has(key(course.code))) removed.push(course)
      continue
    }
    const index = newCourses.findIndex((item) => (CATEGORY_NAMES[item.category] ?? item.category) === course.category)
    if (index < 0) removed.push(course)
    else replaced.push({ from: course, to: newCourses.splice(index, 1)[0] })
  }
  const stayed = next.filter((course) => before.has(key(course.code)))
  const moved = (course) => before.get(key(course.code)).section && before.get(key(course.code)).section !== course.section
  return {
    added: newCourses,
    replaced,
    kept: stayed.filter((course) => !moved(course)),
    sectionChanged: stayed.filter(moved).map((course) => ({ from: before.get(key(course.code)), to: course })),
    removed,
    elsewhere: next.filter((course) => elsewhere.has(key(course.code))),
  }
}

export function applySections(courses, sections, makeId, key = compactCode, source) {
  const before = new Map(courses.filter((course) => !course.placeholder).map((course) => [key(course.code), course]))
  return timetableCourses(sections).map((course) => {
    const previous = before.get(key(course.code))
    return {
      ...previous,
      id: previous?.id ?? makeId(),
      code: course.code,
      title: course.name,
      category: CATEGORY_NAMES[course.category] ?? course.category,
      credits: course.credits,
      ...(course.department && { department: course.department }),
      ...(course.topic && { topic: course.topic }),
      ...(course.au !== undefined && { au: course.au }),
      ...(course.passFail !== undefined && { passFail: course.passFail }),
      section: course.section,
      meetings: course.meetings,
      ...(source && { offeringSource: source }),
      grade: previous?.grade ?? '',
    }
  })
}
