import { DAYS, isMeeting, overlaps } from '../../../shared/meetingTimes.js'
export { overlaps } from '../../../shared/meetingTimes.js'

const CATEGORY_ORDER = ['전필', '전선', '기필', '기선', '인선', '자선', '교양필수']
const BACK_TO_BACK = 30

export const componentOf = (section) => section.component ?? '강의'
const sectionKey = (section) => section.sectionId ?? `${section.code}|${componentOf(section)}|${section.section}`

function sectionsConflict(first, second, gap = 0) {
  return (first.times ?? []).some((a) => (second.times ?? []).some((b) => overlaps(a, b, gap)))
}

function hitsBlockedTime(section, blocked) {
  return section.times.some((time) => blocked.some((range) => overlaps(time, range)))
}

const sum = (list) => list.reduce((total, section) => total + section.credits, 0)

function provisionalReason(section) {
  if (!Array.isArray(section.times) || !section.times.length || !section.times.every(isMeeting)) return '수업 시간 정보 없음'
  if (section.eligibility === 'unverified') return '수강 자격 확인 안 됨'
  return ''
}

function groupBy(sections, keyOf) {
  const groups = new Map()
  for (const section of sections) {
    const key = keyOf(section)
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(section)
  }
  return groups
}

function unsureReason(list) {
  const unsure = [...groupBy(list, componentOf).values()].find((part) => part.every((section) => provisionalReason(section)))
  return unsure ? provisionalReason(unsure[0]) : ''
}

export function unschedulable(sections) {
  return [...groupBy(sections, (section) => section.code)]
    .filter(([, list]) => unsureReason(list))
    .map(([code, list]) => ({ code, name: list[0].name, reason: unsureReason(list) }))
}

function courseChoices(parts, lockedSection, blocked, gap) {
  const usable = parts.map((part) => {
    const locked = part.filter((section) => section.section === lockedSection)
    return (locked.length ? locked : part).filter((section) => !hitsBlockedTime(section, blocked))
  })
  if (usable.some((part) => part.length === 0)) return { choices: [], blockedPart: true }

  let combos = [[]]
  for (const part of usable) {
    combos = combos.flatMap((combo) => part
      .filter((section) => !combo.some((picked) => sectionsConflict(picked, section, gap)))
      .map((section) => [...combo, section]))
  }
  return { choices: combos.map((sections) => ({ sections, credits: sum(sections) })), blockedPart: false }
}

function choicesClash(first, second, gap) {
  return first.sections.some((a) => second.sections.some((b) => sectionsConflict(a, b, gap)))
}

function explainNone(courses, { minCredits, maxCredits, gap, bestCredits }) {
  const reasons = []
  const must = courses.filter((course) => course.isMandatory)

  for (let i = 0; i < must.length; i++) {
    for (let j = i + 1; j < must.length; j++) {
      const a = must[i]
      const b = must[j]
      if (a.choices.every((ca) => b.choices.every((cb) => choicesClash(ca, cb, gap)))) {
        reasons.push(`${a.name}, ${b.name}: 어느 분반이든 시간이 겹침`)
      }
    }
  }

  const fewest = (course) => Math.min(...course.choices.map((choice) => choice.credits))
  const most = (course) => Math.max(...course.choices.map((choice) => choice.credits))
  const mustCredits = must.reduce((total, course) => total + fewest(course), 0)
  const allCredits = courses.reduce((total, course) => total + most(course), 0)
  if (mustCredits > maxCredits) reasons.push(`필수 과목만 ${mustCredits}학점이라 최대 ${maxCredits}학점을 넘음`)
  if (allCredits < minCredits) reasons.push(`들을 수 있는 과목을 다 넣어도 ${allCredits}학점이라 최소 ${minCredits}학점에 못 미침`)

  if (reasons.length === 0 && bestCredits < minCredits) {
    reasons.push(`시간이 안 겹치게 담으면 최대 ${bestCredits}학점이라 최소 ${minCredits}학점에 못 미침`)
  }
  if (reasons.length === 0) reasons.push('조건을 모두 만족하는 조합 없음')
  return reasons
}

function distance(first, second) {
  const courses = (timetable) => new Set(timetable.sections.map((section) => section.code))
  const keys = (timetable) => new Set(timetable.sections.map(sectionKey))
  const apart = (a, b) => [...a].filter((item) => !b.has(item)).length + [...b].filter((item) => !a.has(item)).length
  return apart(courses(first), courses(second)) * 2 + apart(keys(first), keys(second))
}

export function pickDistinct(timetables, limit) {
  const rest = [...timetables].sort((a, b) => b.credits - a.credits)
  const chosen = rest.length ? [rest.shift()] : []
  while (chosen.length < limit && rest.length) {
    let best = 0
    let bestScore = -1
    rest.forEach((candidate, index) => {
      const score = Math.min(...chosen.map((picked) => distance(candidate, picked)))
      if (score > bestScore) {
        best = index
        bestScore = score
      }
    })
    chosen.push(rest.splice(best, 1)[0])
  }
  return chosen
}

export function recommend(sections, {
  mandatory = [],
  excluded = [],
  locked = {},
  blocked = [],
  minCredits = 0,
  maxCredits = 21,
  gap = 0,
  limit = 3,
  pool = 30,
  maxSteps = 20000,
  timeLimitMs = 10000,
} = {}) {
  const reasons = []
  const provisional = []
  const courses = []

  for (const [code, list] of groupBy(sections, (section) => section.code)) {
    if (excluded.includes(code)) continue
    const isMandatory = mandatory.includes(code)
    const name = list[0].name
    const parts = [...groupBy(list, componentOf).values()]
    const reason = unsureReason(list)
    if (reason) {
      provisional.push({ code, name, reason })
      if (isMandatory) reasons.push(`${name}: ${reason}`)
      continue
    }

    const known = parts.map((part) => part.filter((section) => !provisionalReason(section)))
    const fixedSection = locked[code]
    if (fixedSection && !known.some((part) => part.some((section) => section.section === fixedSection))) {
      reasons.push(`${name}: 고정한 분반의 수업 시간이 없거나 개설 정보가 바뀜`)
      continue
    }
    const { choices, blockedPart } = courseChoices(known, fixedSection, blocked, gap)
    if (choices.length === 0) {
      if (isMandatory) reasons.push(`${name}: ${blockedPart ? '불가능 시간에 모든 분반이 걸림' : '강의와 실습 시간이 항상 겹침'}`)
      continue
    }
    courses.push({ code, name, isMandatory, choices })
  }

  for (const code of mandatory) {
    if (!excluded.includes(code) && !sections.some((section) => section.code === code)) reasons.push(`${code}: 개설 분반 없음`)
  }
  if (reasons.length > 0) return { status: 'none', timetables: [], provisional, reasons, complete: true }

  courses.sort((a, b) => b.isMandatory - a.isMandatory)

  const found = []
  const picked = []
  const deadline = Date.now() + timeLimitMs
  let steps = 0
  let hitLimit = false
  let limitBy = null
  let bestCredits = 0

  function clashesWithPicked(choice) {
    return picked.some((section) => choice.sections.some((next) => sectionsConflict(section, next, gap)))
  }

  function search(index, credits) {
    if (found.length >= pool) return
    if (++steps > maxSteps || Date.now() > deadline) {
      hitLimit = true
      limitBy = steps > maxSteps ? 'steps' : 'time'
      return
    }
    if (credits > maxCredits) return

    if (index === courses.length) {
      bestCredits = Math.max(bestCredits, credits)
      if (credits >= minCredits && picked.length > 0) found.push({ sections: [...picked], credits })
      return
    }

    const course = courses[index]
    for (const choice of course.choices) {
      if (clashesWithPicked(choice)) continue
      picked.push(...choice.sections)
      search(index + 1, credits + choice.credits)
      picked.splice(picked.length - choice.sections.length)
      if (hitLimit || found.length >= pool) return
    }

    if (!course.isMandatory) search(index + 1, credits)
  }

  search(0, 0)

  const timetables = pickDistinct(found, limit)
  if (timetables.length > 0) return { status: 'ok', timetables, provisional, reasons, complete: !hitLimit }
  if (hitLimit) return { status: 'limit', limitBy, timetables, provisional, reasons, complete: false }

  return {
    status: 'none', timetables, provisional, complete: true,
    reasons: explainNone(courses, { minCredits, maxCredits, gap, bestCredits }),
  }
}

export function validate(sections, offering, {
  mandatory = [], excluded = [], locked = {}, blocked = [], minCredits = 0, maxCredits = 21, gap = 0,
} = {}) {
  const problems = []
  if (!sections.length) return ['선택한 분반이 없음']
  const offered = new Map(offering.map((section) => [sectionKey(section), section]))
  const parts = new Set()
  for (const section of sections) {
    const componentKey = `${section.code}|${componentOf(section)}`
    if (parts.has(componentKey)) problems.push(`${section.code}: 같은 과목의 분반을 두 번 선택함`)
    parts.add(componentKey)
    const current = offered.get(sectionKey(section))
    if (!current || provisionalReason(current)) problems.push(`${section.name} ${section.section}분반: 개설 정보가 바뀜`)
    else if (current.code !== section.code || current.credits !== section.credits
        || JSON.stringify(current.times) !== JSON.stringify(section.times)) problems.push(`${section.name} ${section.section}분반: 수업 시간이 바뀜`)
  }

  for (let i = 0; i < sections.length; i++) {
    for (let j = i + 1; j < sections.length; j++) {
      if (sectionsConflict(sections[i], sections[j], gap)) problems.push(`${sections[i].name}, ${sections[j].name}: 시간이 겹침`)
    }
  }

  const credits = sum(sections)
  if (credits < minCredits || credits > maxCredits) problems.push(`${credits}학점: 학점 범위를 벗어남`)
  const codes = new Set(sections.map((section) => section.code))
  for (const code of mandatory) if (!codes.has(code)) problems.push(`${code}: 필수 과목이 빠짐`)
  for (const code of excluded) if (codes.has(code)) problems.push(`${code}: 제외 과목이 들어감`)
  for (const [code, section] of Object.entries(locked)) {
    if (codes.has(code) && !sections.some((item) => item.code === code && item.section === section)) problems.push(`${code}: 고정한 분반이 아님`)
  }
  for (const section of sections) if (section.times && hitsBlockedTime(section, blocked)) problems.push(`${section.name}: 불가능 시간에 걸림`)

  for (const code of codes) {
    const needed = new Set(offering.filter((section) => section.code === code).map(componentOf))
    const have = new Set(sections.filter((section) => section.code === code).map(componentOf))
    if ([...needed].some((component) => !have.has(component))) problems.push(`${code}: 강의·실습 중 빠진 구성 있음`)
  }
  return problems
}

export function summarize(sections) {
  const sums = new Map()
  for (const section of sections) {
    if (section.credits) sums.set(section.category, (sums.get(section.category) ?? 0) + section.credits)
  }
  const rank = (category) => {
    const index = CATEGORY_ORDER.indexOf(category)
    return index === -1 ? CATEGORY_ORDER.length : index
  }
  const credits = [...sums]
    .sort(([a], [b]) => rank(a) - rank(b))
    .map(([category, amount]) => `${category} ${amount}`)
    .join(' · ')

  const times = sections.flatMap((section) => section.times)
  const busy = new Set(times.map((time) => time.day))
  const freeDays = DAYS.slice(0, 5).filter((_, day) => !busy.has(day))
  const first = Math.min(...times.map((time) => time.start))
  const last = Math.max(...times.map((time) => time.end))

  let backToBack = 0
  for (let day = 0; day < DAYS.length; day++) {
    const today = times.filter((time) => time.day === day).sort((a, b) => a.start - b.start)
    for (let i = 1; i < today.length; i++) if (today[i].start - today[i - 1].end < BACK_TO_BACK) backToBack++
  }

  const notes = []
  if (freeDays.length > 0) notes.push(`${freeDays.join('·')}요일 공강`)
  else if (first >= 720) notes.push('오전 수업 없음')
  notes.push(backToBack ? `연강 ${backToBack}번` : '연강 없음')

  return { credits, freeDays, first, last, backToBack, note: notes.join(' · ') }
}

export function formatClock(minutes) {
  const hour = Math.floor(minutes / 60)
  const minute = minutes % 60
  return minute === 0 ? `${hour}시` : `${hour}:${String(minute).padStart(2, '0')}`
}
