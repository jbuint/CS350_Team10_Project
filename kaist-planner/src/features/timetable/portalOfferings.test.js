import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import generated from '../../data/offerings.json' with { type: 'json' }
import { selectOffering } from '../../data/offerings.js'
import { prepareOfferings, parseMeetingTimes } from '../../../scripts/portalOfferings.js'
import { isPlannerState } from '../../../shared/plannerState.js'
import { mergePlannerChanges } from '../../../shared/plannerMerge.js'
import { recommend, validate } from './timetable.js'
import { applyTimetable } from './plannerStorage.js'
import { makeTerm } from '../planner/plannerData.js'

const actual = { year: 2026, term: 'fall' }
const expected = { year: 2027, term: 'fall' }

test('the uploaded portal file builds the same index used by both recommendation screens', () => {
  const source = JSON.parse(readFileSync(new URL('../../data/data.json', import.meta.url), 'utf8').replace(/^\uFEFF/u, ''))
  const snapshot = prepareOfferings(source)
  assert.deepEqual(generated.terms, Object.keys(snapshot))
  for (const [term, rows] of Object.entries(snapshot)) {
    const file = new URL(`../../../public/course-offerings/${term}.json`, import.meta.url)
    assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), rows)
  }
})

test('portal rows keep all meetings and use the current code and credit count', () => {
  const parsed = prepareOfferings({ dsSles205: [
    { syy: '2026', smtDivNm: '가을학기', subjtCrseDivNm: '학사과정', subjtCd: 'CS.30401',
      subjtNo: 'CS341', subjtNm: '전산망 개론', corseDvclsNo: '  ', cdt: 4,
      lctreTm: '화 13:00~14:30\n목 13:00~14:30\n목 19:00~22:00' },
    { syy: '2026', smtDivNm: '가을학기', subjtCrseDivNm: '학사과정', subjtCd: 'PH.10051',
      subjtNm: '일반물리학실험Ⅰ', corseDvclsNo: 'A ', cdt: 1, lctreTm: '토 21:00~23:30' },
  ] })['2026-fall']
  assert.equal(parsed[0].section, '단일')
  assert.equal(parsed[0].credits, 4)
  assert.deepEqual(parsed[0].times, [{ day: 1, start: 780, end: 870 },
    { day: 3, start: 780, end: 870 }, { day: 3, start: 1140, end: 1320 }])
  assert.equal(parsed[1].section, 'A')
  assert.deepEqual(parsed[1].times, [{ day: 5, start: 1260, end: 1410 }])
})

test('all lines must be parseable, and overnight, blank and invalid minute values are rejected', () => {
  assert.deepEqual(parseMeetingTimes('토 19:30~21:00\r\n 일 21:00~23:30'), [
    { day: 5, start: 1170, end: 1260 }, { day: 6, start: 1260, end: 1410 },
  ])
  for (const value of ['', '월 13:00~12:00', '월 09:60~11:00', '수 09:00~10:00\n시간 미정']) {
    assert.equal(parseMeetingTimes(value), null)
  }
})

test('future estimates use the immediately previous year for that semester only', () => {
  const terms = { '2026-fall': [{ code: 'CS.30401', section: 'A' }] }
  assert.equal(selectOffering(actual, actual, terms).kind, 'actual')
  const forecast = selectOffering(expected, actual, terms)
  assert.equal(forecast.kind, 'projected')
  assert.deepEqual(forecast.source, actual)
  assert.equal(selectOffering({ year: 2027, term: 'spring' }, actual, terms).kind, 'missing')
  assert.equal(selectOffering({ year: 2028, term: 'fall' }, actual, terms).kind, 'missing')
  assert.equal(selectOffering(actual, actual, { '2025-fall': [forecast.sections[0]] }).kind, 'missing')
  assert.equal(selectOffering(expected, actual, { '2027-fall': forecast.sections }).kind, 'actual')
})

const night = { code: 'CS.30002', name: '과목 A', credits: 3, category: '전공선택', section: 'A',
  times: parseMeetingTimes('화 11:00~12:30\n토 21:00~23:30') }
const clashing = { ...night, code: 'CS.30003', name: '과목 B', times: parseMeetingTimes('토 22:00~23:00') }
const alternative = { ...clashing, section: 'B', times: parseMeetingTimes('토 19:00~21:00') }
const source = { ...actual, kind: 'projected' }
const offering = [night, clashing, alternative]
const options = { mandatory: [night.code, clashing.code], minCredits: 6, maxCredits: 6 }
const target = { ...expected, planId: 'test-plan' }
const state = { version: 1, activePlanId: target.planId, history: [], historySource: 'empty', english: null,
  plans: [{ id: target.planId, name: '테스트', semesters: [makeTerm(target.year, target.term)] }] }

test('Saturday evening overlaps are disallowed at both recommendation and application', () => {
  assert.equal(recommend([night, clashing], options).status, 'none')
  const result = recommend(offering, options)
  assert.equal(result.status, 'ok')
  assert.ok(result.timetables.every((item) => item.sections.includes(alternative)))
  assert.ok(validate([night, clashing], offering, options).some((reason) => reason.includes('겹침')))
  const settings = { previewed: [], offering, options, source }
  assert.equal(applyTimetable(state, target, [night, clashing], settings).status, 'invalid')
  const applied = applyTimetable(state, target, [night, alternative], settings)
  assert.equal(applied.status, 'saved')
  assert.ok(isPlannerState(applied.data))
  assert.deepEqual(applied.data.plans[0].semesters[0].courses[0].offeringSource, source)
  assert.deepEqual(applied.data.plans[0].semesters[0].courses[0].meetings, night.times)
})

test('two otherwise-valid tab edits cannot merge into an overlapping timetable', () => {
  const check = { previewed: [], offering, options: { maxCredits: 20 }, source }
  const local = applyTimetable(state, target, [night], check).data
  const remote = applyTimetable(state, target, [clashing], check).data
  const rawCollision = structuredClone(local)
  rawCollision.plans[0].semesters[0].courses.push(remote.plans[0].semesters[0].courses[0])
  assert.equal(isPlannerState(rawCollision), false)
  const merged = mergePlannerChanges(state, local, remote, 'local')
  assert.ok(merged.conflicts.some((reason) => reason.includes('시간표가 겹침')))
  assert.ok(isPlannerState(merged.data))
  assert.deepEqual(merged.data.plans[0].semesters[0].courses.map((course) => course.code), [night.code])
})
