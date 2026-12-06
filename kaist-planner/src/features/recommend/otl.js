import otlCourseIds from '../../data/otlCourseIds.json' with { type: 'json' }

const DICTIONARY = 'https://otl.kaist.ac.kr/dictionary'

// OTL opens one course by its own id, so the code is looked up in a table taken from OTL's public course list.
// A course missing from the table falls back to the dictionary, where it can be searched by code.
export function otlLink(code) {
  const id = otlCourseIds[code]
  return id ? { href: `${DICTIONARY}?startCourseId=${id}&courseId=${id}`, exact: true } : { href: DICTIONARY, exact: false }
}
