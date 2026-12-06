import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isPlannerState } from '../../../shared/plannerState.js'
import { changeManualHistory, manualCourse } from './manualHistory.js'
import { initialPlanner } from './plannerData.js'
import { calculateGpa } from './plannerMath.js'

test('manual grades can be created, updated and removed without duplicate current and legacy codes', () => {
  const empty = { ...initialPlanner(false), history: [], historySource: 'empty' }
  const fields = { code: 'CS206', title: '', category: '', term: 'spring', year: '2025', grade: 'A0', amount: '3', unit: 'credits' }
  const added = changeManualHistory(empty, manualCourse(fields)).data
  const reference = { courseId: 'CS.20006', semesterId: '2025-spring' }
  const next = manualCourse({ ...fields, code: 'CS.20006', grade: 'B0' })
  assert.equal(calculateGpa(added.history, []).current, 4)
  assert.equal(changeManualHistory(added, next).status, 'duplicate')
  const edited = changeManualHistory(added, next, reference).data
  assert.equal(calculateGpa(edited.history, []).current, 3)
  assert.ok(isPlannerState(edited))
  assert.deepEqual(changeManualHistory(edited, null, reference).data.history, [])
})
