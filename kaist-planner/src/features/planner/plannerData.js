import { catalog as courseCatalog, courseKey, findCatalogCourse } from '../../lib/courseCodes.js'
export { GRADE_POINTS } from '../../lib/gpa.js'

export { MAX_PLANS } from '../../../shared/plannerState.js'
export const AP_CREDIT_TOTAL_CODE = 'AP.RECOGNIZED-TOTAL'
export const TERM_NAMES = { spring: '봄', summer: '여름', fall: '가을', winter: '겨울' }
const TERM_ORDER = Object.keys(TERM_NAMES)

export const DEMO_PROFILE = {
  name: '김카이',
  department: '기계공학과',
  admissionYear: 2023,
}

export const ENGLISH_TESTS = {
  TOEIC: 990, 'TOEFL iBT': 120, IELTS: 9, 'NEW TEPS': 600,
}

const shortCategories = {
  전공필수: '전필', 전공선택: '전선', 기초필수: '기필', 기초선택: '기선',
  인문사회: '인선', 자유선택: '자선', 교양필수: '교필',
}

export function categoryName(value = '') {
  if (/^인문사회|^인선$/.test(value)) return '인문사회'
  return Object.keys(shortCategories).find((name) => name === value || shortCategories[name] === value) ?? value
}

export function courseMeta(course) {
  const category = shortCategories[categoryName(course.category)] ?? course.category
  const amount = course.au ? `${course.au}AU` : `${course.credits}학점`
  return [course.placeholder ? '' : course.code, category, amount].filter(Boolean).join(' · ')
}

export const normalizeCode = courseKey
export const catalog = courseCatalog.filter((course) => course.courseProcess === '학사')

const designCourses = [
  ['CS.30200', 3], ['CS.30101', 3], ['ME.30051', 3], ['ME.30011', 3], ['HSS.10008', 3],
  ['ME.40000', 3], ['CS.30401', 3, { prerequisite: { code: 'CS.20006', title: '데이타구조' } }],
  ['ME.30040', 3], ['CS.20006', 3],
].map(([code, credits, extra]) => ({ ...findCatalogCourse(code), credits, demo: true, ...extra }))

export const findDesignCourse = (code) => designCourses.find((course) => courseKey(course.code) === courseKey(code))

export const termId = ({ year, term }) => `${year}-${term}`
export function termLabel({ year, term }) {
  if (term === 'prior') return '입학 전 기이수'
  if (term === 'unassigned') return '학기 정보 없는 재수강 기록'
  return `${year} ${TERM_NAMES[term]}`
}
export const termIndex = ({ year, term }) => term === 'prior' ? -2 : year * 4 + TERM_ORDER.indexOf(term)
export const compareTerms = (left, right) => termIndex(left) - termIndex(right)

export function makeTerm(year, term, courses = []) {
  return { id: termId({ year, term }), year, term, courses }
}

export function getCurrentTerm(demo) {
  if (demo) return makeTerm(2026, 'fall')
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date())
  const [year, month] = today.split('-').map(Number)
  return month <= 2 ? makeTerm(year - 1, 'winter')
    : makeTerm(year, month < 7 ? 'spring' : month < 9 ? 'summer' : 'fall')
}

export function nextRegularTerm({ year, term }) {
  return term === 'spring' || term === 'summer' ? makeTerm(year, 'fall') : makeTerm(year + 1, 'spring')
}

export function nextSeasonalTerm({ year, term }) {
  return term === 'spring' ? makeTerm(year, 'summer')
    : term === 'fall' ? makeTerm(year, 'winter') : null
}

export function newId() {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
}

const sampleHistory = [
  [2023, 'spring', [['MAS.10001', 3, 'AP'], ['ME.20000', 3, 'B0'], ['PH.10041', 3, 'B+']]],
  [2023, 'fall', [['CS.30000', 3, 'A-'], ['MAS.10002', 3, 'B0']]],
  [2024, 'spring', [['ME.20031', 3, 'A0'], ['CS.20004', 3, 'B+']]],
  [2024, 'fall', [['CS.40202', 3, 'B+'], ['ME.20011', 3, 'B0']]],
  [2025, 'spring', [['ME.30060', 3, 'B+'], ['HSS.10042', 3, 'B0']]],
  [2025, 'fall', [['ME.20021', 3, 'B+'], ['HSS.10043', 0, 'S', 1]]],
  [2026, 'spring', [['ME.20051', 3, 'B0'], ['HSS.10072', 0, 'S', 1]]],
].map(([year, term, rows]) => makeTerm(year, term, rows.map(([code, credits, grade, au = 0]) => ({
  ...findCatalogCourse(code), id: code, code, credits, grade, au, demo: true,
}))))

const exampleCourse = (code, grade = '') => ({ ...findDesignCourse(code), id: code, grade })
const exampleSlot = (id, category, credits) => ({ id, title: `${category} (과목 미정)`, category, credits, placeholder: true })

function examples() {
  return [
    makeTerm(2026, 'fall', [
      exampleCourse('CS.30200', 'A-'), exampleCourse('CS.30101', 'B+'), exampleCourse('ME.30051', 'A0'),
      exampleCourse('ME.30011'), exampleCourse('HSS.10008'),
    ]),
    makeTerm(2027, 'spring', [
      exampleCourse('ME.40000'), exampleCourse('CS.30401', 'B+'), exampleSlot('human', '인문사회', 3),
    ]),
    makeTerm(2027, 'fall', [
      exampleSlot('major', '전공선택', 3), exampleSlot('free-one', '자유선택', 3), exampleSlot('free-two', '자유선택', 4),
    ]),
  ]
}

export function initialPlanner(demo) {
  const first = {
    id: 'plan-a',
    name: demo ? '플랜 A · 기본' : '플랜 A',
    semesters: demo ? examples() : [getCurrentTerm(false)],
  }
  const plans = demo ? [first, { id: 'plan-b', name: '플랜 B · 대안', semesters: [getCurrentTerm(true)] }] : [first]
  return {
    version: 1,
    activePlanId: first.id,
    plans,
    history: structuredClone(sampleHistory),
    historySource: 'example',
    english: null,
  }
}

const OLD_DEMO_CLASSES = new Map([
  ['CS.32000:프로그래밍 언어', 'CS.30200'],
  ['CS.33000:컴퓨터 구조', 'CS.30101'],
  ['ME.30003:기계진동', 'ME.30051'],
  ['ME.30018:열전달', 'ME.30011'],
  ['HSS.20XX:글쓰기의 기초', 'HSS.10008'],
  ['ME.40009:졸업연구 I', 'ME.40000'],
  ['CS.34100:전산망개론', 'CS.30401'],
  ['ME.40010:졸업연구 II', 'ME.30040'],
  ['CS.20600:데이터구조', 'CS.20006'],
])

export function refreshDemoCourses(data) {
  const oldHistory = data.historySource === 'example'
    && data.history.some((term) => term.courses.some((course) => course.code === 'ME.10001' && course.title === '전공 탐색'))
  let newPlans = false
  const plans = data.plans.map((plan) => {
    let newSemesters = false
    const semesters = plan.semesters.map((semester) => {
      let newCourses = false
      const courses = semester.courses.map((course) => {
        const replacement = course.demo && OLD_DEMO_CLASSES.get(`${course.code}:${course.title}`)
        if (!replacement) return course
        newCourses = true
        const updated = findDesignCourse(replacement)
        return { ...course, ...updated, prerequisite: updated.prerequisite, usualTerm: updated.usualTerm }
      })
      if (!newCourses) return semester
      newSemesters = true
      return { ...semester, courses }
    })
    if (!newSemesters) return plan
    newPlans = true
    return { ...plan, semesters }
  })
  if (!oldHistory && !newPlans) return data
  return { ...data, plans: newPlans ? plans : data.plans, history: oldHistory ? structuredClone(sampleHistory) : data.history }
}
