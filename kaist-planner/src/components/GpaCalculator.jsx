import { useEffect, useMemo, useRef, useState } from 'react'
import { AlertCircle, ArrowDownToLine, FileSpreadsheet, Plus, Trash2, Upload } from 'lucide-react'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { calculateGpa, calculateTarget, normalizeCourseCode, normalizeGrade, suggestGradeCombinations, summarizeGrades } from '../lib/gpa'

const GRADE_OPTIONS = ['', ...Object.keys({ 'A+': 1, 'A0': 1, 'A-': 1, 'B+': 1, 'B0': 1, 'B-': 1, 'C+': 1, 'C0': 1, 'C-': 1, 'D+': 1, 'D0': 1, 'D-': 1, 'F': 1 }), 'S', 'U', 'P', 'I']
function isOfferedInSupportedYear(course, term) {
  const year = Number(String(term).match(/(?:19|20)\d{2}/)?.[0])
  if (!Number.isInteger(year) || year < 2014) return false
  const offeringText = String(course.비고 || '').match(/개설\s+([^;]+)/)?.[1]
  if (!offeringText) return false
  return offeringText.split(',').some((part) => {
    const range = part.trim().match(/^(\d{4})(?:\s*~\s*(\d{4}))?$/)
    if (!range) return false
    const start = Number(range[1])
    const end = Number(range[2] || range[1])
    return year >= start && year <= end
  })
}

function matchCatalogCourse(courseCatalog, currentCode, oldCode, term) {
  for (const code of [currentCode, oldCode]) {
    const matches = courseCatalog.get(normalizeCourseCode(code)) || []
    if (matches.length === 1) return isOfferedInSupportedYear(matches[0], term) ? matches[0] : null
    if (matches.length > 1) return null
  }
  return null
}

function normalizeDepartmentName(value) {
  return String(value ?? '').trim().replace(/\s+/g, '').replace(/(학과|학부|전공)$/u, '')
}

function belongsToMajor(course, major) {
  const majorDepartment = normalizeDepartmentName(major)
  const courseDepartment = normalizeDepartmentName(course.catalogDepartment)
  const majorCategory = /전공필수|전공선택|전필|전선|major/i.test(course.category || '')
  return Boolean(majorDepartment && courseDepartment && majorDepartment === courseDepartment && majorCategory)
}

function cellValue(row, header, ExcelJS) {
  const cell = row.getCell(header)
  if (cell.type === ExcelJS.ValueType.Formula) throw new Error(`${row.number}행에 수식 셀이 있습니다. 값을 확인한 뒤 다시 업로드해 주세요.`)
  return String(cell.text ?? cell.value ?? '').trim()
}

async function readGradeWorkbook(file) {
  const [{ default: ExcelJS }, { default: courseData }] = await Promise.all([
    import('exceljs'),
    import('../data/data.json'),
  ])
  const courseCatalog = new Map()
  for (const [department, courses] of Object.entries(courseData)) {
    if (department === '요약' || !Array.isArray(courses)) continue
    for (const course of courses) {
      for (const key of ['과목번호', '과거 과목번호', '전산코드']) {
        const alias = normalizeCourseCode(course[key])
        if (!alias) continue
        const matches = courseCatalog.get(alias) || []
        matches.push({ ...course, _catalogDepartment: department })
        courseCatalog.set(alias, matches)
      }
    }
  }
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.load(await file.arrayBuffer())
  const sheet = workbook.worksheets[0]
  if (!sheet || sheet.rowCount < 2) throw new Error('과목 데이터가 있는 시트를 찾지 못했습니다.')

  const headers = new Map()
  sheet.getRow(1).eachCell((cell, column) => headers.set(String(cell.text).trim(), column))
  const findHeader = (...names) => names.map((name) => headers.get(name)).find(Boolean)
  const columns = {
    term: findHeader('학년도-학기', '학기'),
    department: findHeader('학과'),
    courseCode: findHeader('교과목', '과목번호'),
    legacyCourseCode: findHeader('과목번호'),
    section: findHeader('분반'),
    category: findHeader('구분'),
    courseName: findHeader('교과목명', '과목명'),
    credit: findHeader('학점'),
    au: findHeader('AU'),
    retake: findHeader('재수강'),
    gradeBeforePf: findHeader('성적(P/NR표기전)', '성적 (P/NR표기전)'),
    grade: findHeader('성적'),
  }
  const required = ['term', 'courseCode', 'category', 'courseName', 'credit', 'retake', 'grade']
  const missing = required.filter((key) => !columns[key])
  if (missing.length) throw new Error(`필수 열을 찾지 못했습니다: ${missing.join(', ')}`)

  const errors = []
  const rows = []
  sheet.eachRow((row, number) => {
    if (number === 1) return
    const courseName = cellValue(row, columns.courseName, ExcelJS)
    const courseCode = cellValue(row, columns.courseCode, ExcelJS)
    const legacyCourseCode = columns.legacyCourseCode && columns.legacyCourseCode !== columns.courseCode
      ? cellValue(row, columns.legacyCourseCode, ExcelJS)
      : ''
    const rawCredit = cellValue(row, columns.credit, ExcelJS)
    const credit = Number(rawCredit)
    const rawGrade = cellValue(row, columns.grade, ExcelJS)
    const grade = normalizeGrade(rawGrade)
    if (!courseName && !courseCode && !rawCredit && !rawGrade) return

    const issues = []
    if (!courseName || !courseCode) issues.push('과목명 또는 과목번호 누락')
    if (!Number.isFinite(credit) || credit < 0) issues.push('학점 값 확인 필요')
    if (rawGrade && grade === undefined) issues.push(`성적 값 확인 필요 (${rawGrade})`)
    if (issues.length) {
      errors.push({ row: number, course: courseName || courseCode || '과목 정보 없음', issues })
      return
    }

    const term = cellValue(row, columns.term, ExcelJS)
    const sheetCategory = cellValue(row, columns.category, ExcelJS)
    const matchedCourse = matchCatalogCourse(courseCatalog, courseCode, legacyCourseCode, term)
    const category = matchedCourse?.구분 || sheetCategory
    rows.push({
      id: `${number}-${courseCode}`,
      sourceRow: number,
      term,
      department: columns.department ? cellValue(row, columns.department, ExcelJS) : '',
      courseCode,
      legacyCourseCode,
      canonicalCourseCode: matchedCourse?.과목번호 || normalizeCourseCode(courseCode || legacyCourseCode),
      courseProcess: matchedCourse?.과정 || null,
      catalogMatched: Boolean(matchedCourse),
      catalogCourseName: matchedCourse?.과목명 || null,
      catalogDepartment: matchedCourse?._catalogDepartment || null,
      catalogNote: matchedCourse?.비고 || null,
      section: columns.section ? cellValue(row, columns.section, ExcelJS) : '',
      courseName,
      category,
      credit,
      au: columns.au ? Number(cellValue(row, columns.au, ExcelJS)) || 0 : 0,
      retake: cellValue(row, columns.retake, ExcelJS),
      grade: grade ?? null,
      gradeBeforePf: columns.gradeBeforePf ? cellValue(row, columns.gradeBeforePf, ExcelJS) : '',
      counted: true,
    })
  })
  if (errors.length) throw Object.assign(new Error('엑셀에 확인이 필요한 행이 있습니다.'), { rowErrors: errors })
  if (!rows.length) throw new Error('계산할 과목 행이 없습니다.')
  return rows
}

function formatGpa(value) {
  return value == null || !Number.isFinite(value) ? '—' : value.toFixed(2)
}

function Metric({ label, value, suffix = '/ 4.3' }) {
  return (
    <div className="gpa-metric">
      <span>{label}</span>
      <strong>{formatGpa(value)} <small>{suffix}</small></strong>
    </div>
  )
}

function resultMessage(result) {
  const needed = formatGpa(result.neededAverage)
  if (result.status === 'invalid') return { title: '목표 평점을 확인해 주세요', detail: result.message, tone: 'error' }
  if (result.status === 'retake-pending') return { title: '재수강 예상 성적을 입력해 주세요', detail: '재수강 성적에 따라 기존 평점 반영이 달라집니다.', tone: 'muted' }
  if (result.status === 'no-data') return { title: '계산할 성적이 없어요', detail: '성적 엑셀을 올리거나 GPA 대상 과목을 추가해 주세요.', tone: 'muted' }
  if (result.status === 'impossible') return { title: '현재 계획으로 목표 달성이 어려워요', detail: `현재 계획에서 가능한 최고 평점은 ${formatGpa(result.maxPossible)}입니다.`, tone: 'error' }
  if (result.status === 'already-met') return { title: '현재 예상 평점으로 목표를 달성했어요', detail: `현재 예상 평점 ${formatGpa(result.current)} / 목표 ${formatGpa(result.targetGpa)}`, tone: 'success' }
  if (result.status === 'minimum-enough') return { title: '남은 과목에서 최소 합격 성적이면 목표를 달성해요', detail: '남은 GPA 반영 학점이 모두 성적 계산에 포함된다는 가정입니다.', tone: 'success' }
  return { title: '목표 달성에 필요한 평균 평점', detail: `남은 ${result.remainingCredits}학점에서 평균 ${needed} 이상이 필요합니다.`, tone: 'success' }
}

export default function GpaCalculator({ student }) {
  const fileInput = useRef(null)
  const [grades, setGrades] = useState([])
  const [fileName, setFileName] = useState('')
  const [planned, setPlanned] = useState([])
  const [courseCatalog, setCourseCatalog] = useState([])
  const [courseNameInput, setCourseNameInput] = useState('')
  const [selectedCourse, setSelectedCourse] = useState(null)
  const [suggestionsOpen, setSuggestionsOpen] = useState(false)
  const [creditInput, setCreditInput] = useState('3')
  const [gradeInput, setGradeInput] = useState('')
  const [plannedError, setPlannedError] = useState('')
  const [target, setTarget] = useState('3.50')
  const [selectedComboId, setSelectedComboId] = useState('least-a-plus')
  const [error, setError] = useState('')
  const [rowErrors, setRowErrors] = useState([])
  const [activeTab, setActiveTab] = useState('gpa')

  const studentProfile = student ?? {}
  const studentName = String(studentProfile.name ?? studentProfile.studentName ?? studentProfile['이름'] ?? '').trim()
  const studentMajor = String(studentProfile.major ?? studentProfile.majorName ?? studentProfile['전공'] ?? '').trim()
  const studentNumber = studentProfile.studentId ?? studentProfile.studentNumber ?? studentProfile['학번'] ?? ''
  const explicitAdmissionYear = studentProfile.admissionYear ?? studentProfile.entryYear ?? studentProfile.cohortYear ?? studentProfile['입학연도']
  const admissionYear = explicitAdmissionYear ?? String(studentNumber).match(/(?:19|20)\d{2}/)?.[0] ?? ''
  const profileSubtitle = [studentMajor, admissionYear ? `${admissionYear}학번` : ''].filter(Boolean).join(' · ') || '학생 정보 불러오는 중'
  const profileInitial = studentName.charAt(0) || '학'
  const gradesForStudent = useMemo(() => grades.map((row) => ({ ...row, isMajor: belongsToMajor(row, studentMajor) })), [grades, studentMajor])
  const selectedCourseIsMajor = selectedCourse
    ? belongsToMajor({ catalogDepartment: selectedCourse._catalogDepartment, category: selectedCourse.구분 }, studentMajor)
    : false
  const courseSuggestions = useMemo(() => {
    const query = courseNameInput.trim().toLocaleLowerCase()
    if (!query || selectedCourse) return []
    return courseCatalog
      .filter((course) => [course.과목명, course.과목번호, course['과거 과목번호'], course._catalogDepartment]
        .some((value) => String(value ?? '').toLocaleLowerCase().includes(query)))
      .sort((a, b) => Number(String(b.과목명).toLocaleLowerCase().startsWith(query)) - Number(String(a.과목명).toLocaleLowerCase().startsWith(query)))
      .slice(0, 8)
  }, [courseCatalog, courseNameInput, selectedCourse])

  useEffect(() => {
    let active = true
    import('../data/data.json').then(({ default: data }) => {
      if (!active) return
      const courses = Object.entries(data).flatMap(([department, entries]) => {
        if (department === '요약' || !Array.isArray(entries)) return []
        return entries.map((course) => ({ ...course, _catalogDepartment: department }))
      })
      setCourseCatalog(courses)
    }).catch(() => {
      if (active) setPlannedError('과목 기준자료를 불러오지 못했습니다.')
    })
    return () => { active = false }
  }, [])

  const current = useMemo(() => summarizeGrades(gradesForStudent), [gradesForStudent])
  const currentMajor = useMemo(() => summarizeGrades(gradesForStudent, { majorOnly: true }), [gradesForStudent])
  const projectedRows = useMemo(() => [...gradesForStudent, ...planned.filter((row) => row.grade)], [gradesForStudent, planned])
  const projected = useMemo(() => calculateGpa(projectedRows), [projectedRows])
  const projectedMajor = useMemo(() => summarizeGrades(projectedRows, { majorOnly: true }), [projectedRows])
  const targetResult = useMemo(() => {
    try {
      return calculateTarget({ earnedRows: gradesForStudent, plannedRows: planned, targetGpa: target })
    } catch (cause) {
      return { status: 'invalid', message: cause.message }
    }
  }, [gradesForStudent, planned, target])
  const comboResult = useMemo(() => {
    try {
      return suggestGradeCombinations({ earnedRows: gradesForStudent, plannedRows: planned, targetGpa: target })
    } catch (cause) {
      return { status: 'invalid', message: cause.message, scenarios: [] }
    }
  }, [gradesForStudent, planned, target])
  const selectedCombo = comboResult.scenarios.find((scenario) => scenario.id === selectedComboId)
    ?? comboResult.scenarios[0]
  const message = resultMessage(targetResult)

  const resultJson = useMemo(() => ({
    schemaVersion: 1,
    source: { fileName: fileName || null, sheet: '첫 번째 시트' },
    assumptions: [
      '평점 척도는 KAIST 기준입니다.',
      '과목 과정·현재/이전 과목번호는 2014년 이후 교과목을 정리한 data.json에서 연결합니다.',
      '동일 과목은 한 번만 계산합니다. 학사는 재수강 성적을 반영하고, 대학원은 기존·재수강 성적 중 높은 성적을 반영합니다.',
      '재수강 성적은 A-를 상한으로 적용합니다. 재수강으로 표시된 P 행은 유효한 재수강 성적으로 반영하지 않습니다.',
      '미입력 예정 과목의 추천 성적 조합은 과목별 학점을 가중해 목표 GPA 달성 여부를 계산하며, 제안 확인만으로 예정 과목의 성적은 변경하지 않습니다.',
      'W는 수강취소, I는 성적 미입력 표기이며 GPA에서 제외하고 이전 성적을 대체하지 않습니다. NR은 GPA에서 제외합니다. 학부 재수강 후 이전 시도에 표시되는 R도 대체된 성적으로 보고 계산에서 제외하며, 실제 재수강 성적을 반영합니다.',
      '성적표에 기록된 시도만 비교하며, 재수강 가능 여부와 시도 횟수 제한은 별도로 판정하지 않습니다.',
      'data.json에서 과정을 찾지 못한 반복 과목은 최신 성적을 임시 반영하고 결과 JSON에 미확인으로 표시합니다.',
      '전공 GPA는 전달받은 학생 전공이 과목의 data.json 소속 학과와 일치하고, 과목 구분이 전공필수/전공선택인 경우에 계산합니다.',
      '기준자료에 연결된 예정 과목은 학생 전공, 소속 학과, 과목 구분으로 전공 여부를 자동 판별합니다. 기준자료에 연결되지 않은 직접 입력 과목은 비전공으로 처리합니다.',
    ],
    input: { student: { name: studentName, major: studentMajor, admissionYear }, earnedCourses: gradesForStudent, plannedCourses: planned, targetGpa: target.trim() === '' ? null : Number(target) },
    output: {
      currentGpa: current.gpa,
      projectedGpa: projected.gpa,
      currentMajorGpa: currentMajor.gpa,
      projectedMajorGpa: projectedMajor.gpa,
      target: targetResult,
      gradeCombinations: comboResult.scenarios,
      earnedGpaCredits: current.countedCredits,
      plannedGpaCredits: planned.reduce((sum, row) => sum + (Number(row.credit) || 0), 0),
      excludedEarnedCredits: current.excludedCredits,
      catalogMatchedCourses: gradesForStudent.filter((row) => row.catalogMatched).length,
      catalogUnmatchedCourses: gradesForStudent.filter((row) => !row.catalogMatched).map(({ courseCode, legacyCourseCode, courseName, term }) => ({ courseCode, legacyCourseCode, courseName, term })),
      retakeDecisions: current.retakeDecisions,
    },
  }), [fileName, gradesForStudent, studentName, studentMajor, admissionYear, planned, target, current, projected, currentMajor, projectedMajor, targetResult, comboResult])

  async function handleFile(file) {
    if (!file) return
    setError('')
    setRowErrors([])
    try {
      const rows = await readGradeWorkbook(file)
      setGrades(rows)
      setFileName(file.name)
    } catch (cause) {
      setError(cause.message || '엑셀 파일을 읽지 못했습니다.')
      setRowErrors(cause.rowErrors || [])
    } finally {
      if (fileInput.current) fileInput.current.value = ''
    }
  }

  function addPlannedCourse(event) {
    event.preventDefault()
    setPlannedError('')
    const exactMatch = selectedCourse || courseCatalog.find((course) =>
      normalizeCourseCode(course.과목번호) === normalizeCourseCode(courseNameInput)
      || normalizeCourseCode(course['과거 과목번호']) === normalizeCourseCode(courseNameInput)
      || String(course.과목명).trim() === courseNameInput.trim(),
    )
    const course = exactMatch || null
    const courseName = course?.과목명 || courseNameInput.trim()
    const credit = Number(creditInput)
    if (!courseName) {
      setPlannedError('과목명을 입력하거나 기준자료에서 선택해 주세요.')
      return
    }
    if (creditInput.trim() === '' || !Number.isFinite(credit) || credit < 0) {
      setPlannedError('학점은 0 이상의 숫자로 입력해 주세요.')
      return
    }
    const isMajor = course
      ? belongsToMajor({ catalogDepartment: course._catalogDepartment, category: course.구분 }, studentMajor)
      : false
    setPlanned((rows) => [...rows, {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      courseName,
      courseCode: course?.과목번호 || '',
      canonicalCourseCode: course?.과목번호 || '',
      courseProcess: course?.과정 || null,
      catalogDepartment: course?._catalogDepartment || null,
      category: course?.구분 || '',
      catalogMatched: Boolean(course),
      credit,
      grade: gradeInput || null,
      counted: true,
      isMajor,
    }])
    setCourseNameInput('')
    setSelectedCourse(null)
    setSuggestionsOpen(false)
    setCreditInput('3')
    setGradeInput('')
  }

  function selectCatalogCourse(course) {
    setSelectedCourse(course)
    setCourseNameInput(course.과목명)
    setSuggestionsOpen(false)
    setPlannedError('')
  }

  function downloadJson() {
    const blob = new Blob([JSON.stringify(resultJson, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'gpa-result.json'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <main className="planner-shell">
      <aside className="planner-sidebar">
        <div className="kaist-wordmark">KAIST</div>
        <div className="profile-card"><span className="profile-avatar">{profileInitial}</span><div><b>{studentName || '학생'}</b><small>{profileSubtitle}</small></div></div>
        <div className="sidebar-label">플랜</div>
        <button className="plan-item active" type="button">플랜 A · 기본</button>
        <button className="plan-item" type="button">플랜 B · 대안</button>
        <div className="sidebar-spacer" />
        <input ref={fileInput} className="visually-hidden" type="file" accept=".xlsx,.xlsm" onChange={(event) => handleFile(event.target.files?.[0])} />
        <Button className="upload-button" variant="secondary" onClick={() => fileInput.current?.click()}><Upload />성적 엑셀 업로드</Button>
      </aside>

      <section className="planner-content">
        <header className="planner-header">
          <div><p className="eyebrow">학기 플래너 · GPA 화면</p><h1>학점 계산</h1><p className="subheading">현재 이력과 계획을 바꿔 예상 평점과 목표 달성 가능성을 확인해요.</p></div>
          <Button variant="outline" onClick={downloadJson}><ArrowDownToLine />JSON 내보내기</Button>
        </header>

        <div className="workspace-grid">
          <section className="course-area">
            <div className="section-heading"><span className="section-mark"/><h2>계산 기준</h2></div>
            <div className="import-card">
              <div className="import-icon"><FileSpreadsheet size={18}/></div>
              <div className="import-copy"><b>{fileName || '개인 성적 엑셀'}</b><span>{grades.length ? `${grades.length}개 과목 행 · data.json 연결 ${grades.filter((row) => row.catalogMatched).length}개` : '파일은 이 브라우저에서만 읽고 서버로 전송하지 않아요.'}</span></div>
              <Button variant="outline" size="sm" onClick={() => fileInput.current?.click()}>{grades.length ? '다시 올리기' : '파일 선택'}</Button>
            </div>
            {grades.some((row) => !row.catalogMatched) && <div className="inline-alert error" role="status"><AlertCircle size={16}/><span>교과목 기준자료와 연결되지 않은 과목이 있습니다. 해당 과목의 재수강 과정은 최신 성적 기준으로 임시 처리되며 JSON에 기록됩니다.</span></div>}
            {error && <div className="inline-alert error" role="alert"><AlertCircle size={16}/><span>{error}</span></div>}
            {rowErrors.length > 0 && <div className="row-error-list">{rowErrors.slice(0, 5).map((item) => <p key={item.row}>{item.row}행 · {item.course}: {item.issues.join(', ')}</p>)}</div>}

            <div className="section-heading planned-heading"><span className="section-mark"/><h2>예정 과목</h2></div>
            <form className="planned-entry-form" onSubmit={addPlannedCourse}>
              <div className="course-search-wrap">
                <label className="field-label" htmlFor="planned-course-name">과목명 또는 과목번호</label>
                <Input id="planned-course-name" role="combobox" aria-autocomplete="list" aria-expanded={suggestionsOpen && courseSuggestions.length > 0} aria-controls="course-suggestions" value={courseNameInput} placeholder="예: 미적분학 또는 MAE.20000" onChange={(event) => { setCourseNameInput(event.target.value); setSelectedCourse(null); setSuggestionsOpen(true); setPlannedError('') }} onFocus={() => setSuggestionsOpen(true)} onBlur={() => window.setTimeout(() => setSuggestionsOpen(false), 120)} />
                {suggestionsOpen && courseSuggestions.length > 0 && <div id="course-suggestions" className="course-suggestions" role="listbox" aria-label="과목 기준자료 검색 결과">
                  {courseSuggestions.map((course, index) => <button className="course-suggestion" type="button" role="option" aria-selected="false" key={`${course._catalogDepartment}-${course.과목번호}-${index}`} onMouseDown={(event) => event.preventDefault()} onClick={() => selectCatalogCourse(course)}>
                    <span>{course.과목명}</span><small>{course.과목번호} · {course._catalogDepartment} · {course.구분}</small>
                  </button>)}
                </div>}
                {selectedCourse && <p className={`course-selection-info ${selectedCourseIsMajor ? 'major' : ''}`}>{selectedCourse._catalogDepartment} · {selectedCourse.구분} · {selectedCourseIsMajor ? '전공 과목으로 자동 분류' : '비전공 과목으로 자동 분류'}</p>}
              </div>
              <div className="planned-entry-grid">
                <label className="field-label">학점<Input aria-label="예정 학점" type="number" min="0" step="0.5" value={creditInput} onChange={(event) => setCreditInput(event.target.value)}/></label>
                <label className="field-label">예상 성적<select aria-label="예상 성적" value={gradeInput} onChange={(event) => setGradeInput(event.target.value)}>{GRADE_OPTIONS.map((grade) => <option key={grade || 'empty'} value={grade}>{grade || '미입력'}</option>)}</select></label>
                <Button className="planned-add-button" type="submit"><Plus/>예정 과목 추가</Button>
              </div>
              {!selectedCourse && courseNameInput.trim() && <p className="course-selection-info">목록에 없는 과목도 이름을 입력해 추가할 수 있으며, 전공 평점에는 포함되지 않습니다.</p>}
              {plannedError && <p className="planned-error" role="alert">{plannedError}</p>}
            </form>
            <div className="planned-completed-heading">추가한 과목 <span>{planned.length}</span></div>
            <div className="planned-completed-list">
              {planned.map((row) => <article className="planned-course-card" key={row.id}>
                <div className="planned-course-info"><b>{row.courseName}</b><span>{row.courseCode || '기준자료 미연결'}</span><small>{row.credit}학점 · 예상 성적 {row.grade || '미입력'} · {row.isMajor ? '전공' : '비전공'}</small></div>
                <Button variant="ghost" size="icon-sm" aria-label={`${row.courseName} 삭제`} onClick={() => setPlanned((rows) => rows.filter((item) => item.id !== row.id))}><Trash2/></Button>
              </article>)}
              {!planned.length && <p className="empty-note">과목 정보를 입력하고 “예정 과목 추가”를 누르면 이 목록에 표시됩니다.</p>}
            </div>

            <div className="section-heading target-heading"><span className="section-mark"/><h2>목표 평점</h2></div>
            <div className="target-input-row"><label htmlFor="target-gpa">목표 누적 평점</label><div className="target-input-wrap"><Input id="target-gpa" type="number" min="0" max="4.3" step="0.01" value={target} aria-invalid={targetResult.status === 'invalid'} onChange={(event) => setTarget(event.target.value)}/><span>/ 4.3</span></div><p>남은 GPA 반영 예정 학점을 기준으로 역산해요.</p></div>
          </section>

          <aside className="gpa-panel">
            <div className="panel-tabs" role="tablist" aria-label="계산 보기">
              <button type="button" role="tab" aria-selected={activeTab === 'requirements'} onClick={() => setActiveTab('requirements')}>졸업요건</button>
              <button type="button" role="tab" aria-selected={activeTab === 'gpa'} onClick={() => setActiveTab('gpa')}>학점 계산</button>
            </div>
            {activeTab === 'gpa' ? <div className="gpa-panel-content" role="tabpanel">
              <div className="metric-grid"><Metric label="현재 누적 평점" value={current.gpa}/><Metric label="예상 누적 평점" value={projected.gpa}/></div>
              <div className="major-metric"><span>전공 평점 (지금 → 예상)</span><b>{formatGpa(currentMajor.gpa)} → {formatGpa(projectedMajor.gpa)}</b></div>
              <div className={`target-result ${message.tone}`} aria-live="polite"><small>목표 GPA 결과</small><b>{message.title}</b><p>{message.detail}</p>{targetResult.status === 'impossible' && <span>가능 최고 {formatGpa(targetResult.maxPossible)} / 4.3</span>}</div>
              {targetResult.remainingCredits > 0 && <section className="gpa-grade-combos" aria-label="목표 GPA 성적 조합" aria-live="polite">
                <div className="gpa-grade-combos-heading">
                  <strong>{selectedCombo ? `이렇게 받으면 ${formatGpa(selectedCombo.projectedGpa)}` : '성적 조합 예시'}</strong>
                  {selectedCombo && <span>{selectedCombo.preset === 'least-a-plus' ? 'A+ 적게' : '고르게'}</span>}
                </div>
                {comboResult.status === 'impossible' ? <p className="gpa-combo-empty">목표를 달성할 수 있는 문자 성적 조합이 없어요.</p>
                  : comboResult.status === 'retake-pending' ? <p className="gpa-combo-empty">재수강 결과를 입력한 뒤 성적 조합을 확인할 수 있어요.</p>
                    : comboResult.scenarios.length > 0 ? <div className="gpa-combo-options" role="group" aria-label="추천 성적 조합">
                      {comboResult.scenarios.map((scenario) => {
                        const distribution = scenario.distribution.map(({ grade, count }) => `${grade} ${count}과목`).join(' · ')
                        const featured = scenario.assignments.find(({ grade }) => grade === scenario.distribution[0]?.grade)
                        const detail = featured?.courseName
                          ? `${featured.courseName} = ${featured.grade} · ${scenario.countedCredits}학점 기준`
                          : `${scenario.assignments.length}과목, ${scenario.countedCredits}학점 기준`
                        const isSelected = selectedCombo?.id === scenario.id
                        return <div className="gpa-combo-choice" key={scenario.id}>
                          <button type="button" className="gpa-combo-option"
                            data-selected={isSelected} aria-pressed={isSelected}
                            onClick={() => setSelectedComboId(scenario.id)}>
                            <strong>{distribution}</strong><small>{detail}</small>
                          </button>
                          {isSelected && <ul className="gpa-combo-assignments">
                            {scenario.assignments.map((assignment) => <li key={assignment.id}>
                              <span>{assignment.courseName} · {assignment.credit}학점</span><b>{assignment.grade}</b>
                            </li>)}
                          </ul>}
                        </div>
                      })}
                    </div> : <p className="gpa-combo-empty">성적을 입력하지 않은 평점 반영 과목을 추가해 주세요.</p>}
              </section>}
              <p className="gpa-footnote">S/U/P/W, 미입력 I, NR, 학부 재수강으로 대체된 이전 성적 R은 평점 계산에서 제외돼요.</p>
              <p className="gpa-footnote">재수강: 학사는 최신 성적, 대학원은 더 높은 성적을 반영하고 재수강 성적은 A-가 상한이에요.</p>
              {!grades.length && <p className="empty-note">엑셀을 올리면 현재 평점이 표시됩니다.</p>}
            </div> : <div className="requirements-placeholder" role="tabpanel"><b>졸업요건</b><p>졸업요건 계산은 별도 연결 예정</p></div>}
          </aside>
        </div>

        <details className="json-preview"><summary>계산 결과 JSON 미리보기</summary><pre>{JSON.stringify(resultJson, null, 2)}</pre></details>
      </section>
    </main>
  )
}
