import { DAYS, isMeeting } from '../shared/meetingTimes.js'

const termLabels = new Map([
  ['봄', 'spring'], ['봄학기', 'spring'], ['여름', 'summer'], ['여름학기', 'summer'],
  ['여름계절학기', 'summer'], ['가을', 'fall'], ['가을학기', 'fall'], ['겨울', 'winter'],
  ['겨울학기', 'winter'], ['겨울계절학기', 'winter'],
])
const termCodes = { 1: 'spring', 2: 'summer', 3: 'fall', 4: 'winter' }
const text = (value) => String(value ?? '').normalize('NFKC').trim()
const number = (value) => text(value) === '' ? NaN : Number(value)

export function parseMeetingTimes(raw) {
  const value = text(raw)
  if (!value) return null
  const meetings = []
  for (const line of value.split(/\r?\n/u).map((entry) => entry.trim()).filter(Boolean)) {
    const match = line.match(/^([월화수목금토일])(?:요일)?\s*(\d{1,2}):(\d{2})\s*[~–-]\s*(\d{1,2}):(\d{2})$/u)
    if (!match) return null
    const [, weekday, firstHour, firstMinute, lastHour, lastMinute] = match
    const time = {
      day: DAYS.indexOf(weekday),
      start: Number(firstHour) * 60 + Number(firstMinute),
      end: Number(lastHour) * 60 + Number(lastMinute),
    }
    if (Number(firstMinute) > 59 || Number(lastMinute) > 59 || !isMeeting(time)) return null
    meetings.push(time)
  }

  const blocks = []
  for (const time of meetings.sort((a, b) => a.day - b.day || a.start - b.start || a.end - b.end)) {
    const last = blocks.at(-1)
    if (last?.day === time.day && time.start < last.end) last.end = Math.max(last.end, time.end)
    else blocks.push(time)
  }
  return blocks.length ? blocks : null
}

function portalRows(data) {
  if (Array.isArray(data)) return data
  for (const candidate of [data?.dsSles205, data?.courses, data?.rows, data?.data?.dsSles205, data?.data]) {
    if (Array.isArray(candidate)) return candidate
  }
  throw new Error('개설 자료 형식이 맞지 않습니다. KAIST 분반 정보가 들어 있는 dsSles205 배열을 확인해 주세요.')
}

export function prepareOfferings(data) {
  const terms = new Map()
  for (const row of portalRows(data)) {
    if (!row || text(row.subjtCrseDivNm) !== '학사과정') continue
    const year = number(row.syy)
    const termName = text(row.smtDivNm).replace(/\s+/g, '')
    const term = termLabels.get(termName) ?? (termName ? undefined : termCodes[text(row.smtDivCd)])
    const code = text(row.subjtCd || row.subjtNo).toUpperCase()
    const name = text(row.subjtNm)
    const credits = number(row.cdt)
    if (!Number.isInteger(year) || year < 1900 || year > 2200 || !term || !code || !name
        || !Number.isFinite(credits) || credits < 0) continue
    const termId = `${year}-${term}`
    if (!terms.has(termId)) terms.set(termId, new Map())
    const section = text(row.corseDvclsNo)
    const topic = text(row.subjtSbtlNm)
    const topicId = text(row.subjtSbtlCd) || topic
    const sectionId = JSON.stringify([code, section, topicId])
    const part = {
      code, name, section: section || '단일', sectionId,
      category: text(row.subjcDivNm), department: text(row.deprtNm),
      credits, times: parseMeetingTimes(row.lctreTm),
      ...(text(row.subjtNo) && { previousCode: text(row.subjtNo) }),
      ...(topic && { topic }),
      ...(number(row.actvtUnitHrs) > 0 && { au: number(row.actvtUnitHrs) }),
      ...(text(row.gradeAlwncMthdDivNm) === 'S,U' && { passFail: true }),
    }
    const sections = terms.get(termId)
    const previous = sections.get(sectionId)
    if (!previous) sections.set(sectionId, part)
    else if (JSON.stringify(previous) !== JSON.stringify(part)) {
      // A conflicting export for the same section cannot establish its meeting times.
      previous.times = null
    }
  }
  const seasonOrder = ['spring', 'summer', 'fall', 'winter']
  function semesterOrder(id) {
    const [year, term] = id.split('-')
    return Number(year) * seasonOrder.length + seasonOrder.indexOf(term)
  }
  return Object.fromEntries([...terms].sort(([a], [b]) => semesterOrder(a) - semesterOrder(b))
    .map(([id, parts]) => [id, [...parts.values()]]))
}
