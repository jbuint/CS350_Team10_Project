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

export function normalizeCourseCode(value) {
  return String(value ?? '').trim().toUpperCase().replace(/\s+/g, '')
}

export function normalizeGrade(value) {
  if (value == null || String(value).trim() === '') return null
  const grade = String(value).trim().toUpperCase().replace(/O/g, '0')
  if (['S', 'U', 'S/U', 'P', 'NP', 'W', 'I', 'NR', 'R'].includes(grade)) return grade
  return Object.hasOwn(GRADE_POINTS, grade) ? grade : undefined
}

function isRetake(value) {
  return ['Y', 'YES', 'TRUE', '재수강'].includes(String(value ?? '').trim().toUpperCase())
}

function attemptOrder(row) {
  const term = String(row.term ?? '')
  const year = Number(term.match(/(?:19|20)\d{2}/)?.[0] || 0)
  const season = /봄|spring/i.test(term) ? 1 : /여름|summer/i.test(term) ? 2 : /가을|fall/i.test(term) ? 3 : /겨울|winter/i.test(term) ? 4 : 0
  return year * 10 + season
}

function shouldIgnoreAttempt(row, repeatedCourse) {
  const grade = normalizeGrade(row.grade)
  // W/I do not replace an earlier grade. NR is unrecorded; R marks an old
  // undergraduate attempt that has been replaced by its retake.
  // P is not eligible for retake.
  return ['W', 'I', 'NR', 'R'].includes(grade) || (grade === 'P' && (isRetake(row.retake) || repeatedCourse))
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

  const effectiveRows = [...ungrouped]
  const decisions = []

  for (const [courseCode, attempts] of groups) {
    const ordered = [...attempts].sort((a, b) => attemptOrder(a) - attemptOrder(b) || (a.sourceRow || 0) - (b.sourceRow || 0))
    const ignoredAttempts = ordered.filter((row) => shouldIgnoreAttempt(row, ordered.length > 1))
    const valid = ordered.filter((row) => !shouldIgnoreAttempt(row, ordered.length > 1))
    if (!valid.length) {
      decisions.push({ courseCode, process: ordered[0]?.courseProcess || 'unknown', selectedGrade: null, attemptCount: ordered.length, status: 'no-final-grade', message: '성적 미입력 I, 취소된 W, NR, 재수강으로 대체된 이전 성적 R, 재수강 인정 불가 P는 GPA 시도로 반영하지 않았습니다.' })
      continue
    }

    const process = valid.find((row) => row.courseProcess)?.courseProcess || 'unknown'
    const hasRetake = valid.length > 1 || valid.some((row) => isRetake(row.retake))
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
  let qualityPoints = 0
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
    qualityPoints += GRADE_POINTS[grade] * credit
    countedCredits += credit
  }

  return {
    gpa: countedCredits ? qualityPoints / countedCredits : null,
    qualityPoints,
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

const CREDIT_UNITS = 1000

function assignGradePair(pending, lowerGrade, upperGrade, requiredQualityPoints) {
  const lowerPoints = GRADE_POINTS[lowerGrade]
  const upperPoints = GRADE_POINTS[upperGrade]
  const totalCredits = pending.reduce((sum, row) => sum + Number(row.credit), 0)
  const neededUpperCredits = (requiredQualityPoints - lowerPoints * totalCredits) / (upperPoints - lowerPoints)
  if (neededUpperCredits <= 0) return pending.map((row) => ({ ...row, grade: lowerGrade }))
  if (neededUpperCredits > totalCredits + 1e-9) return null

  const requiredUnits = Math.max(0, Math.ceil(neededUpperCredits * CREDIT_UNITS - 1e-8))
  let reachable = new Map([[0, []]])
  for (const [index, row] of pending.entries()) {
    const creditUnits = Math.max(0, Math.round(Number(row.credit) * CREDIT_UNITS))
    for (const [sum, selected] of [...reachable.entries()]) {
      const next = sum + creditUnits
      const candidate = [...selected, index]
      const existing = reachable.get(next)
      if (!existing || candidate.length < existing.length) reachable.set(next, candidate)
    }
  }

  for (const [units, selected] of [...reachable.entries()]
    .filter(([sum]) => sum >= requiredUnits)
    .sort(([leftUnits, leftSelected], [rightUnits, rightSelected]) => leftSelected.length - rightSelected.length || leftUnits - rightUnits)) {
    const selectedSet = new Set(selected)
    const assigned = pending.map((row, index) => ({ ...row, grade: selectedSet.has(index) ? upperGrade : lowerGrade }))
    const qualityPoints = assigned.reduce((sum, row) => sum + GRADE_POINTS[row.grade] * Number(row.credit), 0)
    if (qualityPoints + 1e-8 >= requiredQualityPoints) return assigned
  }
  return null
}

function summarizeCombo(rows, gradeRows, targetGpa, preset) {
  const countedCredits = gradeRows.reduce((sum, row) => sum + Number(row.credit), 0)
  const gradeCounts = new Map()
  for (const row of gradeRows) gradeCounts.set(row.grade, (gradeCounts.get(row.grade) || 0) + 1)
  const result = calculateGpa([...rows, ...gradeRows])
  return {
    id: preset,
    preset,
    targetGpa,
    projectedGpa: result.gpa,
    countedCredits,
    assignments: gradeRows.map(({ id, courseName, courseCode, credit, grade }) => ({ id, courseName, courseCode, credit, grade })),
    distribution: [...gradeCounts.entries()]
      .sort(([left], [right]) => GRADE_POINTS[right] - GRADE_POINTS[left])
      .map(([grade, count]) => ({ grade, count })),
  }
}

/** Build credit-weighted letter-grade suggestions for courses without grades. */
export function suggestGradeCombinations({ earnedRows, plannedRows = [], targetGpa, scaleMax = 4.3 }) {
  const result = calculateTarget({ earnedRows, plannedRows, targetGpa, scaleMax })
  const isPending = (row) => row.counted !== false && Number(row.credit) > 0 && normalizeGrade(row.grade) == null
  const pending = plannedRows.filter(isPending)
  if (result.status === 'impossible') return { ...result, scenarios: [] }
  if (!['achievable', 'minimum-enough'].includes(result.status) || !pending.length) return { ...result, scenarios: [] }

  const knownRows = [...earnedRows, ...plannedRows.filter((row) => !isPending(row))]
  const known = calculateGpa(knownRows)
  const denominator = known.countedCredits + pending.reduce((sum, row) => sum + Number(row.credit), 0)
  const requiredQualityPoints = Number(targetGpa) * denominator - known.qualityPoints
  const orderedGrades = Object.entries(GRADE_POINTS).sort(([, left], [, right]) => left - right)
  const needed = result.neededAverage
  const lower = [...orderedGrades].reverse().find(([, points]) => points < needed - 1e-9)?.[0]
  const upper = orderedGrades.find(([, points]) => points >= needed - 1e-9)?.[0]
  const scenarios = []

  if (result.status === 'minimum-enough') {
    scenarios.push(summarizeCombo(knownRows, pending.map((row) => ({ ...row, grade: 'D-' })), result.targetGpa, 'least-a-plus'))
  } else if (lower && upper && lower !== upper) {
    const assignments = assignGradePair(pending, lower, upper, requiredQualityPoints)
    if (assignments) scenarios.push(summarizeCombo(knownRows, assignments, result.targetGpa, 'least-a-plus'))
  } else if (upper) {
    scenarios.push(summarizeCombo(knownRows, pending.map((row) => ({ ...row, grade: upper })), result.targetGpa, 'least-a-plus'))
  }

  const uniformGrade = result.status === 'minimum-enough'
    ? 'D-'
    : orderedGrades.find(([, points]) => points >= needed - 1e-9)?.[0]
  if (uniformGrade) {
    scenarios.push(summarizeCombo(knownRows, pending.map((row) => ({ ...row, grade: uniformGrade })), result.targetGpa, 'balanced'))
  }

  const unique = new Map()
  for (const scenario of scenarios) {
    const signature = scenario.assignments.map((row) => row.grade).join('|')
    if (!unique.has(signature)) unique.set(signature, scenario)
  }
  return { ...result, scenarios: [...unique.values()] }
}

export function summarizeGrades(rows, { majorOnly = false } = {}) {
  const filtered = rows.filter((row) => !majorOnly || row.isMajor)
  return calculateGpa(filtered)
}
