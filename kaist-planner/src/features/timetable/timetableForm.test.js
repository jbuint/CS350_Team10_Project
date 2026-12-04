import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_FORM, courseOptions, relaxations, sectionOptions, toOptions } from './timetableForm.js'

const sections = [
  { code: 'ALGO', name: '알고리즘', section: 'A', times: [{ day: 0, start: 630, end: 720 }] },
  { code: 'ALGO', name: '알고리즘', section: 'B', times: [{ day: 1, start: 630, end: 720 }] },
  { code: 'DB', name: '데이터베이스', section: 'A', times: null },
]

test('the default form only sets the credit range', () => {
  assert.deepEqual(toOptions(DEFAULT_FORM), {
    mandatory: [], excluded: [], locked: {}, blocked: [], gap: 0, minCredits: 15, maxCredits: 18,
  })
})

test('selected values become search options', () => {
  const o = toOptions({ ...DEFAULT_FORM, must: ['ALGO'], exclude: ['DB'], lock: ['ALGO|B'], blocked: ['fri-pm'], gap: '15' })
  assert.deepEqual(o.mandatory, ['ALGO'])
  assert.deepEqual(o.excluded, ['DB'])
  assert.deepEqual(o.locked, { ALGO: 'B' })
  assert.deepEqual(o.blocked, [{ day: 4, start: 780, end: 1080 }])
  assert.equal(o.gap, 15)
})

test('one course option per course', () => {
  assert.deepEqual(courseOptions(sections).map((c) => c.value), ['ALGO', 'DB'])
})

test('section options skip sections without times', () => {
  assert.deepEqual(sectionOptions(sections).map((s) => s.label), ['알고리즘 A', '알고리즘 B'])
})

test('relaxations undo one condition at a time', () => {
  const form = { ...DEFAULT_FORM, lock: ['CS.30401|A'], blocked: ['fri-pm'], must: ['CS.20006'] }
  const sections = [{ code: 'CS.30401', name: '전산망 개론' }, { code: 'CS.20006', name: '데이타구조' }]
  const options = relaxations(form, sections)
  assert.deepEqual(options.map((option) => option.label), [
    '전산망 개론 분반 고정 풀기', '금 오후 허용', '학점 범위 12 ~ 18', '데이타구조 필수 빼기',
  ])
  assert.deepEqual(options[0].form.lock, [])
  assert.deepEqual(options[0].form.blocked, ['fri-pm'])
})

test('no relaxations for the default form except a wider credit range', () => {
  assert.deepEqual(relaxations(DEFAULT_FORM, []).map((option) => option.label), ['학점 범위 12 ~ 18'])
})

test('several courses, sections and times can be chosen at once', () => {
  const o = toOptions({ ...DEFAULT_FORM, must: ['ALGO', 'DB'], lock: ['ALGO|B', 'DB|A'], blocked: ['mornings', 'fri-pm'] })
  assert.deepEqual(o.mandatory, ['ALGO', 'DB'])
  assert.deepEqual(o.locked, { ALGO: 'B', DB: 'A' })
  assert.equal(o.blocked.length, 6)
})

test('each mandatory course can be dropped on its own', () => {
  const options = relaxations({ ...DEFAULT_FORM, credit: '12-15', must: ['ALGO', 'DB'] }, sections)
  assert.deepEqual(options.map((option) => option.form.must), [['DB'], ['ALGO']])
})
