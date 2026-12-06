import { selectOffering } from '../../data/offerings.js'
import { findCatalogCourse } from '../../lib/courseCodes.js'
import { getCurrentTerm } from './plannerData.js'

const requests = new Map()

export function termOffering(target, demo = false) {
  return selectOffering(target, getCurrentTerm(demo))
}

export function loadOfferingSections(key) {
  if (!requests.has(key)) {
    const url = `${import.meta.env.BASE_URL}course-offerings/${encodeURIComponent(key)}.json`
    const request = fetch(url).then(async (response) => {
      if (!response.ok) throw new Error('개설 자료를 읽지 못했어요.')
      const sections = await response.json()
      if (!Array.isArray(sections)) throw new Error('개설 자료의 형식이 올바르지 않아요.')
      return sections.map((section) => {
        const code = findCatalogCourse(section.code)?.code ?? section.code
        return code === section.code ? section : { ...section, code }
      })
    }).catch((error) => {
      requests.delete(key)
      throw error
    })
    requests.set(key, request)
  }
  return requests.get(key)
}

export function offeredCourses(offering) {
  const courses = new Map()
  for (const section of offering.sections) {
    if (!section.times?.length || courses.has(section.code)) continue
    courses.set(section.code, {
      code: section.code, previousCode: section.previousCode, title: section.name,
      category: section.category, department: section.department, credits: section.credits,
      au: section.au, passFail: section.passFail, courseProcess: '학사',
    })
  }
  return [...courses.values()]
}
