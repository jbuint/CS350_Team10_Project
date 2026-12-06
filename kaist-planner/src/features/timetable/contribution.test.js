import assert from 'node:assert/strict'
import { test } from 'node:test'
import { contribution } from './contribution.js'

test('a timetable counts toward the same bulletin rules as the requirements panel', () => {
  const graduation = { admissionYear: 2023, special: false, tracks: [{ id: 'primary-major.id' }] }
  const history = [{ id: '2024-spring', year: 2024, term: 'spring', courses: [
    { id: 'a', code: 'ID.20012', title: '기초 디자인', credits: 3, category: '전공필수', department: '산업디자인학과', grade: 'A0' },
  ] }]
  const sections = [{ code: 'ID.20013', name: '제품 디자인', credits: 3, category: '전공필수', department: '산업디자인학과', section: 'A', times: [] }]
  const result = contribution(sections, { history, semesters: [], graduation })
  assert.equal(result.total, 3)
  assert.deepEqual(result.categories.map((item) => [item.name, item.filled, item.left]), [['산업디자인학과 전공필수', 3, 9]])
})
