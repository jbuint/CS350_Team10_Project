// 수업 시간 하나: { day: 0(월)~4(금), start: 분, end: 분 }
// 예) 월 10:30~12:00 → { day: 0, start: 630, end: 720 }

export function overlaps(a, b, gap = 0) {
  if (a.day !== b.day) return false
  return a.start < b.end + gap && b.start < a.end + gap
}

// 분반 두 개 중 수업 하나라도 겹치면 충돌
export function sectionsConflict(s1, s2, gap = 0) {
  return s1.times.some((t1) => s2.times.some((t2) => overlaps(t1, t2, gap)))
}

// 사용자가 막아둔 시간(blocked)에 걸리는지
export function hitsBlockedTime(section, blocked) {
  return section.times.some((t) => blocked.some((b) => overlaps(t, b)))
}

function groupByCourse(sections) {
  const groups = new Map()
  for (const s of sections) {
    if (!groups.has(s.code)) groups.set(s.code, [])
    groups.get(s.code).push(s)
  }
  return groups
}

// 결과가 없을 때 왜 없는지 찾아서 알려줌 (SRS FR-10.8)
function explainNone(courses, { minCredits, maxCredits, gap, bestCredits }) {
  const reasons = []
  const must = courses.filter((c) => c.isMandatory)

  for (let i = 0; i < must.length; i++) {
    for (let j = i + 1; j < must.length; j++) {
      const a = must[i]
      const b = must[j]
      const alwaysClash = a.sections.every((sa) => b.sections.every((sb) => sectionsConflict(sa, sb, gap)))
      if (alwaysClash) reasons.push(`${a.sections[0].name}, ${b.sections[0].name}: 어느 분반이든 시간이 겹침`)
    }
  }

  const mustCredits = must.reduce((sum, c) => sum + c.sections[0].credits, 0)
  const allCredits = courses.reduce((sum, c) => sum + c.sections[0].credits, 0)
  if (mustCredits > maxCredits) reasons.push(`꼭 들을 과목만 ${mustCredits}학점이라 최대 ${maxCredits}학점을 넘음`)
  if (allCredits < minCredits) reasons.push(`들을 수 있는 과목을 다 넣어도 ${allCredits}학점이라 최소 ${minCredits}학점에 못 미침`)

  if (reasons.length === 0 && bestCredits < minCredits) {
    reasons.push(`시간이 안 겹치게 담으면 최대 ${bestCredits}학점이라 최소 ${minCredits}학점에 못 미침`)
  }
  if (reasons.length === 0) reasons.push('조건을 모두 만족하는 조합 없음')
  return reasons
}

/**
 * 조건에 맞는 시간표를 최대 limit개 찾는다.
 *
 * status
 * - 'ok': 하나 이상 찾음
 * - 'none': 끝까지 다 봤는데 조건을 다 만족하는 조합이 없음
 * - 'limit': 탐색 횟수(maxSteps)나 시간(timeLimitMs)에 걸려서 못 찾음. "없다"가 아니라 "한도 안에서 못 찾았다"
 */
export function recommend(sections, {
  mandatory = [],
  excluded = [],
  locked = {},
  blocked = [],
  minCredits = 0,
  maxCredits = 21,
  gap = 0,
  limit = 3,
  maxSteps = 20000,
  timeLimitMs = 10000,
} = {}) {
  const reasons = []

  // 시간을 모르는 분반은 확정 시간표에 못 넣음 → 잠정 후보로 따로
  const provisional = sections.filter((s) => !s.times && !excluded.includes(s.code))
  const known = sections.filter((s) => s.times && !excluded.includes(s.code))

  const courses = []
  for (const [code, list] of groupByCourse(known)) {
    let usable = list
    if (locked[code]) usable = usable.filter((s) => s.section === locked[code])
    usable = usable.filter((s) => !hitsBlockedTime(s, blocked))

    const isMandatory = mandatory.includes(code)
    if (usable.length === 0) {
      if (isMandatory) reasons.push(`${list[0].name}: 불가능 시간에 모든 분반이 걸림`)
      continue
    }
    courses.push({ code, isMandatory, sections: usable })
  }

  for (const code of mandatory) {
    if (!known.some((s) => s.code === code)) {
      const p = provisional.find((s) => s.code === code)
      reasons.push(p ? `${p.name}: 수업 시간 정보 없음` : `${code}: 개설 분반 없음`)
    }
  }
  if (reasons.length > 0) return { status: 'none', timetables: [], provisional, reasons }

  // 꼭 들을 과목부터 정해야 가지치기가 빨라짐
  courses.sort((a, b) => b.isMandatory - a.isMandatory)

  const timetables = []
  const picked = []
  const deadline = Date.now() + timeLimitMs
  let steps = 0
  let hitLimit = false
  let bestCredits = 0

  function search(i, credits) {
    if (timetables.length >= limit) return
    if (++steps > maxSteps || Date.now() > deadline) {
      hitLimit = true
      return
    }
    if (credits > maxCredits) return

    if (i === courses.length) {
      bestCredits = Math.max(bestCredits, credits)
      if (credits >= minCredits && picked.length > 0) {
        timetables.push({ sections: [...picked], credits })
      }
      return
    }

    const course = courses[i]
    for (const s of course.sections) {
      if (picked.some((p) => sectionsConflict(p, s, gap))) continue
      picked.push(s)
      search(i + 1, credits + s.credits)
      picked.pop()
      if (hitLimit || timetables.length >= limit) return
    }

    // 꼭 들을 과목이 아니면 안 듣는 경우도 본다
    if (!course.isMandatory) search(i + 1, credits)
  }

  search(0, 0)

  if (timetables.length > 0) return { status: 'ok', timetables, provisional, reasons }
  if (hitLimit) return { status: 'limit', timetables, provisional, reasons }

  return { status: 'none', timetables, provisional, reasons: explainNone(courses, { minCredits, maxCredits, gap, bestCredits }) }
}

const DAY_NAMES = ['월', '화', '수', '목', '금']
const CATEGORY_ORDER = ['전필', '전선', '인선', '자선']

// 시간표 카드·비교 화면에 쓰는 요약 (FR-10.6 졸업요건 기여, 선호 충족)
// - credits: "전필 6 · 전선 9"
// - freeDays: 수업 없는 요일 ['금']
// - first, last: 가장 이른 시작, 가장 늦은 끝 (분)
// - note: 공강 요일이 있으면 "금요일 공강", 없고 오전 수업이 없으면 "오전 수업 없음"
export function summarize(sections) {
  const sums = new Map()
  for (const s of sections) sums.set(s.category, (sums.get(s.category) ?? 0) + s.credits)
  const rank = (category) => {
    const i = CATEGORY_ORDER.indexOf(category)
    return i === -1 ? CATEGORY_ORDER.length : i
  }
  const credits = [...sums]
    .sort(([a], [b]) => rank(a) - rank(b))
    .map(([category, n]) => `${category} ${n}`)
    .join(' · ')

  const times = sections.flatMap((s) => s.times)
  const busy = new Set(times.map((t) => t.day))
  const freeDays = DAY_NAMES.filter((_, day) => !busy.has(day))
  const first = Math.min(...times.map((t) => t.start))
  const last = Math.max(...times.map((t) => t.end))

  let note = ''
  if (freeDays.length > 0) note = `${freeDays.join('·')}요일 공강`
  else if (first >= 720) note = '오전 수업 없음'

  return { credits, freeDays, first, last, note }
}

// 분 → "9시", "9:30"
export function formatClock(minutes) {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m === 0 ? `${h}시` : `${h}:${String(m).padStart(2, '0')}`
}
