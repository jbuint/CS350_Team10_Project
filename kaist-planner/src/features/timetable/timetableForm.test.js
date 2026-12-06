import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_FORM, addCourse, blockedRanges, candidateCodes, candidates, cellKey, relaxations, removeCourse, searchCourses,
  setCourseState, setLock, toOptions, toggleCells,
} from './timetableForm.js'

const cellsOf = (days, hours) => days.flatMap((day) => hours.map((hour) => cellKey(day, hour)))

const sections = [
  { code: 'ALGO', name: '알고리즘', category: '전필', credits: 3, section: 'A', times: [{ day: 0, start: 630, end: 720 }] },
  { code: 'ALGO', name: '알고리즘', category: '전필', credits: 3, section: 'B', times: [{ day: 1, start: 630, end: 720 }] },
  { code: 'ALGO', name: '알고리즘', category: '전필', credits: 0, section: 'L1', component: '실습', times: [{ day: 4, start: 540, end: 600 }] },
  { code: 'DB', name: '데이터베이스', category: '전선', credits: 3, section: 'A', times: null },
]

test('the default form only sets the credit range', () => {
  assert.deepEqual(toOptions(DEFAULT_FORM), {
    mandatory: [], excluded: [], locked: {}, blocked: [], gap: 0, minCredits: 15, maxCredits: 18,
  })
})

test('course states, locks, blocked hours and back-to-back become search options', () => {
  let form = setCourseState(DEFAULT_FORM, 'ALGO', 'must')
  form = removeCourse(form, 'DB')
  form = setLock(form, 'ALGO', 'B')
  form = { ...form, blocked: ['4-13', '4-14', '0-9'], avoidBackToBack: true }
  const o = toOptions(form)
  assert.deepEqual(o.mandatory, ['ALGO'])
  assert.deepEqual(o.excluded, ['DB'])
  assert.deepEqual(o.locked, { ALGO: 'B' })
  assert.deepEqual(o.blocked, [{ day: 0, start: 540, end: 600 }, { day: 4, start: 780, end: 900 }])
  assert.equal(o.gap, 30)
})

test('the school credit limit caps the range only when it is lower', () => {
  assert.equal(toOptions({ ...DEFAULT_FORM, credit: '18-21' }, 20).maxCredits, 20)
  assert.equal(toOptions({ ...DEFAULT_FORM, credit: '18-21' }, 24).maxCredits, 21)
  assert.equal(toOptions({ ...DEFAULT_FORM, credit: '18-21' }).maxCredits, 21)
})

test('removing a course drops its lock and state, adding it back restores it', () => {
  const removed = removeCourse(setCourseState(setLock(DEFAULT_FORM, 'ALGO', 'A'), 'ALGO', 'must'), 'ALGO')
  assert.deepEqual([removed.locks, removed.courses, removed.removed], [{}, {}, ['ALGO']])
  assert.deepEqual(addCourse(removed, 'ALGO').removed, [])
})

test('candidates are the plan and recommended courses plus added ones, minus removed', () => {
  let form = addCourse(DEFAULT_FORM, 'NET')
  form = removeCourse(form, 'DB')
  assert.deepEqual(candidateCodes(form, ['ALGO', 'DB', 'ALGO']), ['ALGO', 'NET'])
})

test('search matches name or code and skips empty queries', () => {
  const courses = [{ code: 'CS.30000', name: '알고리즘 개론', category: '전필' }, { code: 'CS.30600', name: '데이타베이스 개론', category: '전선' }]
  assert.deepEqual(searchCourses(courses, '알고리즘').map((c) => c.code), ['CS.30000'])
  assert.deepEqual(searchCourses(courses, 'cs.306').map((c) => c.code), ['CS.30600'])
  assert.deepEqual(searchCourses(courses, '  '), [])
})

test('a preset toggles all of its hours', () => {
  const on = toggleCells([], ['4-9', '4-10'])
  assert.deepEqual(on, ['4-9', '4-10'])
  assert.deepEqual(toggleCells(on, ['4-9', '4-10']), [])
  assert.deepEqual(blockedRanges(['2-11', '2-9']), [{ day: 2, start: 540, end: 600 }, { day: 2, start: 660, end: 720 }])
})

test('one candidate per course, with lecture sections and credits counted once per part', () => {
  const [algo, db] = candidates(sections)
  assert.deepEqual([algo.code, algo.credits, algo.sections, algo.components], ['ALGO', 3, ['A', 'B'], ['강의', '실습']])
  assert.deepEqual(db.sections, [])
})

test('relaxations undo one condition at a time', () => {
  let form = setLock(setCourseState(DEFAULT_FORM, 'ALGO', 'must'), 'ALGO', 'A')
  form = { ...form, blocked: ['4-13'], avoidBackToBack: true }
  const options = relaxations(form, sections)
  assert.deepEqual(options.map((option) => option.label), [
    '알고리즘 분반 고정 풀기', '금요일 불가능 시간 풀기', '학점 범위 12 ~ 18', '연강 허용', '알고리즘 필수 빼기',
  ])
  assert.deepEqual(options[0].form.locks, {})
  assert.deepEqual(options[0].form.blocked, ['4-13'])
  assert.equal(options[4].form.courses.ALGO, 'maybe')
})

test('a whole preset is relaxed as one option', () => {
  const form = { ...DEFAULT_FORM, credit: '12-15', blocked: [...cellsOf([0, 1, 2, 3, 4], [9, 10, 11]), '2-15'] }
  const options = relaxations(form, sections)
  assert.deepEqual(options.map((option) => option.label), ['오전 전체 허용', '수요일 불가능 시간 풀기'])
  assert.deepEqual(options[0].form.blocked, ['2-15'])
})

test('a removed course can be put back from the relaxations', () => {
  const options = relaxations(removeCourse({ ...DEFAULT_FORM, credit: '12-15' }, 'ALGO'), sections)
  assert.deepEqual(options.map((option) => option.label), ['알고리즘 다시 넣기'])
  assert.deepEqual(options[0].form.removed, [])
})

test('putting a removed course back keeps where it came from', () => {
  const added = addCourse(DEFAULT_FORM, 'NET')
  assert.deepEqual(addCourse(removeCourse(added, 'NET'), 'NET').added, ['NET'])
  assert.deepEqual(addCourse(removeCourse(DEFAULT_FORM, 'ALGO'), 'ALGO').added, [])
})
