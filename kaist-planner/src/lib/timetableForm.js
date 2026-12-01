// 조건 입력 폼의 선택지와, 폼 값을 recommend 옵션으로 바꾸는 함수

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
  { value: 'none', label: '없음', times: [] },
  { value: 'mornings', label: '오전 전체', times: WEEKDAYS.map((day) => ({ day, ...MORNING })) },
  { value: 'fri-pm', label: '금 오후', times: [{ day: 4, ...AFTERNOON }] },
  { value: 'fri', label: '금요일 전체', times: [{ day: 4, start: MORNING.start, end: AFTERNOON.end }] },
]

export const GAPS = [
  { value: '0', label: '없음' },
  { value: '15', label: '15분' },
  { value: '30', label: '30분' },
]

export const NONE = 'none'

export const DEFAULT_FORM = {
  credit: '15-18',
  must: NONE,
  exclude: NONE,
  lock: NONE,
  blocked: 'none',
  gap: '0',
}

// 분반 목록에서 과목 선택지(과목 하나에 한 줄)와 분반 선택지를 뽑음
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
  const [lockCode, lockSection] = form.lock === NONE ? [] : form.lock.split('|')

  return {
    mandatory: form.must === NONE ? [] : [form.must],
    excluded: form.exclude === NONE ? [] : [form.exclude],
    locked: lockCode ? { [lockCode]: lockSection } : {},
    blocked: BLOCKED_TIMES.find((b) => b.value === form.blocked).times,
    gap: Number(form.gap),
    minCredits,
    maxCredits,
  }
}
