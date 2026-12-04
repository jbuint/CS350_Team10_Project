// Run: node --test src/features/timetable/timetableForm.test.js
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_FORM, courseOptions, sectionOptions, toOptions } from './timetableForm.js'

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
  const o = toOptions({ ...DEFAULT_FORM, must: 'ALGO', exclude: 'DB', lock: 'ALGO|B', blocked: 'fri-pm', gap: '15' })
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
