// 실행: node --test src/lib/timetable.test.js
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

// 겹침 판단 (FR-10.4)
test('붙어 있는 수업은 안 겹침', () => {
  assert.equal(overlaps(t(0, 540, 630), t(0, 630, 720)), false)
})

test('최소 간격을 두면 붙어 있는 수업도 겹침', () => {
  assert.equal(overlaps(t(0, 540, 630), t(0, 630, 720), 15), true)
})

test('요일이 다르면 안 겹침', () => {
  assert.equal(overlaps(t(0, 630, 720), t(1, 630, 720)), false)
})

test('한쪽이 다른 쪽 안에 들어가면 겹침', () => {
  assert.equal(overlaps(t(4, 780, 960), t(4, 840, 900)), true)
})

// 결과 시간표가 조건을 다 지키는지 (FR-10.3)
test('결과는 최대 3개이고 서로 다름', () => {
  const r = recommend(ALL, { minCredits: 6, maxCredits: 16 })
  assert.equal(r.status, 'ok')
  assert.ok(r.timetables.length <= 3)
  const keys = r.timetables.map((x) => codes(x).join())
  assert.equal(new Set(keys).size, keys.length)
})

test('모든 결과가 시간 충돌 없음', () => {
  const r = recommend(ALL, { minCredits: 6, maxCredits: 16 })
  for (const x of r.timetables) assert.ok(noConflicts(x), codes(x).join())
})

test('꼭 들을 과목은 모든 결과에 들어감', () => {
  const r = recommend(ALL, { mandatory: ['ALGO', 'ARCH'], minCredits: 6, maxCredits: 16 })
  for (const x of r.timetables) {
    const set = new Set(x.sections.map((s) => s.code))
    assert.ok(set.has('ALGO') && set.has('ARCH'))
  }
})

test('학점 범위를 지킴', () => {
  const r = recommend(ALL, { minCredits: 9, maxCredits: 10 })
  for (const x of r.timetables) assert.ok(x.credits >= 9 && x.credits <= 10, String(x.credits))
})

test('고정 분반은 그 분반만 씀', () => {
  const r = recommend(ALL, { mandatory: ['ALGO'], locked: { ALGO: 'B' }, minCredits: 3 })
  for (const x of r.timetables) assert.ok(codes(x).includes('ALGOB') && !codes(x).includes('ALGOA'))
})

test('제외한 과목은 안 나옴', () => {
  const r = recommend(ALL, { excluded: ['OS'], minCredits: 3 })
  for (const x of r.timetables) assert.ok(!x.sections.some((s) => s.code === 'OS'))
})

test('불가능 시간에 걸리는 수업은 안 나옴', () => {
  const blocked = [t(4, 540, 1080)]
  const r = recommend(ALL, { blocked, minCredits: 3 })
  for (const x of r.timetables) {
    for (const s of x.sections) assert.ok(!s.times.some((m) => overlaps(m, blocked[0])), s.code)
  }
})

test('최소 간격 조건에서 결과도 간격을 지킴', () => {
  const r = recommend(ALL, { mandatory: ['ALGO', 'ARCH'], gap: 15, minCredits: 6 })
  for (const x of r.timetables) {
    const a = x.sections.find((s) => s.code === 'ALGO')
    assert.equal(a.section, 'B')
  }
})

// 시간 모르는 과목 (FR-10.5)
test('시간 모르는 과목은 확정 결과에 안 들어가고 잠정 후보로 나옴', () => {
  const r = recommend(ALL, { minCredits: 3 })
  for (const x of r.timetables) assert.ok(!x.sections.some((s) => s.code === 'DB'))
  assert.deepEqual(r.provisional.map((s) => s.code), ['DB'])
})

test('시간 모르는 과목을 꼭 들을 과목으로 하면 이유와 함께 실패', () => {
  const r = recommend(ALL, { mandatory: ['DB'] })
  assert.equal(r.status, 'none')
  assert.match(r.reasons[0], /시간 정보 없음/)
})

// 실패와 한도 구분 (FR-10.7, 10.8)
test('꼭 들을 두 과목이 항상 겹치면 그 둘을 이유로 알려줌', () => {
  const r = recommend(ALL, { mandatory: ['ALGO', 'NET'], locked: { ALGO: 'A', NET: 'A' } })
  assert.equal(r.status, 'none')
  assert.ok(r.reasons.some((x) => x.includes('ALGO') && x.includes('NET')))
})

test('학점을 못 채우면 학점을 이유로 알려줌', () => {
  const r = recommend(ALL, { minCredits: 40 })
  assert.equal(r.status, 'none')
  assert.ok(r.reasons.some((x) => x.includes('40학점')))
})

test('꼭 들을 과목만으로 최대 학점을 넘으면 알려줌', () => {
  const r = recommend(ALL, { mandatory: ['ALGO', 'ARCH', 'OS'], maxCredits: 6 })
  assert.equal(r.status, 'none')
  assert.ok(r.reasons.some((x) => x.includes('최대 6학점')))
})

test('탐색 한도에 걸리면 none이 아니라 limit', () => {
  const r = recommend(ALL, { minCredits: 9, maxSteps: 3 })
  assert.equal(r.status, 'limit')
})

test('없는 과목을 꼭 들을 과목으로 넣으면 개설 분반 없음', () => {
  const r = recommend(ALL, { mandatory: ['NOPE'] })
  assert.equal(r.status, 'none')
  assert.match(r.reasons[0], /개설 분반 없음/)
})

test('분반이 없어도 에러 없이 끝남', () => {
  const r = recommend([], {})
  assert.equal(r.status, 'none')
})

// 분반 200개에서 10초 안 (PERF-5)
test('분반 200개도 10초 안에 끝남', () => {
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

// 무작위 데이터로 "다 해보기" 결과와 비교
// recommend가 'none'이라고 하면 정말로 가능한 조합이 하나도 없어야 함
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

test('무작위 200번: none이면 정말 답이 없고, ok면 결과가 조건을 지킴', () => {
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

test('시간 한도에 걸려도 none이 아니라 limit', () => {
  const r = recommend(ALL, { minCredits: 9, timeLimitMs: -1 })
  assert.equal(r.status, 'limit')
})

test('겹쳐서 학점을 못 채우면 실제로 담을 수 있는 최대 학점을 알려줌', () => {
  const clash = [
    sec('X', 'A', 3, [t(0, 540, 630)]),
    sec('Y', 'A', 3, [t(0, 540, 630)]),
    sec('Z', 'A', 3, [t(1, 540, 630)]),
  ]
  const r = recommend(clash, { minCredits: 9 })
  assert.equal(r.status, 'none')
  assert.match(r.reasons[0], /최대 6학점/)
})

test('요약: 구분별 학점과 공강 요일', () => {
  const a = { ...ALGO_A, category: '전필' }
  const n = { ...NET_B, category: '전선' }
  const summary = summarize([a, n])
  assert.equal(summary.credits, '전필 3 · 전선 3')
  assert.deepEqual(summary.freeDays, ['금'])
  assert.equal(summary.note, '금요일 공강')
})

test('요약: 공강이 없고 오전 수업도 없으면 "오전 수업 없음"', () => {
  const late = [0, 1, 2, 3, 4].map((day) => sec(`L${day}`, 'A', 3, [t(day, 780, 870)]))
  assert.equal(summarize(late.map((s) => ({ ...s, category: '전선' }))).note, '오전 수업 없음')
})

test('요약: 구분은 전필 · 전선 · 인선 · 자선 순서', () => {
  const pick = (code, category) => ({ ...sec(code, 'A', 3, [t(0, 540, 600)]), category })
  const { credits } = summarize([pick('H', '인선'), pick('E', '전선'), pick('R', '전필')])
  assert.equal(credits, '전필 3 · 전선 3 · 인선 3')
})

test('요약: 가장 이른 시작과 가장 늦은 끝', () => {
  const { first, last } = summarize([
    { ...sec('X', 'A', 3, [t(0, 570, 645), t(2, 900, 1020)]), category: '전선' },
  ])
  assert.equal(first, 570)
  assert.equal(last, 1020)
})

test('시각 표시: 정각은 "시", 아니면 "시:분"', () => {
  assert.equal(formatClock(540), '9시')
  assert.equal(formatClock(570), '9:30')
  assert.equal(formatClock(1005), '16:45')
})
