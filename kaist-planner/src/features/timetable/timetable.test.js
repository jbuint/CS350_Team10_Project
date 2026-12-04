// Run: node --test src/features/timetable/timetable.test.js
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { formatClock, overlaps, recommend, summarize } from './timetable.js'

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

// Overlap (FR-10.4)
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

// Results satisfy every condition (FR-10.3)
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

// Sections without times (FR-10.5)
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

// Failure versus search limit (FR-10.7, FR-10.8)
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

// 200 sections within 10 seconds (PERF-5)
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

// Compare with brute force on random data: 'none' must mean no valid timetable exists.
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
  assert.equal(summary.note, '금요일 공강')
})

test('summary: no morning classes when there is no free day', () => {
  const late = [0, 1, 2, 3, 4].map((day) => sec(`L${day}`, 'A', 3, [t(day, 780, 870)]))
  assert.equal(summarize(late.map((s) => ({ ...s, category: '전선' }))).note, '오전 수업 없음')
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
