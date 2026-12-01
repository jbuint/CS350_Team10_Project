// 실행: node --test src/lib/timetableForm.test.js
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_FORM, courseOptions, sectionOptions, toOptions } from './timetableForm.js'

const sections = [
  { code: 'ALGO', name: '알고리즘', section: 'A', times: [{ day: 0, start: 630, end: 720 }] },
  { code: 'ALGO', name: '알고리즘', section: 'B', times: [{ day: 1, start: 630, end: 720 }] },
  { code: 'DB', name: '데이터베이스', section: 'A', times: null },
]

test('기본 폼은 조건 없이 학점 범위만 넘김', () => {
  assert.deepEqual(toOptions(DEFAULT_FORM), {
    mandatory: [], excluded: [], locked: {}, blocked: [], gap: 0, minCredits: 15, maxCredits: 18,
  })
})

test('고른 값이 recommend 옵션으로 바뀜', () => {
  const o = toOptions({ ...DEFAULT_FORM, must: 'ALGO', exclude: 'DB', lock: 'ALGO|B', blocked: 'fri-pm', gap: '15' })
  assert.deepEqual(o.mandatory, ['ALGO'])
  assert.deepEqual(o.excluded, ['DB'])
  assert.deepEqual(o.locked, { ALGO: 'B' })
  assert.deepEqual(o.blocked, [{ day: 4, start: 780, end: 1080 }])
  assert.equal(o.gap, 15)
})

test('과목 선택지는 과목마다 한 줄', () => {
  assert.deepEqual(courseOptions(sections).map((c) => c.value), ['ALGO', 'DB'])
})

test('분반 고정 선택지에는 시간 모르는 분반이 없음', () => {
  assert.deepEqual(sectionOptions(sections).map((s) => s.label), ['알고리즘 A', '알고리즘 B'])
})
