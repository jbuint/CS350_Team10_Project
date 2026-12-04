// Kept free of planner imports so that it runs under `node --test`.
const CATEGORY_NAMES = {
  전필: '전공필수', 전선: '전공선택', 기필: '기초필수', 기선: '기초선택', 인선: '인문사회', 자선: '자유선택',
}

const key = (code = '') => String(code).trim().toUpperCase().replace(/[\s.-]/g, '')

// FR-10.9: what changes in a term when a timetable is applied to it.
// A placeholder slot counts as replaced when a new course of the same category fills it.
export function planChanges(courses, sections, otherCourses = []) {
  const next = new Set(sections.map((section) => key(section.code)))
  const before = new Set(courses.filter((course) => !course.placeholder).map((course) => key(course.code)))
  const elsewhere = new Set(otherCourses.map((course) => key(course.code)))
  const newSections = sections.filter((section) => !before.has(key(section.code)))
  const replaced = []
  const removed = []
  for (const course of courses) {
    if (!course.placeholder) {
      if (!next.has(key(course.code))) removed.push(course)
      continue
    }
    const index = newSections.findIndex((section) => (CATEGORY_NAMES[section.category] ?? section.category) === course.category)
    if (index < 0) removed.push(course)
    else replaced.push({ from: course, to: newSections.splice(index, 1)[0] })
  }
  return {
    added: newSections,
    replaced,
    kept: sections.filter((section) => before.has(key(section.code))),
    removed,
    moved: sections.filter((section) => elsewhere.has(key(section.code))),
  }
}

// FR-10.10: a course that was already planned keeps its id and expected grade.
export function applySections(courses, sections, makeId) {
  const before = new Map(courses.filter((course) => !course.placeholder).map((course) => [key(course.code), course]))
  return sections.map((section) => {
    const previous = before.get(key(section.code))
    return {
      ...previous,
      id: previous?.id ?? makeId(),
      code: section.code,
      title: section.name,
      category: CATEGORY_NAMES[section.category] ?? section.category,
      credits: section.credits,
      section: section.section,
      grade: previous?.grade ?? '',
    }
  })
}

// The planner allows a course only once per plan, so it leaves the other terms.
export function withoutCourses(courses, sections) {
  const next = new Set(sections.map((section) => key(section.code)))
  return courses.filter((course) => course.placeholder || !next.has(key(course.code)))
}
