import assert from 'node:assert/strict'
import { test } from 'node:test'
import { recommend } from './recommend.js'

const row = (code) => ({ 과목번호: code, 과목명: code, 구분: '전공선택', 학점: 3, 비고: '개설 2025~2026' })
const data = { 기계: [row('ME.10001')], 전산: [row('CS.10002'), row('CS.10003')] }
const needs = [{ category: '전공선택', missing: 9 }]

test('an explicitly included course still obeys the credit ceiling', () => {
  const result = recommend({ data, needs, include: ['CS.10002'], credits: { max: 4 }, plannedCredits: 3 })
  assert.equal(result.status, 'empty')
  assert.deepEqual(result.recommendedCodes, [])
})

test('required courses precede interests, and ordinary electives prioritize the interest department', () => {
  const result = recommend({ data, needs, requiredCodes: ['ME.10001'], interest: '전산' })
  assert.deepEqual(result.recommendedCodes, ['ME.10001', 'CS.10002', 'CS.10003'])
  const filtered = recommend({ data, needs, interest: '전산', credits: { max: 3 } })
  assert.deepEqual(filtered.recommendedCodes, ['CS.10002'])
})

test('historical regular term records do not establish summer or winter offerings', () => {
  assert.deepEqual(recommend({ data, needs, targetTerm: 'summer' }).recommendedCodes, [])
})
