import { catalog, GRADE_POINTS, makeTerm, normalizeCode, compareTerms } from './plannerData.js'

const headers = {
  year: ['년도', '연도', '수강년도', '수강연도', '이수년도', '개설년도', '학년도', 'year'],
  combinedTerm: ['학년도학기', '연도학기', '년도학기', 'yearsemester'],
  term: ['학기', '수강학기', '이수학기', '개설학기', 'semester', 'term'],
  code: ['과목번호', '교과목번호', '교과목코드', '과목코드', '학수번호', '교과목', 'code'],
  oldCode: ['과목번호', '구과목번호', '이전과목번호'],
  department: ['학과', '개설학과', 'department'],
  retake: ['재수강', 'retake'],
  title: ['과목명', '교과목명', 'title'],
  credits: ['학점', '학점au', '학점수', 'credit', 'credits'],
  au: ['au', '활동단위'],
  grade: ['성적', '등급', '최종성적', '평가등급', 'grade'],
  category: ['구분', '과목구분', '교과목구분', '이수구분', '교과구분', 'category'],
}

const normalized = (value) => String(value ?? '').trim().toLowerCase().replace(/[\s()/_-]/g, '')
const knownTerms = {
  '1': 'spring', '1학기': 'spring', 봄: 'spring', 봄학기: 'spring', spring: 'spring',
  여름: 'summer', 여름학기: 'summer', 여름계절학기: 'summer', summer: 'summer',
  '2': 'fall', '2학기': 'fall', 가을: 'fall', 가을학기: 'fall', fall: 'fall',
  겨울: 'winter', 겨울학기: 'winter', 겨울계절학기: 'winter', winter: 'winter',
}
const otherGrades = new Set(['S', 'U', 'P', 'NP', 'W', 'I', 'NR', 'R'])
const recognizedCreditTerms = new Set(['기이수인정학점', '기이수인정'])

export function parseTranscriptRows(rows) {
  const required = ['code', 'title', 'credits', 'grade']
  let indices
  const headerIndex = rows.findIndex((row) => {
    const cells = row.map(normalized)
    indices = Object.fromEntries(Object.entries(headers).map(([field, aliases]) => [
      field, cells.findIndex((cell) => aliases.includes(cell)),
    ]))
    if (indices.combinedTerm >= 0) {
      const primary = cells.indexOf('교과목')
      if (primary >= 0) indices.code = primary
    }
    return required.every((field) => indices[field] >= 0)
      && (indices.combinedTerm >= 0 || (indices.year >= 0 && indices.term >= 0))
  })
  if (headerIndex < 0) return null

  const terms = new Map()
  let currentYear
  let currentTerm
  for (const [rowIndex, row] of rows.entries()) {
    if (rowIndex <= headerIndex) continue
    const get = (field) => row[indices[field]]
    const code = String(get('code') ?? '').trim().toUpperCase()
    const title = String(get('title') ?? '').trim()
    const gradeValue = String(get('grade') ?? '').trim().toUpperCase().replace(/[−－]/g, '-').replace(/^([A-D])[OＯ]$/, '$10')
    const grade = /^[A-D]$/.test(gradeValue) ? `${gradeValue}0` : gradeValue
    const combined = String(get('combinedTerm') ?? get('term') ?? '').trim()
    const yearAndTerm = combined.match(/^(\d{4})(?:년(?:도)?|\s*[-/])?\s*(.+)$/u)
    const rawYear = yearAndTerm?.[1] ?? String(get('year') ?? '').trim().replace(/년(?:도)?$/, '')
    const rawTerm = normalized(yearAndTerm?.[2] ?? combined)
    const rowHasCourse = code && !/^(합계|소계|총계|total)$/i.test(code)
    if (!rowHasCourse) {
      if (title && grade) throw new Error(`${rowIndex + 1}행의 과목번호를 확인해 주세요.`)
      continue
    }
    const recognizedCredits = recognizedCreditTerms.has(normalized(combined))
    if (!recognizedCredits) {
      if (rawYear) currentYear = Number(rawYear)
      if (rawTerm) currentTerm = knownTerms[rawTerm]
    }
    const termYear = recognizedCredits ? null : currentYear
    const term = recognizedCredits ? 'recognized' : currentTerm
    const creditText = String(get('credits') ?? '').trim()
    const embeddedAu = creditText.match(/^(\d+(?:\.\d+)?)\s*AU$/i)
    const credits = embeddedAu ? 0 : Number(creditText.replace(/\s*학점$/, ''))
    const au = Number(get('au') ?? (embeddedAu ? embeddedAu[1] : 0))
    if ((!recognizedCredits && (!Number.isInteger(termYear) || termYear < 1900 || termYear > 2200 || !term))
        || !title || !creditText || !Number.isFinite(credits) || credits < 0 || !Number.isFinite(au) || au < 0
        || (!Object.hasOwn(GRADE_POINTS, grade) && !otherGrades.has(grade))) {
      throw new Error(`${rowIndex + 1}행의 연도, 학기, 과목명, 학점 또는 성적을 확인해 주세요.`)
    }
    const oldCode = normalizeCode(get('oldCode'))
    const primary = catalog.filter((course) => normalizeCode(course.code) === normalizeCode(code))
    const aliases = catalog.filter((course) => normalizeCode(course.previousCode) === normalizeCode(code)
      || (oldCode && [course.code, course.previousCode].some((candidate) => normalizeCode(candidate) === oldCode)))
    const matches = primary.length ? primary : aliases
    const match = matches.length === 1 ? matches[0] : undefined
    const category = String(get('category') ?? '').trim() || match?.category || ''
    const semester = makeTerm(termYear, term)
    if (!terms.has(semester.id)) terms.set(semester.id, semester)
    const records = terms.get(semester.id).courses
    const canonicalCode = match?.code ?? code
    if (records.some((course) => normalizeCode(course.code) === normalizeCode(canonicalCode))) {
      throw new Error(`${rowIndex + 1}행에 같은 학기 과목이 두 번 들어 있어요.`)
    }
    records.push({
      id: canonicalCode, code: canonicalCode, title, category, credits, au, grade,
      passFail: otherGrades.has(grade), courseProcess: match?.courseProcess,
      department: match?.department ?? String(get('department') ?? '').trim(),
      retake: String(get('retake') ?? '').trim(),
    })
  }
  if (!terms.size) throw new Error('이수 과목을 찾을 수 없어요.')
  return [...terms.values()].sort(compareTerms)
}

export async function readTranscript(file) {
  if (!file || !/\.xls[xm]$/i.test(file.name) || file.size > 5 * 1024 * 1024) {
    throw new Error('5MB 이하의 .xlsx 또는 .xlsm 파일을 선택해 주세요.')
  }

  let workbook
  try {
    const { default: readWorkbook } = await import('read-excel-file/browser')
    workbook = await readWorkbook(file)
  } catch {
    throw new Error('엑셀 파일을 읽을 수 없어요. 파일 형식을 확인해 주세요.')
  }

  for (const sheet of workbook) {
    const history = parseTranscriptRows(sheet.data)
    if (history) return history
  }
  throw new Error('연도, 학기, 과목번호, 과목명, 학점, 성적 열이 있는 시트를 찾을 수 없어요.')
}
