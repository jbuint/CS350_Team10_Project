const RENAMED_DEPARTMENTS = { MAE: 'ME' }

export const compactCode = (code = '') => String(code).trim().toUpperCase().replace(/[\s.-]/g, '')
const compactTitle = (title = '') => title.replace(/\s/g, '')

export function codeResolver(catalog) {
  const current = new Map()
  const titles = new Map(catalog.map((course) => [course.code, course.title]))
  const link = (course, code) => {
    current.set(compactCode(course.code), code)
    if (course.previousCode) current.set(compactCode(course.previousCode), code)
  }
  for (const course of catalog) link(course, course.code)
  for (const course of catalog) {
    const [department, number] = course.code.split('.')
    const renamed = RENAMED_DEPARTMENTS[department] && `${RENAMED_DEPARTMENTS[department]}.${number}`
    if (renamed && compactTitle(titles.get(renamed)) === compactTitle(course.title)) link(course, renamed)
  }
  return (code) => compactCode(current.get(compactCode(code)) ?? code)
}
