import { findCatalogCourse, courseKey } from '../../lib/courseCodes.js'
import { isRetake, NON_GPA_GRADES, normalizeGrade } from '../../lib/gpa.js'
import { AP_CREDIT_TOTAL_CODE, makeTerm, compareTerms } from './plannerData.js'

const headers = {
  year: ['년도', '연도', '수강년도', '수강연도', '이수년도', '개설년도', '학년도', 'year'],
  combinedTerm: ['학년도학기', '연도학기', '년도학기', 'yearsemester'],
  term: ['학기', '수강학기', '이수학기', '개설학기', 'semester', 'term'],
  code: ['과목번호', '교과목번호', '교과목코드', '과목코드', '학수번호', '교과목', 'code'],
  oldCode: ['구과목번호', '이전과목번호', '과거과목번호', '과목번호'],
  department: ['학과', '개설학과', 'department'],
  retake: ['재수강', '재수강여부', '재수강구분', '재수강표시', 'retake'],
  prior: ['기이수', '입학전기이수', '학점인정', '기이수인정', '학점인정여부', 'ap'],
  title: ['교과목명', '과목명', '수강과목명', 'title'],
  credits: ['학점', '학점au', '학점수', '취득학점', '수강학점', '이수학점', '인정학점', 'credit', 'credits'],
  au: ['au', '활동단위'],
  grade: ['최종성적', '성적pnr표기후', '성적', '등급', '성적등급', '평가등급', 'grade'],
  category: ['구분', '과목구분', '교과목구분', '이수구분', '교과구분', 'category'],
}

const normalized = (value) => String(value ?? '').normalize('NFKC').trim().toLowerCase().replace(/[\s()/_-]/g, '')
const knownTerms = {
  '1': 'spring', '1학기': 'spring', 봄: 'spring', 봄학기: 'spring', spring: 'spring',
  여름: 'summer', 여름학기: 'summer', 여름계절학기: 'summer', summer: 'summer',
  '2': 'fall', '2학기': 'fall', 가을: 'fall', 가을학기: 'fall', fall: 'fall',
  겨울: 'winter', 겨울학기: 'winter', 겨울계절학기: 'winter', winter: 'winter',
}
function parseGrade(value, retake, prior) {
  const text = String(value ?? '').normalize('NFKC').trim().toUpperCase()
  const annotated = text.match(/^(.*?)\s*\((R|재수강)\)$|^(?:R|재수강)\s*\((.*?)\)$/u)
  const starred = /^(?:\*.+|.+\*)$/.test(text)
  const grade = normalizeGrade(annotated ? annotated[1] ?? annotated[3] : text.replace(/^\*|\*$/g, ''))
  const repeated = grade === 'R' || Boolean(annotated) || starred || isRetake(retake)
  const priorCredit = /^(AP|Y|YES|TRUE|기이수(?:인정(?:학점)?)?|입학전기이수|학점인정)$/.test(normalized(prior).toUpperCase())
  if (grade === undefined || (text && grade === null)) return { grade: undefined }
  if (priorCredit && (grade === null || grade === 'S' || grade === 'P')) return { grade: 'AP', repeated }
  return { grade: repeated && grade === null ? 'R' : grade, repeated }
}

const priorMarker = /^(AP|AP기이수|기이수AP|기이수(?:인정(?:학점)?)?|입학전기이수|입학전|선수학점|학점인정)$/i
const priorTotalLabel = /^기이수\s*인정\s*학점(?:\s*[:：]?\s*(\d+(?:\.\d+)?)\s*(?:학점)?)?$/u
const validYear = (year) => Number.isInteger(year) && year >= 1900 && year <= 2200
const clean = (value) => String(value ?? '').normalize('NFKC').trim()
const numberText = /^\d+(?:\.\d+)?$/u

function readCourseUnits(creditCell, auCell, isInvalidated) {
  const creditText = clean(creditCell)
  const embeddedAu = creditText.match(/^(\d+(?:\.\d+)?)\s*AU$/i)
  const plainCredit = creditText.replace(/\s*학점$/, '')
  const auText = clean(auCell).replace(/\s*AU$/i, '')
  const au = auText ? Number(auText) : Number(embeddedAu?.[1] ?? 0)
  const credits = embeddedAu || (!creditText && au > 0) || (isInvalidated && /^(?:[-–—])?$/.test(creditText))
    ? 0 : numberText.test(plainCredit) ? Number(plainCredit) : NaN
  return { credits, au }
}

function readTerm(value) {
  const combined = clean(value)
  const yearAndTerm = combined.match(/^(\d{4})(?:\s*년(?:도)?\s*)?(?:\s*[-/·]\s*)?\s*(.*)$/u)
  if (yearAndTerm) return { year: Number(yearAndTerm[1]), token: normalized(yearAndTerm[2]) }
  return { token: normalized(combined) }
}

function appendRecord(terms, semester, course, rowIndex) {
  const term = terms.get(semester.id) ?? semester
  terms.set(term.id, term)
  const same = term.courses.find((previous) => previous.id === course.id)
  if (!same) {
    term.courses.push(course)
  } else if (rowIndex != null && course.grade !== 'R') {
    throw new Error(`${rowIndex + 1}행에 같은 학기 과목이 두 번 들어 있어요.`)
  } else if (same.grade !== course.grade || same.credits !== course.credits || same.au !== course.au) {
    throw new Error(`${course.code}의 같은 학기 기록이 서로 다릅니다.`)
  }
}

function parseSheet(rows) {
  const required = ['code', 'title', 'credits', 'grade']
  let indices
  const headerIndex = rows.findIndex((row) => {
    const cells = row.map(normalized)
    indices = Object.fromEntries(Object.entries(headers).map(([field, aliases]) => [
      field, aliases.map((alias) => cells.indexOf(alias)).find((index) => index >= 0) ?? -1,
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
  let priorGroup = false
  let priorTotal = 0

  for (const [rowIndex, row] of rows.entries()) {
    if (rowIndex <= headerIndex) continue
    const get = (field) => row[indices[field]]
    const termCell = get('combinedTerm') ?? get('term')
    const { year: combinedYear, token } = readTerm(termCell)
    const yearCell = clean(get('year'))
    const explicitYear = combinedYear ?? (yearCell ? Number(yearCell.replace(/년(?:도)?$/, '')) : undefined)
    const rawCode = clean(get('code')).toUpperCase()
    const rawTitle = clean(get('title'))
    const labels = [termCell, get('year'), rawTitle, rawCode, get('grade')]
    const subtotal = labels.map((value) => clean(value).match(priorTotalLabel)).find(Boolean)
    const match = findCatalogCourse(rawCode) ?? findCatalogCourse(get('oldCode'))
    const hasCourse = Boolean(match || /^[A-Z][A-Z0-9]*[. -]?\d[A-Z0-9. -]*$/i.test(rawCode))
    if (subtotal && !hasCourse) {
      const amount = subtotal[1] ?? clean(get('credits')).replace(/\s*학점$/, '')
      if (numberText.test(amount)) priorTotal = Math.max(priorTotal, Number(amount))
      else priorGroup = true
      continue
    }

    const explicitPriorGroup = priorMarker.test(token) || priorMarker.test(normalized(yearCell))
      || (!hasCourse && [rawTitle, rawCode].some((value) => priorMarker.test(normalized(value))))
    if (token || yearCell || combinedYear !== undefined || explicitPriorGroup) priorGroup = explicitPriorGroup
    const rowIsPrior = priorGroup || [rawTitle, rawCode].some((value) => priorMarker.test(normalized(value)))
    const { grade: rawGrade, repeated } = parseGrade(get('grade'), get('retake'), get('prior'))
    const grade = rowIsPrior && (rawGrade === 'S' || rawGrade === 'P' || rawGrade === null) ? 'AP' : rawGrade
    const year = validYear(explicitYear) ? explicitYear : currentYear
    const term = token ? knownTerms[token] : currentTerm
    if (!priorGroup) {
      if (validYear(explicitYear)) currentYear = explicitYear
      if (token) currentTerm = term
    }

    if (!hasCourse && (!rawCode || /^(합계|소계|총계|total)$/i.test(rawCode))) {
      if (rawTitle && rawGrade && !priorGroup) throw new Error(`${rowIndex + 1}행의 과목번호를 확인해 주세요.`)
      continue
    }

    const isInvalidated = grade === 'R'
    const undated = !validYear(year) || !term
    const title = rawTitle && rawTitle !== rawCode && !priorTotalLabel.test(rawTitle) ? rawTitle : match?.title ?? rawTitle
    const { credits, au } = readCourseUnits(get('credits'), get('au'), isInvalidated)
    if ((undated && grade !== 'AP' && !isInvalidated) || !title || !Number.isFinite(credits)
        || credits < 0 || !Number.isFinite(au) || au < 0 || !grade) {
      throw new Error(`${rowIndex + 1}행의 연도, 학기, 과목명, 학점 또는 성적을 확인해 주세요.`)
    }
    const semester = grade === 'AP' && (rowIsPrior || undated || !token) ? makeTerm(0, 'prior')
      : isInvalidated && undated ? makeTerm(0, 'unassigned') : makeTerm(year, term)
    const code = match?.code ?? rawCode
    appendRecord(terms, semester, {
      id: isInvalidated ? `${code}:R` : code, code, title,
      category: clean(get('category')) || match?.category || '',
      credits, au, grade, passFail: NON_GPA_GRADES.has(grade), courseProcess: match?.courseProcess,
      department: match?.department ?? clean(get('department')), retake: repeated ? 'R' : '',
    }, rowIndex)
  }
  return { terms, priorTotal }
}

function finalizeHistory(terms, priorTotal) {
  const reportedCourses = new Map()
  for (const { courses } of terms.values()) {
    for (const course of courses) {
      if (course.grade === 'AP') reportedCourses.set(courseKey(course.code), course.credits)
    }
  }
  const itemized = [...reportedCourses.values()].reduce((total, credits) => total + credits, 0)
  if (priorTotal > itemized) {
    appendRecord(terms, makeTerm(0, 'prior'), {
      id: AP_CREDIT_TOTAL_CODE, code: AP_CREDIT_TOTAL_CODE, title: '기이수 인정 학점 (과목 미기재)',
      category: '', credits: priorTotal - itemized, au: 0, grade: 'AP', passFail: true,
    })
  }
  return [...terms.values()].sort(compareTerms)
}

export function parseTranscriptRows(rows) {
  const result = parseSheet(rows)
  return result ? finalizeHistory(result.terms, result.priorTotal) : null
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

  const terms = new Map()
  let foundHeader = false
  let priorTotal = 0
  for (const sheet of workbook) {
    const history = parseSheet(sheet.data)
    if (!history) continue
    foundHeader = true
    priorTotal = Math.max(priorTotal, history.priorTotal)
    for (const term of history.terms.values()) {
      for (const course of term.courses) appendRecord(terms, makeTerm(term.year, term.term), course)
    }
  }
  const history = finalizeHistory(terms, priorTotal)
  if (history.length) return history
  if (foundHeader) throw new Error('이수 과목을 찾을 수 없어요.')
  throw new Error('연도, 학기, 과목번호, 과목명, 학점, 성적 열이 있는 시트를 찾을 수 없어요.')
}
