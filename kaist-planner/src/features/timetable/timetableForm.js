const MORNING = { start: 540, end: 720 }
const AFTERNOON = { start: 780, end: 1080 }
const WEEKDAYS = [0, 1, 2, 3, 4]

export const CREDIT_RANGES = [
  { value: '12-15', label: '12 ~ 15' },
  { value: '15-18', label: '15 ~ 18' },
  { value: '12-18', label: '12 ~ 18' },
  { value: '18-21', label: '18 ~ 21' },
]

export const BLOCKED_TIMES = [
  { value: 'mornings', label: '오전 전체', times: WEEKDAYS.map((day) => ({ day, ...MORNING })) },
  { value: 'fri-pm', label: '금 오후', times: [{ day: 4, ...AFTERNOON }] },
  { value: 'fri', label: '금요일 전체', times: [{ day: 4, start: MORNING.start, end: AFTERNOON.end }] },
]

export const GAPS = [
  { value: '0', label: '없음' },
  { value: '15', label: '15분' },
  { value: '30', label: '30분' },
]

export const DEFAULT_FORM = {
  credit: '15-18',
  must: [],
  exclude: [],
  lock: [],
  blocked: [],
  gap: '0',
}

export function courseOptions(sections) {
  const seen = new Map()
  for (const s of sections) if (!seen.has(s.code)) seen.set(s.code, s.name)
  return [...seen].map(([value, label]) => ({ value, label }))
}

export function sectionOptions(sections) {
  return sections
    .filter((s) => s.times)
    .map((s) => ({ value: `${s.code}|${s.section}`, label: `${s.name} ${s.section}` }))
}

export function toOptions(form) {
  const [minCredits, maxCredits] = form.credit.split('-').map(Number)

  return {
    mandatory: form.must,
    excluded: form.exclude,
    locked: Object.fromEntries(form.lock.map((value) => value.split('|'))),
    blocked: BLOCKED_TIMES.filter((b) => form.blocked.includes(b.value)).flatMap((b) => b.times),
    gap: Number(form.gap),
    minCredits,
    maxCredits,
  }
}

const WIDER_CREDITS = { '15-18': '12-18', '18-21': '15-18' }
const without = (list, value) => list.filter((item) => item !== value)

export function relaxations(form, sections) {
  const name = (code) => sections.find((section) => section.code === code)?.name ?? code
  const label = (list, value) => list.find((item) => item.value === value)?.label
  const options = []
  for (const lock of form.lock) {
    options.push({ label: `${name(lock.split('|')[0])} 분반 고정 풀기`, form: { ...form, lock: without(form.lock, lock) } })
  }
  for (const blocked of form.blocked) {
    options.push({ label: `${label(BLOCKED_TIMES, blocked)} 허용`, form: { ...form, blocked: without(form.blocked, blocked) } })
  }
  if (WIDER_CREDITS[form.credit]) {
    const credit = WIDER_CREDITS[form.credit]
    options.push({ label: `학점 범위 ${label(CREDIT_RANGES, credit)}`, form: { ...form, credit } })
  }
  if (form.gap !== '0') options.push({ label: '수업 간격 없애기', form: { ...form, gap: '0' } })
  for (const code of form.must) {
    options.push({ label: `${name(code)} 필수 빼기`, form: { ...form, must: without(form.must, code) } })
  }
  return options
}
