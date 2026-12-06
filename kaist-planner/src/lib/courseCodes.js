import rawCatalog from '../data/courseCatalog.json' with { type: 'json' }
import { offeredCatalog } from '../data/offerings.js'

export const compactCode = (code) => String(code ?? '').trim().toUpperCase().replace(/[\s._-]/g, '')
const compactTitle = (title) => String(title ?? '').normalize('NFKC').replace(/\s/g, '')

const referenceCatalog = Object.entries(rawCatalog).flatMap(([department, courses]) =>
  courses.filter((row) => row.과목번호 && row.과목명).map((row) => ({
    code: row.과목번호, previousCode: row['과거 과목번호'], title: row.과목명,
    category: row.구분, department, courseProcess: row.과정,
  })),
)

const byCode = new Map(referenceCatalog.map((course) => [compactCode(course.code), course]))
for (const section of offeredCatalog) {
  const key = compactCode(section.code)
  const reference = byCode.get(key)
  byCode.set(key, {
    ...reference, code: section.code, previousCode: section.previousCode || reference?.previousCode,
    title: section.name, category: section.category || reference?.category,
    department: section.department || reference?.department, courseProcess: '학사',
  })
}

export const catalog = [...byCode.values()]

export function createCourseResolver(courses) {
  const current = new Map(courses.map((course) => [compactCode(course.code), course]))
  const canonical = new Map()
  const aliases = new Map()
  for (const [key, course] of current) {
    const renamed = key.startsWith('MAE') ? current.get('ME' + key.slice(3)) : undefined
    const target = renamed && course.title && compactTitle(renamed.title) === compactTitle(course.title) ? renamed : course
    canonical.set(key, target)
    const previous = compactCode(course.previousCode)
    if (!previous) continue
    const matches = aliases.get(previous) ?? new Map()
    matches.set(compactCode(target.code), target)
    aliases.set(previous, matches)
  }
  return (code) => {
    const key = compactCode(code)
    if (canonical.has(key)) return canonical.get(key)
    const matches = aliases.get(key)
    return matches?.size === 1 ? matches.values().next().value : undefined
  }
}

export const findCatalogCourse = createCourseResolver(catalog)
export const courseKey = (code) => compactCode(findCatalogCourse(code)?.code ?? code)

export function codeResolver(courses) {
  const resolve = createCourseResolver(courses)
  return (code) => compactCode(resolve(code)?.code ?? code)
}
