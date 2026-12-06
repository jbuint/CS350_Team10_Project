import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isPlannerState } from '../../../shared/plannerState.js'
import { calculateGpa, completedCourses } from './plannerMath.js'
import { initialPlanner } from './plannerData.js'
import { parseTranscriptRows } from './transcript.js'

test('AP credits and retake markers survive import, with only the final attempt contributing to GPA', () => {
  const history = parseTranscriptRows([
    ['학년도-학기', '교과목', '과목명', '학점', '성적', '성적(P/NR표기전)', '재수강 여부'],
    ['기이수', 'MAS101', '미적분학 I', 3, 'S'],
    ['', 'PH141', '일반물리학 I', 3, 'AP'],
    ['2024-봄학기', 'CS206', '데이터구조', 3, 'R', 'C+'],
    ['2024-가을학기', 'CS.20006', '데이터구조', 3, 'A-*'],
    ['', 'MAE.20031', '고체역학', 3, 'B0'],
    ['2025-봄학기', 'ME.20031', '고체역학', 3, 'R'],
  ])

  assert.equal(history[0].term, 'prior')
  assert.deepEqual(history[0].courses.map((row) => row.grade), ['AP', 'AP'])
  assert.equal(history[1].courses[0].grade, 'R')
  assert.equal(history[2].courses[0].retake, 'R')
  assert.deepEqual(completedCourses(history).map((course) => course.code).sort(), ['CS.20006', 'MAS.10001', 'ME.20031', 'PH.10041'])
  const gpa = calculateGpa(history, [])
  assert.equal(gpa.currentCredits, 6)
  assert.equal(gpa.current.toFixed(2), '3.35')
  assert.equal(isPlannerState({ ...initialPlanner(false), history, historySource: 'xlsx' }), true)
})

test('a marked repeat without a final grade does not earn credit, and P does not use its pre-conversion letter', () => {
  const history = parseTranscriptRows([
    ['학년도', '학기', '과목번호', '과목명', '학점', '성적(P/NR 표기후)', '성적(P/NR표기전)', '재수강'],
    [2025, '봄', 'ME231', '고체역학', 3, '', '', 'R'],
    [2025, '봄', 'CS.20006', '데이터구조', 3, 'P', 'B0'],
  ])
  assert.deepEqual(completedCourses(history).map((course) => course.code), ['CS.20006'])
  assert.equal(calculateGpa(history, []).current, null)
})

test('the KAIST layout separates 교과목 and 교과목명, reads an undated AP subtotal, and skips R with no reported credits', () => {
  const history = parseTranscriptRows([
    ['학년도-학기', '교과목', '교과목명', '과목번호', '학점', '성적'],
    ['', '', '기이수 인정 학점', '', 6, ''],
    ['2024-봄학기', 'HSS.10008', '글쓰기의 기초', 'HSS008', 3, 'A0'],
    ['', 'MAS101', '미적분학 I', '', 3, 'AP'],
    ['', 'CS206', '데이타구조', '', '-', 'R'],
    ['2024-가을학기', 'CS.20006', '데이타구조', '', 3, 'B+*'],
  ])
  assert.equal(history[0].courses.find((course) => course.code === 'AP.RECOGNIZED-TOTAL').credits, 3)
  assert.equal(history[1].courses[0].title, '글쓰기의 기초')
  assert.equal(history[1].courses[1].credits, 0)
  assert.equal(history[1].courses[1].grade, 'R')
  assert.equal(completedCourses(history).reduce((credits, course) => credits + course.credits, 0), 12)
  assert.equal(calculateGpa(history, []).current.toFixed(2), '3.65')
})

test('an undated R row can arrive before the first term, and the final result can appear in that first term', () => {
  const history = parseTranscriptRows([
    ['학년도-학기', '교과목', '교과목명', '학점', '성적'],
    ['기이수 인정 학점', '', '', 3, ''],
    ['', 'CS206', '데이터구조', '', 'R'],
    ['2024-1학기', 'CS.20006', '데이터구조', 3, 'B0'],
  ])
  assert.equal(history[1].term, 'unassigned')
  assert.equal(history[1].courses[0].grade, 'R')
  assert.equal(calculateGpa(history, []).current, 3)
})
