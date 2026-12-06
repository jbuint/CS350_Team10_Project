import assert from 'node:assert/strict'
import { test } from 'node:test'
import { calculateGpa, calculateTarget } from './gpa.js'

const course = (courseCode, grade, term = '2026 봄') => ({
  courseCode, grade, term, credit: 3, courseProcess: '학사',
})

test('a current 4.00 does not guarantee a 3.50 target when 3 credits remain', () => {
  const result = calculateTarget({ earnedRows: [course('A', 'A0')], plannedRows: [course('B', '')], targetGpa: 3.50 })
  assert.equal(result.status, 'achievable')
  assert.equal(result.neededAverage, 3)
  assert.equal(result.projected, 4)
})

test('target analysis excludes P/F credits and counts an assessed retake once', () => {
  const result = calculateTarget({
    earnedRows: [course('A', 'B0')],
    plannedRows: [course('A', 'A+', '2026 가을'), course('B', 'P'), course('C', '')],
    targetGpa: 3.5,
  })
  assert.equal(result.remainingCredits, 3)
  assert.ok(Math.abs(result.projected - 3.7) < 1e-10)
  assert.ok(Math.abs(result.neededAverage - 3.3) < 1e-10)
})

test('target analysis distinguishes the impossible and minimum-passing cases', () => {
  const earnedRows = [course('A', 'A0')]
  const plannedRows = [course('B', '')]
  assert.equal(calculateTarget({ earnedRows, plannedRows, targetGpa: 4.3 }).status, 'impossible')
  assert.equal(calculateTarget({ earnedRows, plannedRows, targetGpa: 2.3 }).status, 'minimum-enough')
})

test('an undergraduate retake replaces the previous R-marked attempt', () => {
  const result = calculateGpa([
    { ...course('A', 'R', '2024 봄'), retake: 'R', sourceRow: 2 },
    { ...course('A', 'B+', '2025 봄'), retake: 'Y', sourceRow: 3 },
  ])

  assert.ok(Math.abs(result.gpa - 3.3) < 1e-10)
  assert.equal(result.countedCredits, 3)
  assert.deepEqual(result.retakeDecisions[0].ignoredRows, [{ row: 2, grade: 'R' }])
})
