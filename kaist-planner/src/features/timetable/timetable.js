// A meeting is { day: 0 (Mon) to 4 (Fri), start, end } in minutes from midnight.

export function overlaps(a, b, gap = 0) {
  if (a.day !== b.day) return false
  return a.start < b.end + gap && b.start < a.end + gap
}

export function sectionsConflict(s1, s2, gap = 0) {
  return s1.times.some((t1) => s2.times.some((t2) => overlaps(t1, t2, gap)))
}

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

// FR-10.8: say why nothing fits.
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

// Finds up to `limit` valid timetables.
// 'none' means the whole search ran and nothing fits; 'limit' means the step or time budget
// ran out first, which is not proof that nothing fits (FR-10.7).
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

  // Sections without published times are shown separately, never scheduled (FR-10.5).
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

  // Placing mandatory courses first prunes the search early.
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

    if (!course.isMandatory) search(i + 1, credits)
  }

  search(0, 0)

  if (timetables.length > 0) return { status: 'ok', timetables, provisional, reasons }
  if (hitLimit) return { status: 'limit', timetables, provisional, reasons }

  return { status: 'none', timetables, provisional, reasons: explainNone(courses, { minCredits, maxCredits, gap, bestCredits }) }
}

const DAY_NAMES = ['월', '화', '수', '목', '금']
const CATEGORY_ORDER = ['전필', '전선', '인선', '자선']

// Card summary (FR-10.6): credits by category, free days, first and last class, and one note.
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

export function formatClock(minutes) {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m === 0 ? `${h}시` : `${h}:${String(m).padStart(2, '0')}`
}
