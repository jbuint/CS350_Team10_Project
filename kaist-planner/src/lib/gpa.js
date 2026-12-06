import { courseKey } from './courseCodes.js'

export const GRADE_POINTS = {
  'A+': 4.3,
  'A0': 4.0,
  'A-': 3.7,
  'B+': 3.3,
  'B0': 3.0,
  'B-': 2.7,
  'C+': 2.3,
  'C0': 2.0,
  'C-': 1.7,
  'D+': 1.3,
  'D0': 1.0,
  'D-': 0.7,
  'F': 0,
}

export const normalizeCourseCode = courseKey
export const NON_GPA_GRADES = new Set(['AP', 'R', 'S', 'U', 'S/U', 'P', 'NP', 'NR', 'W', 'I'])

export function normalizeGrade(value) {
  const raw = String(value ?? '').normalize('NFKC').trim().toUpperCase().replace(/[−－]/g, '-').replace(/^\*|\*$/g, '')
  if (!raw) return null
  if (['기이수', '입학전기이수', 'AP(기이수)', '기이수(AP)'].includes(raw.replace(/\s/g, ''))) return 'AP'
  if (raw === '재수강') return 'R'
  const grade = raw.replace(/^([A-D])O?$/, '$10')
  return NON_GPA_GRADES.has(grade) || Object.hasOwn(GRADE_POINTS, grade) ? grade : undefined
}

export function isRetake(value) {
  return ['R', 'Y', 'YES', 'TRUE', '재수강'].includes(String(value ?? '').normalize('NFKC').trim().toUpperCase())
}

export function earnsCredit(value) {
  const grade = normalizeGrade(value)
  return ['AP', 'S', 'P'].includes(grade) || (Object.hasOwn(GRADE_POINTS, grade) && grade !== 'F')
}

function attemptOrder(row) {
  const term = String(row.term ?? '')
  const year = Number(term.match(/(?:19|20)\d{2}/)?.[0] || 0)
  const season = /봄|spring/i.test(term) ? 1 : /여름|summer/i.test(term) ? 2 : /가을|fall/i.test(term) ? 3 : /겨울|winter/i.test(term) ? 4 : 0
  return year * 10 + season
}

function shouldIgnoreAttempt(row, repeatedCourse) {
  const grade = normalizeGrade(row.grade)
  // W is a withdrawal and I is incomplete; neither is a final graded attempt.
  // P is not eligible for retake. NR is not recorded in the transcript.
  return [null, 'W', 'I', 'R', 'NR', 'S/U'].includes(grade) || (grade === 'P' && (isRetake(row.retake) || repeatedCourse))
}

/**
 * Collapse repeated attempts to one GPA row. Course identity and process are
 * enriched from data.json before this function is called.
 */
export function resolveRetakes(rows) {
  const groups = new Map()
  const ungrouped = []

  for (const row of rows) {
    const identity = normalizeCourseCode(row.canonicalCourseCode || row.courseCode)
    if (!identity) {
      ungrouped.push(row)
      continue
    }
    const group = groups.get(identity) || []
    group.push(row)
    groups.set(identity, group)
  }

  const effectiveRows = ungrouped.filter((row) => !shouldIgnoreAttempt(row, false))
  const decisions = []

  for (const [courseCode, attempts] of groups) {
    const ordered = [...attempts].sort((a, b) => attemptOrder(a) - attemptOrder(b) || (a.sourceRow || 0) - (b.sourceRow || 0))
    const priorPass = ordered.some((row) => earnsCredit(row.grade) && normalizeGrade(row.grade) !== 'P')
    const ignoredAttempts = ordered.filter((row) => shouldIgnoreAttempt(row, priorPass))
    const valid = ordered.filter((row) => !shouldIgnoreAttempt(row, priorPass))
    if (!valid.length) {
      decisions.push({ courseCode, process: ordered[0]?.courseProcess || 'unknown', selectedGrade: null, attemptCount: ordered.length, courseName: ordered[0]?.courseName, status: 'no-final-grade', message: '최종 성적이 확인된 수강 기록이 없습니다.' })
      continue
    }

    const process = valid.find((row) => row.courseProcess)?.courseProcess || 'unknown'
    const hasRetake = valid.length > 1 || ordered.some((row) => isRetake(row.retake) || normalizeGrade(row.grade) === 'R')
    let selected
    let effectiveGrade
    let rule

    if (!hasRetake) {
      selected = valid[0]
      effectiveGrade = normalizeGrade(selected.grade)
      rule = 'single-attempt'
    } else if (process === '학사') {
      selected = valid[valid.length - 1]
      effectiveGrade = normalizeGrade(selected.grade)
      if (Object.hasOwn(GRADE_POINTS, effectiveGrade) && GRADE_POINTS[effectiveGrade] > GRADE_POINTS['A-']) {
        effectiveGrade = 'A-'
      }
      rule = 'bachelor-latest-attempt'
    } else if (process === '대학원') {
      const ranked = valid.map((row, index) => {
        const grade = normalizeGrade(row.grade)
        const isRetakeAttempt = index > 0 || isRetake(row.retake)
        const cappedGrade = isRetakeAttempt && Object.hasOwn(GRADE_POINTS, grade) && GRADE_POINTS[grade] > GRADE_POINTS['A-'] ? 'A-' : grade
        return { row, grade: cappedGrade, score: Object.hasOwn(GRADE_POINTS, cappedGrade) ? GRADE_POINTS[cappedGrade] : null }
      })
      const scored = ranked.filter((attempt) => attempt.score != null)
      const best = scored.length
        ? scored.reduce((current, candidate) => candidate.score > current.score ? candidate : current)
        : ranked[ranked.length - 1]
      selected = best.row
      effectiveGrade = best.grade
      rule = 'graduate-best-grade'
    } else {
      // If a repeat course is absent from the catalog, count it once, use the
      // latest row provisionally, and expose the uncertainty.
      selected = valid[valid.length - 1]
      effectiveGrade = normalizeGrade(selected.grade)
      rule = 'unknown-process-latest-provisional'
    }

    const repeated = { ...selected, grade: effectiveGrade }
    effectiveRows.push(repeated)
    if (hasRetake || ignoredAttempts.length) {
      decisions.push({
        courseCode,
        courseName: selected.courseName,
        process,
        attemptCount: ordered.length,
        selectedGrade: effectiveGrade ?? null,
        selectedTerm: selected.term,
        rule,
        ignoredRows: ignoredAttempts.map((row) => ({ row: row.sourceRow, grade: normalizeGrade(row.grade) })),
        ...(process === 'unknown' ? { message: 'data.json에서 과정을 찾지 못해 최신 성적을 임시 반영했습니다.' } : {}),
      })
    }
  }

  return { rows: effectiveRows, decisions }
}

export function calculateGpa(rows) {
  const { rows: effectiveRows, decisions } = resolveRetakes(rows)
  let weightedTenths = 0
  let countedCredits = 0
  let excludedCredits = 0

  for (const row of effectiveRows) {
    const credit = Number(row.credit)
    const grade = normalizeGrade(row.grade)
    if (!Number.isFinite(credit) || credit < 0) {
      throw new Error(`학점 값 확인 필요: ${row.courseName || row.courseCode || '알 수 없는 과목'}`)
    }
    if (grade === undefined) {
      throw new Error(`성적 값 확인 필요: ${row.courseName || row.courseCode || '알 수 없는 과목'}`)
    }
    if (row.counted === false || grade == null || !Object.hasOwn(GRADE_POINTS, grade)) {
      excludedCredits += credit
      continue
    }
    weightedTenths += Math.round(GRADE_POINTS[grade] * 10) * credit
    countedCredits += credit
  }

  return {
    gpa: countedCredits ? weightedTenths / (10 * countedCredits) : null,
    qualityPoints: weightedTenths / 10,
    countedCredits,
    excludedCredits,
    retakeDecisions: decisions,
  }
}

export function calculateTarget({ earnedRows, plannedRows = [], targetGpa, scaleMax = 4.3 }) {
  const target = Number(targetGpa)
  if (String(targetGpa).trim() === '' || !Number.isFinite(target) || target < 0 || target > scaleMax) {
    return { status: 'invalid', message: `목표 평점은 0.00부터 ${scaleMax.toFixed(2)}까지 입력해 주세요.` }
  }

  const isPending = (row) => row.counted !== false && Number(row.credit) > 0 && normalizeGrade(row.grade) == null
  const pending = plannedRows.filter(isPending)
  const known = calculateGpa([...earnedRows, ...plannedRows.filter((row) => !isPending(row))])
  const remainingCredits = pending.reduce((sum, row) => sum + Number(row.credit), 0)
  const current = known.gpa
  const projected = known.gpa
  const denominator = known.countedCredits + remainingCredits

  if (!denominator) return { status: 'no-data', current, projected, targetGpa: target, remainingCredits }
  if (remainingCredits === 0) {
    return {
      status: current >= target ? 'already-met' : 'impossible', current, projected,
      neededAverage: null, maxPossible: current, targetGpa: target, remainingCredits,
    }
  }

  const identity = (row) => normalizeCourseCode(row.canonicalCourseCode || row.courseCode)
  const knownCodes = new Set([...earnedRows, ...plannedRows.filter((row) => !isPending(row))].map(identity).filter(Boolean))
  const pendingCodes = pending.map(identity).filter(Boolean)
  if (pending.some((row) => isRetake(row.retake)) || pendingCodes.some((code) => knownCodes.has(code))
      || new Set(pendingCodes).size !== pendingCodes.length) {
    return { status: 'retake-pending', current, projected, targetGpa: target, remainingCredits }
  }

  const neededAverage = (target * denominator - known.qualityPoints) / remainingCredits
  const maxPossible = (known.qualityPoints + scaleMax * remainingCredits) / denominator
  let status = 'achievable'
  if (neededAverage > scaleMax + 1e-10) status = 'impossible'
  else if (neededAverage <= GRADE_POINTS['D-'] + 1e-10) status = 'minimum-enough'

  return { status, current, projected, neededAverage, maxPossible, targetGpa: target, remainingCredits }
}

export function summarizeGrades(rows, { majorOnly = false } = {}) {
  const filtered = rows.filter((row) => !majorOnly || row.isMajor)
  return calculateGpa(filtered)
}
