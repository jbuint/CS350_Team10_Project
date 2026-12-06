import { test } from 'node:test'
import assert from 'node:assert/strict'
import { formatClock, overlaps, pickDistinct, recommend, summarize, unschedulable, validate } from './timetable.js'

const t = (day, start, end) => ({ day, start, end })
const sec = (code, section, credits, times, name = code) => ({ code, name, section, credits, times })

const ALGO_A = sec('ALGO', 'A', 3, [t(0, 630, 720), t(2, 630, 720)])
const ALGO_B = sec('ALGO', 'B', 3, [t(1, 780, 870), t(3, 780, 870)])
const ARCH = sec('ARCH', 'A', 3, [t(0, 540, 630), t(2, 540, 630)])
const OS = sec('OS', 'A', 4, [t(1, 630, 720), t(3, 630, 720), t(4, 780, 960)])
const NET_A = sec('NET', 'A', 3, [t(0, 630, 720), t(2, 630, 720)])
const NET_B = sec('NET', 'B', 3, [t(1, 870, 960), t(3, 870, 960)])
const DB = sec('DB', 'A', 3, null)
const ALL = [ALGO_A, ALGO_B, ARCH, OS, NET_A, NET_B, DB]

const codes = (timetable) => timetable.sections.map((s) => `${s.code}${s.section}`).sort()

function noConflicts(timetable) {
  const list = timetable.sections
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      for (const a of list[i].times) for (const b of list[j].times) if (overlaps(a, b)) return false
    }
  }
  return true
}

test('back-to-back classes do not overlap', () => {
  assert.equal(overlaps(t(0, 540, 630), t(0, 630, 720)), false)
})

test('a minimum gap makes back-to-back classes clash', () => {
  assert.equal(overlaps(t(0, 540, 630), t(0, 630, 720), 15), true)
})

test('different days never overlap', () => {
  assert.equal(overlaps(t(0, 630, 720), t(1, 630, 720)), false)
})

test('a class inside another overlaps', () => {
  assert.equal(overlaps(t(4, 780, 960), t(4, 840, 900)), true)
})

test('returns at most three distinct timetables', () => {
  const r = recommend(ALL, { minCredits: 6, maxCredits: 16 })
  assert.equal(r.status, 'ok')
  assert.ok(r.timetables.length <= 3)
  const keys = r.timetables.map((x) => codes(x).join())
  assert.equal(new Set(keys).size, keys.length)
})

test('no result has a time conflict', () => {
  const r = recommend(ALL, { minCredits: 6, maxCredits: 16 })
  for (const x of r.timetables) assert.ok(noConflicts(x), codes(x).join())
})

test('mandatory courses are in every result', () => {
  const r = recommend(ALL, { mandatory: ['ALGO', 'ARCH'], minCredits: 6, maxCredits: 16 })
  for (const x of r.timetables) {
    const set = new Set(x.sections.map((s) => s.code))
    assert.ok(set.has('ALGO') && set.has('ARCH'))
  }
})

test('results stay within the credit range', () => {
  const r = recommend(ALL, { minCredits: 9, maxCredits: 10 })
  for (const x of r.timetables) assert.ok(x.credits >= 9 && x.credits <= 10, String(x.credits))
})

test('a locked course uses only the locked section', () => {
  const r = recommend(ALL, { mandatory: ['ALGO'], locked: { ALGO: 'B' }, minCredits: 3 })
  for (const x of r.timetables) assert.ok(codes(x).includes('ALGOB') && !codes(x).includes('ALGOA'))
})

test('excluded courses never appear', () => {
  const r = recommend(ALL, { excluded: ['OS'], minCredits: 3 })
  for (const x of r.timetables) assert.ok(!x.sections.some((s) => s.code === 'OS'))
})

test('classes in blocked time never appear', () => {
  const blocked = [t(4, 540, 1080)]
  const r = recommend(ALL, { blocked, minCredits: 3 })
  for (const x of r.timetables) {
    for (const s of x.sections) assert.ok(!s.times.some((m) => overlaps(m, blocked[0])), s.code)
  }
})

test('results keep the minimum gap', () => {
  const r = recommend(ALL, { mandatory: ['ALGO', 'ARCH'], gap: 15, minCredits: 6 })
  for (const x of r.timetables) {
    const a = x.sections.find((s) => s.code === 'ALGO')
    assert.equal(a.section, 'B')
  }
})

test('sections without times are provisional, not scheduled', () => {
  const r = recommend(ALL, { minCredits: 3 })
  for (const x of r.timetables) assert.ok(!x.sections.some((s) => s.code === 'DB'))
  assert.deepEqual(r.provisional.map((s) => s.code), ['DB'])
})

test('a mandatory course without times fails with a reason', () => {
  const r = recommend(ALL, { mandatory: ['DB'] })
  assert.equal(r.status, 'none')
  assert.match(r.reasons[0], /시간 정보 없음/)
})

test('two mandatory courses that always clash are named', () => {
  const r = recommend(ALL, { mandatory: ['ALGO', 'NET'], locked: { ALGO: 'A', NET: 'A' } })
  assert.equal(r.status, 'none')
  assert.ok(r.reasons.some((x) => x.includes('ALGO') && x.includes('NET')))
})

test('too few credits is given as the reason', () => {
  const r = recommend(ALL, { minCredits: 40 })
  assert.equal(r.status, 'none')
  assert.ok(r.reasons.some((x) => x.includes('40학점')))
})

test('mandatory courses over the credit maximum are reported', () => {
  const r = recommend(ALL, { mandatory: ['ALGO', 'ARCH', 'OS'], maxCredits: 6 })
  assert.equal(r.status, 'none')
  assert.ok(r.reasons.some((x) => x.includes('최대 6학점')))
})

test('running out of steps gives limit, not none', () => {
  const r = recommend(ALL, { minCredits: 9, maxSteps: 3 })
  assert.equal(r.status, 'limit')
  assert.equal(r.limitBy, 'steps')
})

test('an unknown mandatory course has no sections', () => {
  const r = recommend(ALL, { mandatory: ['NOPE'] })
  assert.equal(r.status, 'none')
  assert.match(r.reasons[0], /개설 분반 없음/)
})

test('no sections at all is not an error', () => {
  const r = recommend([], {})
  assert.equal(r.status, 'none')
})

test('200 sections finish within 10 seconds', () => {
  const many = []
  for (let c = 0; c < 50; c++) {
    for (let s = 0; s < 4; s++) {
      const day = (c + s) % 5
      const start = 540 + ((c * 7 + s * 3) % 6) * 90
      many.push(sec(`C${c}`, String.fromCharCode(65 + s), 3, [t(day, start, start + 90)]))
    }
  }
  const begin = Date.now()
  const r = recommend(many, { mandatory: ['C0', 'C1', 'C2'], minCredits: 15, maxCredits: 18 })
  assert.ok(Date.now() - begin < 10000)
  assert.ok(['ok', 'limit', 'none'].includes(r.status))
})

function bruteForceHasAnswer(sections, { mandatory, minCredits, maxCredits }) {
  const groups = Object.values(Object.groupBy(sections, (s) => s.code))
  function go(i, picked, credits) {
    if (i === groups.length) {
      if (credits < minCredits || credits > maxCredits || picked.length === 0) return false
      const have = new Set(picked.map((s) => s.code))
      if (!mandatory.every((c) => have.has(c))) return false
      return noConflicts({ sections: picked })
    }
    if (go(i + 1, picked, credits)) return true
    return groups[i].some((s) => go(i + 1, [...picked, s], credits + s.credits))
  }
  return go(0, [], 0)
}

test('200 random cases: none is always true and ok results are valid', () => {
  let seed = 1
  const rand = (n) => {
    seed = (seed * 1103515245 + 12345) % 2147483648
    return seed % n
  }

  for (let round = 0; round < 200; round++) {
    const sections = []
    const courseCount = 3 + rand(4)
    for (let c = 0; c < courseCount; c++) {
      const sectionCount = 1 + rand(3)
      for (let s = 0; s < sectionCount; s++) {
        const start = 540 + rand(6) * 90
        sections.push(sec(`C${c}`, String.fromCharCode(65 + s), 2 + rand(3), [t(rand(5), start, start + 90), t(rand(5), start, start + 90)]))
      }
    }
    const mandatory = rand(2) ? ['C0'] : ['C0', 'C1']
    const minCredits = 3 + rand(8)
    const options = { mandatory, minCredits, maxCredits: minCredits + rand(6) }

    const r = recommend(sections, options)
    const expected = bruteForceHasAnswer(sections, options)

    if (r.status === 'none') assert.equal(expected, false, `round ${round}`)
    if (r.status === 'ok') {
      assert.equal(expected, true, `round ${round}`)
      for (const x of r.timetables) {
        assert.ok(noConflicts(x))
        assert.ok(x.credits >= options.minCredits && x.credits <= options.maxCredits)
        for (const m of mandatory) assert.ok(x.sections.some((s) => s.code === m))
      }
    }
  }
})

test('running out of time gives limit, not none', () => {
  const r = recommend(ALL, { minCredits: 9, timeLimitMs: -1 })
  assert.equal(r.status, 'limit')
  assert.equal(r.limitBy, 'time')
})

test('reports the most credits that fit when clashes leave too few', () => {
  const clash = [
    sec('X', 'A', 3, [t(0, 540, 630)]),
    sec('Y', 'A', 3, [t(0, 540, 630)]),
    sec('Z', 'A', 3, [t(1, 540, 630)]),
  ]
  const r = recommend(clash, { minCredits: 9 })
  assert.equal(r.status, 'none')
  assert.match(r.reasons[0], /최대 6학점/)
})

test('summary: credits by category and free days', () => {
  const a = { ...ALGO_A, category: '전필' }
  const n = { ...NET_B, category: '전선' }
  const summary = summarize([a, n])
  assert.equal(summary.credits, '전필 3 · 전선 3')
  assert.deepEqual(summary.freeDays, ['금'])
  assert.equal(summary.note, '금요일 공강 · 연강 없음')
})

test('summary: no morning classes when there is no free day', () => {
  const late = [0, 1, 2, 3, 4].map((day) => sec(`L${day}`, 'A', 3, [t(day, 780, 870)]))
  assert.equal(summarize(late.map((s) => ({ ...s, category: '전선' }))).note, '오전 수업 없음 · 연강 없음')
})

test('summary: categories in a fixed order', () => {
  const pick = (code, category) => ({ ...sec(code, 'A', 3, [t(0, 540, 600)]), category })
  const { credits } = summarize([pick('H', '인선'), pick('E', '전선'), pick('R', '전필')])
  assert.equal(credits, '전필 3 · 전선 3 · 인선 3')
})

test('summary: first and last class', () => {
  const { first, last } = summarize([
    { ...sec('X', 'A', 3, [t(0, 570, 645), t(2, 900, 1020)]), category: '전선' },
  ])
  assert.equal(first, 570)
  assert.equal(last, 1020)
})

test('clock format: hour only on the hour', () => {
  assert.equal(formatClock(540), '9시')
  assert.equal(formatClock(570), '9:30')
  assert.equal(formatClock(1005), '16:45')
})

const lab = (code, section, times) => ({ ...sec(code, section, 0, times), component: '실습' })

test('a course with a lab gets one lecture and one lab section', () => {
  const sections = [ALGO_A, ALGO_B, lab('ALGO', 'L1', [t(4, 540, 650)]), lab('ALGO', 'L2', [t(0, 660, 770)])]
  const r = recommend(sections, { mandatory: ['ALGO'], minCredits: 3 })
  assert.equal(r.status, 'ok')
  for (const x of r.timetables) {
    assert.equal(x.sections.filter((s) => s.component === '실습').length, 1)
    assert.equal(x.sections.filter((s) => !s.component).length, 1)
    assert.equal(x.credits, 3)
    assert.ok(noConflicts(x))
  }
})

test('a lab that always clashes with the lecture is named', () => {
  const r = recommend([ALGO_A, lab('ALGO', 'L1', [t(0, 630, 720)])], { mandatory: ['ALGO'] })
  assert.equal(r.status, 'none')
  assert.match(r.reasons[0], /강의와 실습/)
})

test('a lab with no known times makes the whole course provisional', () => {
  const sections = [ALGO_A, lab('ALGO', 'L1', null)]
  assert.deepEqual(unschedulable(sections).map((c) => c.code), ['ALGO'])
  assert.equal(recommend(sections, {}).timetables.length, 0)
})

test('sections with unverified eligibility are provisional', () => {
  const r = recommend([ALGO_A, { ...ARCH, eligibility: 'unverified' }], { minCredits: 3 })
  assert.deepEqual(r.provisional.map((c) => [c.code, c.reason]), [['ARCH', '수강 자격 확인 안 됨']])
  for (const x of r.timetables) assert.ok(!x.sections.some((s) => s.code === 'ARCH'))
})

test('meetings in different date ranges do not clash, unknown dates do', () => {
  const july = { start: '2027-07-01', end: '2027-07-15' }
  const august = { start: '2027-07-20', end: '2027-08-05' }
  assert.equal(overlaps({ ...t(0, 540, 630), dates: july }, { ...t(0, 540, 630), dates: august }), false)
  assert.equal(overlaps({ ...t(0, 540, 630), dates: july }, t(0, 540, 630)), true)
})

test('alternatives differ as much as possible', () => {
  const same = { sections: [ALGO_A, ARCH], credits: 6 }
  const nearly = { sections: [ALGO_B, ARCH], credits: 6 }
  const other = { sections: [NET_B, OS], credits: 7 }
  assert.deepEqual(pickDistinct([same, nearly, other], 2), [other, same])
})

test('every alternative differs in at least one section', () => {
  const r = recommend(ALL, { minCredits: 6, maxCredits: 16 })
  const keys = r.timetables.map((x) => codes(x).join())
  assert.equal(new Set(keys).size, keys.length)
})

test('results pass validation, and validation catches a broken timetable', () => {
  const options = { mandatory: ['ALGO'], minCredits: 6, maxCredits: 16 }
  const r = recommend(ALL, options)
  for (const x of r.timetables) assert.deepEqual(validate(x.sections, ALL, options), [])
  assert.ok(validate([ALGO_A, NET_A], ALL, {}).some((p) => p.includes('겹침')))
  assert.ok(validate([ARCH], ALL, options).some((p) => p.includes('필수')))
  assert.ok(validate([{ ...ALGO_A, times: [t(4, 540, 600)] }], ALL, {}).some((p) => p.includes('바뀜')))
})

test('summary: counts back-to-back classes', () => {
  const pair = [sec('X', 'A', 3, [t(0, 540, 615)]), sec('Y', 'A', 3, [t(0, 630, 705)])].map((s) => ({ ...s, category: '전선' }))
  assert.equal(summarize(pair).backToBack, 1)
})

// Independent checker: works on minute ranges and does not use overlaps() from timetable.js.
function minutes(section) {
  return section.times.map((m) => [m.day * 1440 + m.start, m.day * 1440 + m.end])
}

function clashFree(list) {
  const ranges = list.flatMap(minutes).sort((a, b) => a[0] - b[0])
  return ranges.every((r, i) => i === 0 || ranges[i - 1][1] <= r[0])
}

function hitsBlocked(section, blocked) {
  return minutes(section).some(([s, e]) => blocked.some((b) => s < b.day * 1440 + b.end && b.day * 1440 + b.start < e))
}

function meetsRules(list, sections, { mandatory = [], excluded = [], locked = {}, blocked = [], minCredits = 0, maxCredits = 21 }) {
  const credits = list.reduce((sum, s) => sum + s.credits, 0)
  const taken = new Set(list.map((s) => s.code))
  for (const code of taken) {
    if (excluded.includes(code)) return false
    const parts = new Set(sections.filter((s) => s.code === code).map((s) => s.component ?? ''))
    for (const part of parts) if (list.filter((s) => s.code === code && (s.component ?? '') === part).length !== 1) return false
  }
  if (list.some((s) => !s.component && locked[s.code] && locked[s.code] !== s.section)) return false
  if (list.some((s) => hitsBlocked(s, blocked))) return false
  return list.length > 0 && credits >= minCredits && credits <= maxCredits && mandatory.every((c) => taken.has(c)) && clashFree(list)
}

function anyAnswer(sections, options) {
  const courses = Object.values(Object.groupBy(sections, (s) => s.code))
  const choices = courses.map((list) => {
    const parts = Object.values(Object.groupBy(list, (s) => s.component ?? ''))
    return parts.reduce((acc, part) => acc.flatMap((picked) => part.map((s) => [...picked, s])), [[]])
  })
  function go(i, picked) {
    if (i === choices.length) return meetsRules(picked, sections, options)
    if (go(i + 1, picked)) return true
    return choices[i].some((combo) => go(i + 1, [...picked, ...combo]))
  }
  return go(0, [])
}

function randomCase(rand) {
  const sections = []
  const courseCount = 3 + rand(4)
  for (let c = 0; c < courseCount; c++) {
    const credits = 1 + rand(4)
    for (let s = 0; s < 1 + rand(3); s++) {
      const start = 540 + rand(8) * 60
      const day = rand(3)
      sections.push(sec(`C${c}`, String.fromCharCode(65 + s), credits, [t(day, start, start + 75), t(day + 2, start, start + 75)]))
    }
    if (rand(4) === 0) {
      for (let l = 0; l < 1 + rand(2); l++) {
        const start = 780 + rand(4) * 60
        sections.push({ ...sec(`C${c}`, `L${l + 1}`, 0, [t(rand(5), start, start + 110)]), component: '실습' })
      }
    }
  }
  const codes = [...new Set(sections.map((s) => s.code))]
  const mandatory = codes.filter(() => rand(4) === 0)
  const lectureOnly = codes.filter((code) => !sections.some((s) => s.code === code && s.component))
  const locked = {}
  if (lectureOnly.length && rand(3) === 0) {
    const code = lectureOnly[rand(lectureOnly.length)]
    const own = sections.filter((s) => s.code === code)
    locked[code] = own[rand(own.length)].section
    if (!mandatory.includes(code)) mandatory.push(code)
  }
  const excluded = codes.filter((code) => !mandatory.includes(code) && rand(6) === 0)
  const blocked = rand(2) ? [t(rand(5), 540 + rand(4) * 60, 540 + rand(4) * 60 + 180)] : []
  const minCredits = rand(10)
  return { sections, options: { mandatory, locked, excluded, blocked, minCredits, maxCredits: minCredits + rand(7) } }
}

test('500 random cases with locks, exclusions, blocked time and labs match exhaustive search', () => {
  let seed = 7
  const rand = (n) => {
    seed = (seed * 1103515245 + 12345) % 2147483648
    return Math.floor(seed / 65536) % n
  }
  const seen = { ok: 0, none: 0 }
  for (let round = 0; round < 500; round++) {
    const { sections, options } = randomCase(rand)
    const r = recommend(sections, options)
    const expected = anyAnswer(sections, options)
    if (r.status === 'none') assert.equal(expected, false, `round ${round}: said none but an answer exists`)
    if (r.status === 'ok') {
      assert.equal(expected, true, `round ${round}`)
      assert.ok(r.timetables.length <= 3)
      const keys = r.timetables.map((x) => codes(x).join())
      assert.equal(new Set(keys).size, keys.length, `round ${round}: duplicate timetables`)
      for (const x of r.timetables) assert.ok(meetsRules(x.sections, sections, options), `round ${round}: ${codes(x).join()}`)
    }
    if (r.status in seen) seen[r.status]++
  }
  assert.ok(seen.ok > 50 && seen.none > 50, JSON.stringify(seen))
})

function catalogLike(courseCount, seed) {
  const rand = (n) => {
    seed = (seed * 1103515245 + 12345) % 2147483648
    return Math.floor(seed / 65536) % n
  }
  const pairs = [[0, 2], [1, 3], [2, 4], [0, 3], [1, 4]]
  const sections = []
  for (let c = 0; c < courseCount; c++) {
    for (let s = 0; s < 3 + rand(2); s++) {
      const [d1, d2] = pairs[rand(pairs.length)]
      const start = 540 + rand(9) * 60 + (rand(2) ? 30 : 0)
      sections.push(sec(`C${c}`, String.fromCharCode(65 + s), 3, [t(d1, start, start + 75), t(d2, start, start + 75)]))
    }
    if (c % 3 === 0) {
      for (let l = 0; l < 2; l++) {
        const start = 780 + rand(4) * 60
        sections.push({ ...sec(`C${c}`, `L${l + 1}`, 0, [t(rand(5), start, start + 110)]), component: '실습' })
      }
    }
  }
  return sections
}

for (const courseCount of [50, 100]) {
  test(`catalog-like input (${courseCount} courses, two meetings a week, labs) answers within 10 seconds with valid results`, () => {
    const sections = catalogLike(courseCount, courseCount)
    const options = { mandatory: ['C0', 'C1', 'C2'], blocked: [t(4, 780, 1080)], minCredits: 15, maxCredits: 18 }
    const begin = Date.now()
    const r = recommend(sections, options)
    assert.ok(Date.now() - begin < 10000)
    assert.ok(['ok', 'limit'].includes(r.status), r.status)
    for (const x of r.timetables) assert.ok(meetsRules(x.sections, sections, options), codes(x).join())
  })
}
