import { makeCodeResolver } from './courseCodes.js'

export const MAX_RESULTS = 5
export const SOURCE_LABEL = 'KAIST 개설과목 정보 (2025–2026)'

const CATEGORY_ORDER = ['기초필수', '전공필수', '전공선택', '인문사회']
const REQUIRED = new Set(['기초필수', '전공필수'])

export function categoryOf(kind) {
  const k = String(kind ?? '')
  return k.startsWith('인문사회') ? '인문사회' : k
}

export function flattenCourses(data) {
  return Object.entries(data)
    .filter(([key]) => key !== '요약')
    .flatMap(([dept, list]) =>
      list.map((c) => ({
        code: c.과목번호,
        previousCode: c['과거 과목번호'],
        title: c.과목명,
        department: dept,
        category: c.구분,
        requirement: categoryOf(c.구분),
        credits: c.학점,
        note: c.비고,
      })),
    )
}

export function lastOfferedYear(note) {
  const text = String(note ?? '')
  const at = text.lastIndexOf('개설')
  const years = (at >= 0 ? text.slice(at) : text).match(/20\d\d/g)
  return years ? Math.max(...years.map(Number)) : null
}

function numberOf(code) {
  const n = parseInt(String(code).split('.')[1], 10)
  return Number.isNaN(n) ? Infinity : n
}

function byCodeAsc(a, b) {
  return numberOf(a.code) - numberOf(b.code) || a.code.localeCompare(b.code)
}

export function recommend({
  data,
  completed = [],
  planned = [],
  needs = [],
  include = [],
  exclude = [],
  requiredCodes = [],
  credits = {},
  plannedCredits = 0,
  max = MAX_RESULTS,
  interest,
  targetTerm,
  retake = false,
}) {
  const rows = flattenCourses(data)
  if (targetTerm === 'summer' || targetTerm === 'winter') {
    return { status: 'empty', message: '선택 학기의 계절학기 개설 자료가 없습니다.', results: [], recommendedCodes: [], notes: [] }
  }
  const resolve = makeCodeResolver(
    rows.map((r) => ({ 과목번호: r.code, '과거 과목번호': r.previousCode })),
  )
  const blocked = new Set([...completed, ...planned, ...exclude].map(resolve))
  const picked = []
  const pickedKeys = new Set()
  const notes = []
  let total = plannedCredits

  const toItem = (row, reasons) => {
    const year = lastOfferedYear(row.note)
    return {
      code: row.code,
      title: row.title,
      credits: row.credits,
      category: row.category,
      requirement: row.requirement,
      department: row.department,
      previousCode: row.previousCode ?? null,
      offering: year ? `과거 개설 · ${year}년` : '개설 정보 없음',
      reasons,
      source: SOURCE_LABEL,
      warnings: ['대상 학기 개설·수강 자격 미확인'],
    }
  }

  const tryAdd = (row, reasons) => {
    if (picked.length >= max) return false
    const key = resolve(row.code)
    if (blocked.has(key) || pickedKeys.has(key)) return false
    if (credits.max != null && total + row.credits > credits.max) return false
    picked.push(toItem(row, reasons))
    pickedKeys.add(key)
    total += row.credits
    return true
  }

  for (const code of requiredCodes) {
    const key = resolve(code)
    const row = rows.find((candidate) => resolve(candidate.code) === key)
    if (row) tryAdd(row, ['계획에 없는 필수 과목'])
  }

  for (const code of include) {
    const key = resolve(code)
    const row = rows.find((r) => resolve(r.code) === key)
    if (!row) {
      notes.push(`${code}은(는) 추천 데이터(2025~2026 개설)에 없어서 넣지 못했어요.`)
      continue
    }
    if (pickedKeys.has(key)) continue
    if (blocked.has(key)) {
      notes.push(`${row.title}(${row.code})은(는) 이미 이수했거나 계획돼 있어 넣지 않았어요.`)
      continue
    }
    if (!tryAdd(row, ['직접 넣은 과목'])) notes.push(`${row.title}은(는) 결과 수 또는 학점 제한으로 제외했습니다.`)
  }

  const orderedNeeds = needs
    .map((need, i) => ({ need, i }))
    .sort((a, b) => CATEGORY_ORDER.indexOf(a.need.category) - CATEGORY_ORDER.indexOf(b.need.category) || a.i - b.i)
    .map(({ need }) => need)

  for (const need of orderedNeeds) {
    if (!(need.missing > 0) || !CATEGORY_ORDER.includes(need.category)) continue
    const isRequired = REQUIRED.has(need.category)
    const label = [need.label, need.dept].filter(Boolean).join(' ')
    const reason = isRequired
      ? `미이수 ${label ? label + ' ' : ''}${need.category}`
      : `${label ? label + ' ' : ''}${need.category} 학점이 ${need.missing}학점 부족`
    const candidates = rows
      .filter((r) => r.requirement === need.category && (!need.dept || r.department === need.dept))
      .sort((a, b) => Number(b.department === interest) - Number(a.department === interest) || byCodeAsc(a, b))
    let added = 0
    for (const row of candidates) {
      if (picked.length >= max) break
      if (!isRequired && added >= need.missing) break
      if (tryAdd(row, [reason])) added += row.credits
    }
  }

  if (credits.min != null && total < credits.min && picked.length > 0) {
    notes.push(`목표 학점 ${credits.min}학점까지 ${credits.min - total}학점이 더 필요해요.`)
  }
  notes.push('선수과목과 OTL 후기 자료 없음')
  if (retake) notes.push('재수강 자격을 확인할 자료가 없어 이미 이수한 과목은 제외합니다.')

  let status = 'ok'
  let message = ''
  if (picked.length === 0) {
    status = 'empty'
    message = '조건에 맞는 추천 과목이 없어요. 조건을 바꿔 보세요. 기존 플랜은 바뀌지 않았어요.'
  } else if (picked.length < max) {
    status = 'few'
    message = `조건에 맞는 후보가 ${picked.length}개뿐이라 그만큼만 보여 드려요.`
  }

  return { status, message, results: picked, recommendedCodes: picked.map((p) => p.code), notes }
}
