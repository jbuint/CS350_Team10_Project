import assert from 'node:assert/strict'
import { test } from 'node:test'
import { requirementNeeds } from './requirementNeeds.js'

const term = (id, courses) => {
  const [year, semester] = id.split('-')
  return { id, year: Number(year), term: semester, courses }
}
const taken = (code, credits, category) => ({ code, title: code, credits, category, grade: 'A0' })

test('a missing basic lab is asked for once, not again as missing basic credits', () => {
  const basics = [
    ['PH.10041', 3], ['PH.10042', 3], ['PH.10051', 1], ['BS.10020', 3], ['MAS.10001', 3], ['MAS.10002', 3],
    ['CH.10001', 3], ['CS.10001', 3],
  ]
  const history = [term('2023-spring', basics.map(([code, credits]) => taken(code, credits, '기초필수')))]
  const rows = [
    { code: 'CH.10002', title: '일반화학실험 I', category: '기초필수', department: '화학과', credits: 1 },
    { code: 'CS.10003', title: '인공지능 기초', category: '기초필수', department: '전산학부', credits: 3 },
  ]
  const target = { id: '2027-spring', year: 2027, term: 'spring', courses: [] }
  const needs = requirementNeeds({
    academicProfile: { admissionYear: 2023, major: '산업디자인학과', track: 'none' },
    history, semesters: [], target, rows,
  }).filter((need) => need.category === '기초필수')
  assert.deepEqual(needs.map((need) => need.codes), [['CH.10002']])
})
