import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isAcademicProfile } from '../../../shared/academicProfile.js'
import { findCatalogCourse } from '../../lib/courseCodes.js'
import { academicRequirements, DEMO_ACADEMIC_PROFILE } from './academicRequirements.js'
import { initialPlanner, makeTerm, refreshDemoCourses } from './plannerData.js'
import { graduationProgress } from './plannerMath.js'
import { recommendationsForTerm } from '../recommend/recommendStore.js'
import { recommend, validate } from '../timetable/timetable.js'
import { selectOffering } from '../../data/offerings.js'

test('cohort and additional-major rules choose different thresholds and enforce profile validity', () => {
  const category = (rules, name) => rules.categories.find((row) => row.name === name)?.required
  const profile = { admissionYear: 2022, major: '전산학부', track: 'minor', secondaryMajor: '기계공학과' }
  assert.ok(isAcademicProfile(profile))
  assert.equal(isAcademicProfile({ ...profile, secondaryMajor: profile.major }), false)
  assert.equal(academicRequirements(profile).total, 136)
  assert.equal(category(academicRequirements(profile), '부전공 · 기계공학과'), 21)
  assert.equal(category(academicRequirements(profile), '교양 활동'), 8)
  const double = academicRequirements(DEMO_ACADEMIC_PROFILE)
  assert.equal(double.total, 138)
  assert.equal(category(double, '복수전공 · 전산학부'), 40)
  assert.equal(category(double, '교양 활동'), 4)
  assert.equal(category(double, '인문사회'), 12)
  assert.equal(category(double, '기초선택'), 3)
  assert.equal(academicRequirements({ ...profile, major: '산업디자인학과' }).total, 136)
  assert.ok(academicRequirements({ ...profile, major: '산업디자인학과' }).notes.some((note) => note.includes('공통 기준')))
})

test('graduation estimates count canonical codes once and only attribute major credits to the correct department', () => {
  const rules = academicRequirements(DEMO_ACADEMIC_PROFILE)
  const completed = [
    { code: 'MAS101', title: '미적분학 I', category: '기초필수', credits: 3, grade: 'AP' },
    { code: 'CS206', title: '데이터구조', category: '전공필수', credits: 3, grade: 'B+' },
    { code: 'ME200', title: '기계기초실습', category: '전공필수', credits: 3, grade: 'B+' },
  ]
  const planned = [
    { ...completed[1], code: 'CS.20006', grade: '' },
    { code: 'ME.30040', title: '공학설계', category: '전공필수', credits: 3, grade: '' },
    { code: 'CS.30300', title: '운영체제 및 실험', category: '전공필수', credits: 4, grade: 'F' },
  ]
  const progress = graduationProgress([makeTerm(2024, 'spring', completed)], [makeTerm(2026, 'fall', planned)], rules)
  const main = progress.categories.find(({ name }) => name === '전공필수')
  assert.deepEqual([main.done, main.expected], [3, 3])
  assert.equal(progress.categories.find(({ name }) => name === '복수전공 · 전산학부').done, 3)
  assert.equal(progress.earnedCredits, 9)
  assert.equal(progress.plannedCredits, 3)
  assert.equal(progress.unearned, 129)
  assert.equal(progress.afterPlan, 126)
})

test('every concrete demo course has the catalog title and category', () => {
  const demo = initialPlanner(true)
  const terms = [...demo.history, ...demo.plans.flatMap((plan) => plan.semesters)]
  for (const course of terms.flatMap((term) => term.courses).filter((course) => !course.placeholder)) {
    const row = findCatalogCourse(course.code)
    assert.ok(row, course.code)
    assert.equal(course.title, row.title)
    assert.equal(course.category, row.category)
  }
})

test('demo migration remaps the mismatched fixture and preserves real courses and grades', () => {
  const demo = initialPlanner(true)
  const history = demo.history
  const plan = demo.plans[0]
  const real = { id: 'real', code: 'ME.30003', title: '기계공학실험', category: '전공필수', credits: 3, grade: 'A0' }
  const oldDemo = { ...real, id: 'example', title: '기계진동', demo: true, grade: 'B0' }
  plan.semesters[0] = makeTerm(2026, 'fall', [real, oldDemo])
  const result = refreshDemoCourses(demo)
  assert.equal(result.history, history)
  assert.deepEqual(result.plans[0].semesters[0].courses[0], real)
  assert.deepEqual(result.plans[0].semesters[0].courses.slice(1).map(({ code, grade }) => [code, grade]), [['ME.30051', 'B0']])
})

test('course and timetable recommendations use only the selected semester dataset', () => {
  const snapshot = initialPlanner(true)
  const target = makeTerm(2027, 'fall')
  const present = makeTerm(2026, 'fall')
  const rows = ['CS.20006', 'CS.30300', 'CS.30600', 'CS.30703', 'CS.30704'].map((code, day) => {
    const course = findCatalogCourse(code)
    return { code, name: course.title, department: course.department, category: course.category, credits: 3,
      section: 'A', times: [{ day, start: 600, end: 690 }] }
  })
  const offering = selectOffering(target, present, { '2026-fall': rows, '2026-spring': [{ code: 'CS.30301' }] })
  const { result } = recommendationsForTerm(snapshot, 'plan-a', target, academicRequirements(DEMO_ACADEMIC_PROFILE), {}, null, offering, true)
  assert.deepEqual(new Set(result.recommendedCodes), new Set(rows.map((section) => section.code)))
  const options = { minCredits: 15, maxCredits: 18 }
  const suggested = recommend(offering.sections, options)
  assert.equal(suggested.status, 'ok')
  for (const entry of suggested.timetables) assert.deepEqual(validate(entry.sections, offering.sections, options), [])
})
