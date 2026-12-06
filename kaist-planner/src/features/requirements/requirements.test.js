import { test } from 'node:test'
import assert from 'node:assert/strict'
import data from './rules.json' with { type: 'json' }
import {
  courseFacts, evaluate, profileProblems, recognitions, requirementsFor, trackLabel, unavailableTracks,
} from './requirements.js'

const course = (code, credits, category, extra = {}) => ({ code, title: code, credits, category, grade: 'A0', ...extra })
const term = (id, courses) => {
  const [year, semester] = id.split('-')
  return { id, year: Number(year), term: semester, courses }
}
const profile = (admissionYear, ...ids) => ({ admissionYear, tracks: ids.map((id) => ({ id })), special: false })
const rule = (categories, categoryPrefix, title) => categories
  .find((category) => category.title.startsWith(categoryPrefix)).rules.find((item) => item.title === title)

test('each admission year gets its own total credits', () => {
  const total = (year) => rule(requirementsFor(profile(year, 'primary-major.id'), data), '공통', '졸업 이수 학점').max
  assert.equal(total(2016), 136)
  assert.equal(total(2022), 136)
  assert.equal(total(2023), 138)
})

test('industrial design changes its required credits in 2025', () => {
  const required = (year) => rule(requirementsFor(profile(year, 'primary-major.id'), data), '주전공', '전공필수').max
  assert.equal(required(2023), 15)
  assert.equal(required(2025), 12)
})

test('a double major lowers the humanities requirement and adds its own category', () => {
  const categories = requirementsFor(profile(2023, 'primary-major.id', 'double-major.cs'), data)
  assert.equal(rule(categories, '교양', '인문사회선택').max, 12)
  assert.equal(rule(categories, '복수전공', '전공과목 합계').max, 40)
  assert.ok(!categories.some((category) => category.title.startsWith('주전공') && category.rules.some((item) => item.title === '연구')))
})

test('corrections from the bulletin are applied', () => {
  const categories = requirementsFor(profile(2023, 'primary-major.ae'), data)
  assert.equal(rule(categories, '주전공', '전공필수').max, 21)
  assert.equal(rule(categories, '주전공', '전공선택').max, 21)
})

test('course facts come from the category name and department', () => {
  const facts = courseFacts(course('CS.20004', 3, '전공필수', { department: '전산학부' }), new Map())
  assert.equal(facts.departmentCode, '9945')
  assert.equal(facts.categoryCode, '12')
  assert.equal(courseFacts(course('CS.30500', 3, '전선'), new Map([['CS', '9945']])).departmentCode, '9945')
})

test('completed and planned courses count toward the right rules', () => {
  const history = [term('2023-spring', [
    course('ID.20012', 3, '전공필수', { department: '산업디자인학과' }),
    course('CS.20004', 3, '전공필수', { department: '전산학부' }),
    course('HSS.10001', 3, '교양필수'),
  ])]
  const plan = [term('2026-fall', [course('ID.20013', 3, '전공필수', { department: '산업디자인학과', grade: '' })])]
  const categories = evaluate(profile(2023, 'primary-major.id', 'double-major.cs'), history, plan, data)
  const major = rule(categories, '주전공', '전공필수')
  assert.equal(major.done, 3)
  assert.equal(major.planned, 3)
  assert.equal(rule(categories, '복수전공', '전공필수').done, 3)
  assert.equal(rule(categories, '교양', '논술').done, 1)
  assert.equal(rule(categories, '공통', '졸업 이수 학점').done, 9)
})

test('failed courses and empty slots do not count', () => {
  const history = [term('2023-spring', [course('ID.20012', 3, '전공필수', { department: '산업디자인학과', grade: 'F' })])]
  const plan = [term('2026-fall', [{ id: 'slot', title: '전공선택 (과목 미정)', category: '전공선택', credits: 3, placeholder: true }])]
  const categories = evaluate(profile(2023, 'primary-major.id'), history, plan, data)
  assert.equal(rule(categories, '주전공', '전공필수').done, 0)
  assert.equal(rule(categories, '공통', '졸업 이수 학점').planned, 0)
})

test('a course in both semesters counts once', () => {
  const history = [term('2023-spring', [course('ID.20012', 3, '전공필수', { department: '산업디자인학과' })])]
  const plan = [term('2026-fall', [course('ID.20012', 3, '전공필수', { department: '산업디자인학과' })])]
  const major = rule(evaluate(profile(2023, 'primary-major.id'), history, plan, data), '주전공', '전공필수')
  assert.equal(major.done + major.planned, 3)
})

test('profile problems follow the track rules', () => {
  const tracks = data.tracks
  assert.deepEqual(profileProblems(profile(2023, 'primary-major.id', 'double-major.cs'), tracks), [])
  assert.ok(profileProblems(profile(2023, 'double-major.cs'), tracks).includes('주전공을 골라 주세요.'))
  assert.ok(profileProblems(profile(2023, 'primary-major.cs', 'double-major.cs'), tracks).some((text) => text.includes('복수전공')))
  assert.ok(profileProblems(profile(2023, 'primary-major.id', 'intensive-major.cs'), tracks).some((text) => text.includes('심화전공')))
  assert.ok(profileProblems(profile(2015, 'primary-major.id'), tracks).some((text) => text.includes('2016')))
})

test('every track has a readable label', () => {
  for (const track of data.tracks) assert.ok(!trackLabel(track).includes('.'), track.id)
})

test('rules list the courses they counted, and cards get track labels', () => {
  const history = [term('2023-spring', [
    course('CS.20004', 3, '전공필수', { department: '전산학부' }),
    course('ME.20004', 3, '전공필수', { department: '기계공학과' }),
  ])]
  const categories = evaluate(profile(2023, 'primary-major.me', 'double-major.cs'), history, [], data)
  assert.deepEqual(rule(categories, '복수전공', '전공필수').courses, ['2023-spring:CS.20004'])
  const labels = recognitions(categories)
  assert.deepEqual(labels.get('2023-spring:CS.20004'), ['전산학부 복수전공 전공필수'])
  assert.ok(!labels.has('2023-spring:ME.20004') || labels.get('2023-spring:ME.20004').every((text) => text.startsWith('기계공학과')))
})

test('tracks without rules for the year are reported', () => {
  assert.deepEqual(unavailableTracks(profile(2023, 'primary-major.me', 'double-major.cs'), data), [])
  assert.equal(unavailableTracks(profile(2023, 'primary-major.me', 'minor.unknown'), data).length, 1)
})

test('an intensive major replaces the primary major category', () => {
  const categories = requirementsFor(profile(2023, 'primary-major.cs', 'intensive-major.cs'), data)
  assert.ok(!categories.some((category) => category.title === '주전공 (전산학부)'))
  assert.equal(rule(categories, '주전공 + 심화전공', '전공선택').max, 42)
  const nqe = { admissionYear: 2023, special: false, tracks: [
    { id: 'primary-major.nqe', settings: { requirementVersion: 'revised' } }, { id: 'intensive-major.nqe' },
  ] }
  assert.ok(requirementsFor(nqe, data).some((category) => category.title.startsWith('주전공 + 심화전공')))
})

test('a course counts toward one rule per category, and retakes count once', () => {
  const history = [
    term('2023-spring', [course('PH.10051', 1, '기초필수'), course('CS.20004', 3, '전공필수', { department: '전산학부', grade: 'R' })]),
    term('2023-fall', [course('MAS.10009', 3, '기초선택'), course('CS.20004', 3, '전공필수', { department: '전산학부' })]),
    term('2024-spring', [course('CS.20004', 3, '전공필수', { department: '전산학부', grade: 'A0' })]),
  ]
  const categories = evaluate(profile(2023, 'primary-major.id', 'double-major.cs'), history, [], data)
  assert.ok(!rule(categories, '기초', '기초선택').courses.some((key) => key.endsWith('PH.10051')))
  assert.deepEqual(rule(categories, '복수전공', '전공필수').courses, ['2024-spring:CS.20004'])
  assert.equal(rule(categories, '공통', '졸업 이수 학점').done, 7)
})

test('adding a scheduled major course increases total and major planned credits only once', () => {
  const graduationProfile = profile(2023, 'primary-major.cs')
  const history = [term('2023-spring', [course('CS200', 3, '전공필수')])]
  const plan = [term('2026-spring', [course('CS206', 3, '', { grade: null })]),
    term('2026-fall', [course('CS.20006', 3, '', { grade: null })])]
  const result = evaluate(graduationProfile, history, plan, data)
  const total = rule(result, '공통', '졸업 이수 학점')
  assert.equal(total.done, 3)
  assert.equal(total.planned, 3)
  const major = rule(result, '주전공', '전공필수')
  assert.equal(major.planned, 3)
  assert.ok(major.courses.includes('2026-spring:CS206'))
  assert.equal(rule(evaluate(graduationProfile, history, [], data), '공통', '졸업 이수 학점').planned, 0)
})

test('humanities electives keep their area from the transcript label', () => {
  assert.equal(courseFacts(course('HSS.20070', 3, '인선(예일)'), new Map()).categoryCode, '43')
  assert.equal(courseFacts(course('HSS.20159', 3, '인선(사일)'), new Map()).categoryCode, '40')
  assert.equal(courseFacts(course('HSS.20001', 3, '인선'), new Map()).categoryCode, 'ZS')
})

test('individual research counts every term it is taken', () => {
  const history = [
    term('2025-spring', [course('ID.91100', 1, '연구', { department: '산업디자인학과', grade: 'S' })]),
    term('2025-fall', [course('ID.91100', 1, '연구', { department: '산업디자인학과', grade: 'S' })]),
  ]
  assert.equal(rule(evaluate(profile(2023, 'primary-major.id'), history, [], data), '공통', '졸업 이수 학점').done, 2)
})

test('individual research taken in two terms adds both terms to the earned credits shown on the planner', async () => {
  const { completedCourses, graduationProgress } = await import('../planner/plannerMath.js')
  const history = [
    term('2025-spring', [course('ID.91100', 1, '연구', { grade: 'S' })]),
    term('2025-fall', [course('ID.91100', 1, '연구', { grade: 'S' }), course('CS.20004', 3, '전공필수', { grade: 'W' })]),
    term('2026-spring', [course('CS.20004', 3, '전공필수', { grade: 'B0' })]),
  ]
  assert.equal(completedCourses(history).length, 3)
  const progress = graduationProgress(history, [], { categories: [], requiredCourses: [], total: 138 })
  assert.equal(progress.earnedCredits, 5)
})

test('a total rule reports what each of its slots took, with the research slot capped at 4 credits', () => {
  const history = [
    term('2025-spring', [course('ID.91100', 1, '연구', { department: '산업디자인학과', grade: 'S' })]),
    term('2025-fall', [course('ID.91100', 1, '연구', { department: '산업디자인학과', grade: 'S' })]),
    term('2026-spring', [course('URP.91100', 3, '연구', { grade: 'S' }), course('CS.20004', 3, '전공필수', { department: '전산학부' })]),
  ]
  const total = rule(evaluate(profile(2023, 'primary-major.id', 'double-major.cs'), history, [], data), '복수전공', '전공과목 합계')
  const research = total.slots.find((slot) => slot.name === '개별연구·URP')
  assert.equal(research.limit.credits, 4)
  assert.equal(research.done, 4)
  assert.deepEqual(research.children.map((child) => [child.name, child.done]), [['개별연구', 2], ['URP(A)', 3]])
  assert.equal(total.slots.find((slot) => slot.name === '전산학부 전공필수').done, 3)
  assert.equal(total.done, 7)
})

test('a course kept for one track stays out of the other, and an unused course only adds to the total', () => {
  const history = [term('2026-spring', [
    course('CS.20004', 3, '전공필수', { department: '전산학부' }),
    course('ID.20012', 3, '전공필수', { department: '산업디자인학과' }),
  ])]
  const graduation = profile(2023, 'primary-major.id', 'minor.cs')
  const minorTitle = evaluate(graduation, history, [], data).map((category) => category.title).find((title) => title.startsWith('부전공'))
  const minorDone = (usage) => evaluate(graduation, history, [], data, [], usage)
    .find((category) => category.title === minorTitle).rules.reduce((sum, item) => sum + item.done, 0)
  assert.ok(minorDone({}) > 0)
  assert.equal(minorDone({ '2026-spring:CS.20004': '주전공 (산업디자인학과)' }), 0)
  const unused = evaluate(profile(2023, 'primary-major.id'), history, [], data, [], { '2026-spring:ID.20012': 'none' })
  assert.equal(rule(unused, '주전공', '전공필수').done, 0)
  assert.equal(rule(unused, '공통', '졸업 이수 학점').done, 6)
})

test('a required lab named by the bulletin is listed until it is taken or planned', async () => {
  const { requiredMissing } = await import('./requirements.js')
  const history = [term('2023-spring', [course('CH.10001', 3, '기초필수')])]
  const graduation = profile(2023, 'primary-major.id')
  assert.ok(requiredMissing(evaluate(graduation, history, [], data)).includes('CH.10002'))
  const planned = [term('2027-spring', [course('CH.10002', 1, '기초필수', { grade: '' })])]
  assert.ok(!requiredMissing(evaluate(graduation, history, planned, data)).includes('CH.10002'))
})
