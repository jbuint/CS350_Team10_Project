import assert from 'node:assert/strict'
import { test } from 'node:test'
import { initialPlanner, makeTerm } from '../src/features/planner/plannerData.js'
import { isPlannerState, MAX_PLANS } from './plannerState.js'
import { mergePlannerChanges } from './plannerMerge.js'

const course = { id: 'intro', code: 'CS206', title: '데이터구조', credits: 3, grade: 'B0', category: '전공필수' }
function fixture() {
  const base = initialPlanner(true)
  base.plans[0].semesters = [makeTerm(2026, 'fall', [course]), makeTerm(2027, 'spring'), makeTerm(2027, 'fall')]
  return [base, structuredClone(base), structuredClone(base)]
}

test('disjoint tab edits compose across the same course, another semester, and the profile', () => {
  const [base, local, remote] = fixture()
  local.plans[0].semesters[0].courses[0].grade = 'A+'
  remote.plans[0].semesters[0].courses[0].credits = 4
  remote.plans[0].semesters[1].courses.push({ ...course, code: 'CS.30000', id: 'algorithms' })
  remote.academicProfile = { admissionYear: 2023, major: '전산학부', track: 'advanced', secondaryMajor: null }
  const result = mergePlannerChanges(base, local, remote)
  assert.deepEqual(result.conflicts, [])
  assert.deepEqual(result.data.academicProfile, remote.academicProfile)
  assert.equal(result.data.plans[0].semesters[1].courses.length, 1)
  assert.equal(result.data.plans[0].semesters[0].courses[0].grade, 'A+')
  assert.equal(result.data.plans[0].semesters[0].courses[0].credits, 4)
})

test('choosing one conflicting grade preserves the independent edits from both tabs', () => {
  const [base, local, remote] = fixture()
  local.plans[0].semesters[0].courses[0].grade = 'A0'
  local.english = { test: 'TOEIC', score: 800 }
  remote.plans[0].semesters[0].courses[0].grade = 'A+'
  remote.plans[0].targetGpa = 3.5
  const result = mergePlannerChanges(base, local, remote, 'remote')
  assert.equal(result.conflicts.length, 1)
  assert.match(result.conflicts[0], /데이터구조.*성적/)
  assert.equal(result.data.plans[0].semesters[0].courses[0].grade, 'A+')
  assert.equal(result.data.english.score, 800)
  assert.equal(result.data.plans[0].targetGpa, 3.5)
})

test('concurrent moves, last-term deletions and fifth-plan creation remain valid', () => {
  const [base, local, remote] = fixture()
  local.plans[0].semesters[1].courses.push(local.plans[0].semesters[0].courses.pop())
  remote.plans[0].semesters[2].courses.push(remote.plans[0].semesters[0].courses.pop())
  const moved = mergePlannerChanges(base, local, remote, 'local')
  assert.equal(moved.conflicts.length, 1)
  assert.equal(moved.data.plans[0].semesters[1].courses[0].id, 'intro')
  assert.equal(moved.data.plans[0].semesters[2].courses.length, 0)

  const plan = (id, semesters = [makeTerm(2026, 'fall')]) => ({ id, name: id, semesters })
  base.plans = Array.from({ length: MAX_PLANS - 1 }, (_, index) => plan('plan-' + index, [makeTerm(2026, 'fall'), makeTerm(2027, 'spring')]))
  base.activePlanId = 'plan-0'
  const ours = structuredClone(base)
  const theirs = structuredClone(base)
  ours.plans[0].semesters.pop()
  theirs.plans[0].semesters.shift()
  ours.plans.push(plan('local-plan'))
  theirs.plans.push(plan('remote-plan'))
  const saved = mergePlannerChanges(base, ours, theirs, 'remote')
  assert.ok(saved.conflicts.some((reason) => reason.includes('마지막 학기')))
  assert.ok(saved.conflicts.some((reason) => reason.includes('5개')))
  assert.ok(isPlannerState(saved.data))
  assert.equal(saved.data.plans.length, 5)
  assert.equal(saved.data.plans[0].semesters[0].id, '2027-spring')
  assert.ok(saved.data.plans.some((entry) => entry.id === 'remote-plan'))
})
