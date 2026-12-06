import offeringIndex from './offerings.json' with { type: 'json' }

const order = ['spring', 'summer', 'fall', 'winter']
const semesterName = { spring: '봄', summer: '여름', fall: '가을', winter: '겨울' }
const termId = ({ year, term }) => `${year}-${term}`
const termPosition = ({ year, term }) => year * order.length + order.indexOf(term)
const label = ({ year, term }) => `${year} ${semesterName[term]}`
const availableTerms = new Set(offeringIndex.terms)

export const offeredCatalog = offeringIndex.catalog

export function selectOffering(target, current, data) {
  const has = (term) => data ? Boolean(data[termId(term)]?.length) : availableTerms.has(termId(term))
  const ready = (kind, source) => ({
    kind, source, key: termId(source),
    label: `${label(source)} 개설 자료${kind === 'projected' ? ' 기준 예상' : ''}`,
    sections: data?.[termId(source)] ?? [],
  })
  if (has(target)) return ready('actual', target)

  const prior = { year: target.year - 1, term: target.term }
  const future = termPosition(target) > termPosition(current)
  if (future && has(prior)) return ready('projected', prior)

  const source = future ? prior : target
  return { kind: 'missing', source, sections: [], label: `${label(source)} 개설 자료 없음` }
}
