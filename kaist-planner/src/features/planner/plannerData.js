import rawCatalog from '@/data/data.json'

export const GRADE_POINTS = {
  'A+': 4.3, A0: 4, 'A-': 3.7,
  'B+': 3.3, B0: 3, 'B-': 2.7,
  'C+': 2.3, C0: 2, 'C-': 1.7,
  'D+': 1.3, D0: 1, 'D-': 0.7, F: 0,
}

export const MAX_PLANS = 5
export const TERM_NAMES = { spring: '봄', summer: '여름', fall: '가을', winter: '겨울' }
const TERM_ORDER = Object.keys(TERM_NAMES)

export const DEMO_PROFILE = {
  name: '김카이',
  department: '기계공학',
  admissionYear: 2023,
  programLabel: '기계공학 주전공 + 전산 복수전공',
}

// Values in this configuration reproduce the Figma example.
export const DEMO_REQUIREMENTS = {
  total: 130,
  categories: [
    { name: '전공필수', required: 21 },
    { name: '전공선택', required: 30 },
    { name: '기초필수', required: 23 },
    { name: '인문사회', required: 21 },
    { name: '자유선택', required: 35 },
    { name: 'AU 합계', required: 8, unit: 'AU' },
  ],
  secondaryMajor: { label: '복수전공 · 전산학부', prefix: 'CS', required: 40 },
  requiredCourses: ['ME.40010'],
  termLimit: { spring: 24, fall: 24 },
  english: { TOEIC: 720 },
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

export function normalizeCode(value = '') {
  return String(value).trim().toUpperCase().replace(/[\s.-]/g, '')
}

const designCourses = [
  ['CS.32000', '프로그래밍 언어', '전공선택', 3],
  ['CS.33000', '컴퓨터 구조', '전공필수', 4],
  ['ME.30003', '기계진동', '전공선택', 3],
  ['ME.30018', '열전달', '전공선택', 3],
  ['HSS.20XX', '글쓰기의 기초', '인문사회', 4],
  ['ME.40009', '졸업연구 I', '전공필수', 3],
  ['CS.34100', '전산망개론', '전공선택', 3, { prerequisite: { code: 'CS.20600', title: '데이터구조' }, usualTerm: 'spring' }],
  ['ME.40010', '졸업연구 II', '전공필수', 3],
  ['CS.20600', '데이터구조', '전공필수', 3],
].map(([code, title, category, credits, extra]) => ({
  code, title, category, credits, demo: true, ...extra,
}))

export const findDesignCourse = (code) => designCourses.find((course) => course.code === code)

export const catalog = Object.entries(rawCatalog).flatMap(([department, courses]) =>
  courses.filter((row) => row.과정 === '학사' && row.과목번호 && row.과목명).map((row) => ({
    code: row.과목번호, previousCode: row['과거 과목번호'], title: row.과목명, category: row.구분, department, courseProcess: row.과정,
  })),
)

export const termId = ({ year, term }) => `${year}-${term}`
export const termLabel = ({ year, term }) => term === 'recognized' ? '기이수 인정 학점' : `${year} ${TERM_NAMES[term]}`
export const termIndex = ({ year, term }) => term === 'recognized' ? Number.NEGATIVE_INFINITY : year * 4 + TERM_ORDER.indexOf(term)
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
  [2023, 'spring', [['MAS.10001', '미적분학 I', '기초필수', 9, 'B+'], ['ME.10001', '전공 탐색', '전공필수', 6, 'B0']]],
  [2023, 'fall', [['PH.10041', '일반물리학 I', '기초필수', 8, 'B+'], ['CS.20400', '알고리즘 개론', '전공선택', 7, 'A-']]],
  [2024, 'spring', [['ME.20001', '고체역학', '전공필수', 3, 'A0'], ['CS.20200', '이산구조', '전공선택', 4, 'B+'], ['MAS.10002', '미적분학 II', '기초필수', 6, 'B0']]],
  [2024, 'fall', [['CS.30100', '계산이론', '전공선택', 8, 'B+'], ['ME.20011', '정역학', '전공필수', 6, 'B0']]],
  [2025, 'spring', [['ME.30006', '시스템 모델링', '전공선택', 8, 'B+'], ['HSS.20001', '기술과 사회', '인문사회', 4, 'B0']]],
  [2025, 'fall', [['HSS.20002', '문화의 이해', '인문사회', 8, 'B+'], ['HSS.21000', '디자인의 이해', '자유선택', 3, 'B0']]],
  [2026, 'spring', [['HSS.22000', '융합 프로젝트', '자유선택', 8, 'B0']]],
].map(([year, term, rows]) => makeTerm(year, term, rows.map(([code, title, category, credits, grade]) => ({
  id: code, code, title, category, credits, grade, au: 0,
}))))

sampleHistory[0].courses.push(
  { id: 'sample-pe', code: 'AU.PE', title: '체육 활동', category: '체육 AU', credits: 0, au: 2, grade: 'S' },
  { id: 'sample-lead', code: 'AU.LEAD', title: '인성/리더십 활동', category: '인성/리더십 AU', credits: 0, au: 1, grade: 'S' },
  { id: 'sample-other', code: 'AU.OTHER', title: '기타 활동', category: '교양필수', credits: 0, au: 1, grade: 'S' },
)

const exampleCourse = (code, grade = '') => ({ ...findDesignCourse(code), id: code, grade })
const exampleSlot = (id, category, credits) => ({ id, title: `${category} (과목 미정)`, category, credits, placeholder: true })

function examples() {
  return [
    makeTerm(2026, 'fall', [
      exampleCourse('CS.32000', 'A-'), exampleCourse('CS.33000', 'B+'), exampleCourse('ME.30003', 'A0'),
      exampleCourse('ME.30018'), exampleCourse('HSS.20XX'),
    ]),
    makeTerm(2027, 'spring', [
      exampleCourse('ME.40009'), exampleCourse('CS.34100', 'B+'), exampleSlot('human', '인문사회', 3),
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
