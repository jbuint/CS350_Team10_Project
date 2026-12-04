// Run: node --test src/features/timetable/applyPlan.test.js
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applySections, planChanges, withoutCourses } from './applyPlan.js'

const t = (day, start, end) => ({ day, start, end })
const ds = { code: 'CS.20006', name: '데이타구조', category: '전필', credits: 3, section: 'A', times: [t(0, 600, 675)] }
const net = { code: 'CS.30401', name: '전산망 개론', category: '전선', credits: 3, section: 'B', times: [t(1, 780, 855)] }
const planned = [
  { id: 'p1', code: 'CS20006', title: '데이타구조', category: '전공필수', credits: 3, grade: 'A0' },
  { id: 'p2', code: 'ME.30018', title: '열전달', category: '전공선택', credits: 3, grade: 'B+' },
  { id: 'p3', title: '인문사회 (과목 미정)', category: '인문사회', credits: 3, placeholder: true },
]

test('changes: added, kept, removed and moved courses', () => {
  const changes = planChanges(planned, [ds, net], [{ code: 'CS.30401' }])
  assert.deepEqual(changes.added.map((s) => s.code), ['CS.30401'])
  assert.deepEqual(changes.kept.map((s) => s.code), ['CS.20006'])
  assert.deepEqual(changes.removed.map((c) => c.id), ['p2', 'p3'])
  assert.deepEqual(changes.moved.map((s) => s.code), ['CS.30401'])
})

test('a placeholder is replaced by a new course of the same category', () => {
  const hss = { code: 'HSS.30039', name: '인터넷 커뮤니케이션', category: '인선', credits: 3, section: 'A', times: [t(1, 570, 645)] }
  const changes = planChanges(planned, [ds, hss])
  assert.deepEqual(changes.replaced.map(({ from, to }) => [from.id, to.code]), [['p3', 'HSS.30039']])
  assert.deepEqual(changes.added, [])
  assert.deepEqual(changes.removed.map((c) => c.id), ['p2'])
})

test('applying keeps the id and expected grade of planned courses', () => {
  const ids = ['n1']
  const courses = applySections(planned, [ds, net], () => ids.shift())
  assert.deepEqual(courses[0], {
    id: 'p1', code: 'CS.20006', title: '데이타구조', category: '전공필수', credits: 3, section: 'A', grade: 'A0',
  })
  assert.deepEqual(courses[1], {
    id: 'n1', code: 'CS.30401', title: '전산망 개론', category: '전공선택', credits: 3, section: 'B', grade: '',
  })
})

test('applied courses leave the other terms of the plan', () => {
  const other = [{ id: 'o1', code: 'CS.30401' }, { id: 'o2', code: 'MAS.10001' }, { id: 'o3', placeholder: true }]
  assert.deepEqual(withoutCourses(other, [ds, net]).map((c) => c.id), ['o2', 'o3'])
})
