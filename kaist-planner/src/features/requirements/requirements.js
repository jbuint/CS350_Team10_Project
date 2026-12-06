import { courseKey as identity, findCatalogCourse } from '../../lib/courseCodes.js'
import { earnsCredit, normalizeGrade } from '../../lib/gpa.js'
import { compareTerms } from '../planner/plannerData.js'
import { completedAttempts } from '../planner/plannerMath.js'

// Graduation requirements by admission year and track (major, double major, minor, ...).
// The rule data comes from the KAIST bulletin; see scripts/build-requirements.mjs.

export const TRACK_KINDS = {
  'primary-major': '주전공',
  'double-major': '복수전공',
  minor: '부전공',
  'intensive-major': '심화전공',
  'special-designated-major': '특별지정전공',
  'interdisciplinary-major': '자유융합전공',
}

export const DEPARTMENTS = {
  9922: '기업가정신부전공프로그램', 23084: '디지털인문사회과학부전공프로그램', 6601: '문화기술학부전공프로그램',
  4181: '과학기술정책학부전공프로그램', 23085: '미래전략부전공프로그램', 24354: 'AI컴퓨팅학과', 24355: 'AI시스템학과',
  24357: 'AI미래학과', 24356: 'AI융합학과', 11481: '기술경영학부', 1197: '산업및시스템공학과', 3301: '금융공학부전공프로그램',
  7382: '경제학부전공프로그램', 3884: '지식재산부전공프로그램', 17884: '융합인재학부', 20184: '반도체시스템공학과',
  20684: '뇌인지과학과', 9948: '인문사회과학부', 20686: '디지털인문사회과학부', 620: '화학과', 623: '물리학과',
  625: '산업디자인학과', 639: '원자력및양자공학과', 701: '생명화학공학과', 709: '건설및환경공학과', 732: '신소재공학과',
  733: '생명과학과', 833: '수리과학과', 850: '바이오및뇌공학과', 9942: '기계공학과', 9944: '항공우주공학과',
  9945: '전산학부', 9947: '전기및전자공학부', 813: '공과대학', 6761: '정보보호대학원',
}

const SPECIAL_NAMES = {
  'special-designated-major.ai': 'AI특별지정전공',
  'special-designated-major.semiconductor': '반도체특별지정전공',
  'interdisciplinary-major.free': '자유융합전공',
}

// Course categories as named in the planner and in transcripts, mapped to the bulletin's category codes.
const CATEGORY_CODES = {
  교양필수: '10', 교필: '10', 공통필수: '11', 전공필수: '12', 전필: '12', 기초필수: '13', 기필: '13',
  전공선택: '30', 전선: '30', 기초선택: '32', 기선: '32', 자유선택: '33', 자선: '33',
  인문사회: 'ZS', 인문사회선택: 'ZS', 인선: 'ZS', 개별연구: '91', 졸업연구: '92', 세미나: '93',
}
// Transcripts write humanities electives as "인선(예일)": 인/사/예 is the area, 핵/융/일 core, fusion or general.
const HUMANITIES_CODES = { 인핵: '35', 인융: '36', 인일: '37', 사핵: '38', 사융: '39', 사일: '40', 예핵: '41', 예융: '42', 예일: '43' }
function humanitiesCode(category) {
  if (!/^(인선|인문사회)/.test(category)) return null
  return HUMANITIES_CODES[category.match(/\((..)\)/)?.[1]] ?? 'ZS'
}
const DEPARTMENT_CODES = Object.fromEntries(Object.entries(DEPARTMENTS).map(([code, name]) => [name, code]))
const SEMESTERS = { spring: 1, summer: 2, fall: 3, winter: 4 }
const termOrder = (year, semester) => year * 4 + semester
const displayText = (value) => String(value ?? '').normalize('NFKC').trim()


export function trackName(track) {
  if (SPECIAL_NAMES[track.id]) return SPECIAL_NAMES[track.id]
  return DEPARTMENTS[track.departmentCode] ?? track.id
}

export function trackLabel(track) {
  return track.kind === 'special-designated-major' || track.kind === 'interdisciplinary-major'
    ? trackName(track) : `${trackName(track)} ${TRACK_KINDS[track.kind]}`
}

// Settings a track needs before its rules can be looked up (the newest choice comes last).
export const defaultSettings = (track) => {
  const entries = Object.entries(track?.settings ?? {})
  return entries.length ? Object.fromEntries(entries.map(([key, options]) => [key, options.at(-1).value])) : undefined
}

const trackKey = ({ id, settings }) => (settings ? `${id}#${Object.values(settings)[0]}` : id)

// An intensive major follows the requirement version picked for the primary major.
const keyFor = (item, primary) => (item.id.startsWith('intensive-major.') && !item.settings && primary?.settings
  ? trackKey({ id: item.id, settings: primary.settings }) : trackKey(item))

// Profile rules: one primary major, at most one intensive and one interdisciplinary major,
// an intensive major only in the primary major's department, and no double major or minor there.
export function profileProblems(profile, tracks) {
  const problems = []
  const chosen = profile.tracks.map((item) => tracks.find((track) => track.id === item.id)).filter(Boolean)
  if (chosen.length !== profile.tracks.length) problems.push('알 수 없는 전공이 있어요.')
  if (new Set(profile.tracks.map((item) => item.id)).size !== profile.tracks.length) problems.push('같은 전공은 한 번만 선택해 주세요.')
  const of = (kind) => chosen.filter((track) => track.kind === kind)
  const [primary] = of('primary-major')
  if (!primary) problems.push('주전공을 골라 주세요.')
  if (of('primary-major').length > 1) problems.push('주전공은 하나만 고를 수 있어요.')
  if (of('intensive-major').length > 1) problems.push('심화전공은 하나만 고를 수 있어요.')
  if (of('interdisciplinary-major').length > 1) problems.push('자유융합전공은 하나만 고를 수 있어요.')
  if (primary) {
    if (chosen.some((track) => ['double-major', 'minor'].includes(track.kind) && track.departmentCode === primary.departmentCode)) {
      problems.push('주전공 학과는 복수전공이나 부전공으로 고를 수 없어요.')
    }
    if (of('intensive-major').some((track) => track.departmentCode !== primary.departmentCode)) {
      problems.push('심화전공은 주전공과 같은 학과만 고를 수 있어요.')
    }
  }
  if (profile.tracks.length > 6) problems.push('추가 전공은 5개까지 고를 수 있어요.')
  if (profile.admissionYear < 2016 || profile.admissionYear > 2026) problems.push('2016~2026학번만 지원해요.')
  return problems
}

// Resolves the rule sets that apply to a profile, in display order.
function primaryKey(profile, primary) {
  const hasDouble = profile.tracks.some((item) => item.id.startsWith('double-major.'))
  return [trackKey(primary), profile.admissionYear, Number(hasDouble), Number(Boolean(profile.special))].join('|')
}

export function requirementsFor(profile, data) {
  const primary = profile.tracks.find((item) => item.id.startsWith('primary-major.'))
  if (!primary) return []
  const year = profile.admissionYear
  const base = data.primary[primaryKey(profile, primary)]
  const others = profile.tracks.filter((item) => item !== primary)
    .map((item) => data.other[[keyFor(item, primary), year].join('|')])
  // The intensive major's category replaces the primary major's own.
  const intensive = profile.tracks.some((item) => item.id.startsWith('intensive-major.')
    && data.other[[keyFor(item, primary), year].join('|')] !== undefined)
  return [base, ...others].filter((index) => index !== undefined)
    .flatMap((index) => data.sets[index])
    .filter((category) => !(intensive && category.title.startsWith('주전공 (')))
    .map((category) => ({
      ...category,
      rules: category.rules.map((ruleIndex) => {
        const rule = data.rules[ruleIndex]
        return {
          ...rule,
          scope: data.scopes[rule.scope],
          checks: (rule.checks ?? []).map((check) => ({ ...check, scope: data.scopes[check.scope] })),
        }
      }),
    }))
}

function prefixDepartments(catalog) {
  const counts = new Map()
  for (const course of catalog) {
    const prefix = String(course.code).split('.')[0]
    const code = DEPARTMENT_CODES[course.department]
    if (!code) continue
    const tally = counts.get(prefix) ?? new Map()
    tally.set(code, (tally.get(code) ?? 0) + 1)
    counts.set(prefix, tally)
  }
  return new Map([...counts].map(([prefix, tally]) => [prefix, [...tally].sort((a, b) => b[1] - a[1])[0][0]]))
}

export function courseFacts(course, prefixes, semester) {
  const record = findCatalogCourse(course.code)
  const code = displayText(record?.code ?? course.code).toUpperCase()
  const categoryCode = (label) => {
    const key = displayText(label).replace(/\s/g, '')
    return CATEGORY_CODES[key] ?? humanitiesCode(key)
  }
  return {
    code,
    departmentCode: DEPARTMENT_CODES[course.department] ?? DEPARTMENT_CODES[record?.department]
      ?? prefixes.get(code.split('.')[0]) ?? null,
    categoryCode: categoryCode(course.category) ?? categoryCode(record?.category),
    credits: Number(course.credits) || 0,
    au: Number(course.au) || 0,
    courseTypeCode: course.courseTypeCode ?? ((course.courseProcess ?? record?.courseProcess) === '대학원' ? '8' : '0'),
    isMutuallyRecognized: course.isMutuallyRecognized === true,
    subtitle: displayText(course.topic ?? course.subtitle),
    subtitleCode: displayText(course.topicCode ?? course.subtitleCode),
    term: Number.isInteger(semester?.year) && SEMESTERS[semester.term]
      ? termOrder(semester.year, SEMESTERS[semester.term]) : null,
  }
}

const list = (value) => (Array.isArray(value) ? value.flat(Infinity) : [value])

function matchesQuery(query, facts) {
  if (Array.isArray(query)) return query.some((item) => matchesQuery(item, facts))
  if (!query || typeof query !== 'object') return false
  return Object.entries(query).every(([key, value]) => {
    switch (key) {
      case 'subjectCode': return list(value).some((item) => {
        const code = typeof item === 'string' ? item : item?.subjectCode
        if (!code || identity(code) !== identity(facts.code)) return false
        return typeof item === 'string' || Object.entries(item)
          .every(([field, constraint]) => field === 'subjectCode' || matchesQuery({ [field]: constraint }, facts))
      })
      case 'departmentCode': return list(value).includes(facts.departmentCode)
      case 'subjectCategoryCode': return list(value).includes(facts.categoryCode)
      case 'courseTypeCode': return list(value).includes(facts.courseTypeCode)
      case 'isMutuallyRecognized': return value === facts.isMutuallyRecognized
      case 'subjectCodePrefix': return facts.code.startsWith(value)
      case 'subjectCodeSerial': return Number(facts.code.split('.')[1]) >= (value.min ?? 0)
        && Number(facts.code.split('.')[1]) <= (value.max ?? Infinity)
      case 'termOnOrAfter': return facts.term !== null && facts.term >= termOrder(value.year, Number(value.semester))
      case 'termOnOrBefore': return facts.term !== null && facts.term <= termOrder(value.year, Number(value.semester))
      case 'subtitle': return Boolean(facts.subtitle) && list(value).some((item) => displayText(item) === facts.subtitle)
      case 'subtitleCode': return Boolean(facts.subtitleCode) && list(value).some((item) => displayText(item) === facts.subtitleCode)
      default: return false
    }
  })
}

function eligible(rule, facts) {
  if (!rule) return false
  const excluded = rule.except && list(rule.except).some((query) => matchesQuery(query, facts))
  return !excluded && matchesQuery(rule.query, facts)
}

const amount = (measure, facts) => (measure === 'count' ? 1 : measure === 'activityUnits' ? facts.au : facts.credits)

// Adds up the courses a scope accepts. Each course counts once, and slot limits cap what a slot can take.
// Returns the amount, the keys of the courses that were counted, and how much each slot took.
function measureScope(scope, measure, courses) {
  const used = new Set()
  function takeSlot(slot, name = slot.name, note = slot.note) {
    const limit = slot.limit ?? {}
    const cap = (value) => (limit.credits === undefined ? value : Math.min(value, limit.credits))
    const part = { name, note, limit, keys: [] }
    if (slot.children) {
      // A child that names its courses (URP(A)) takes them before a broad one (개별연구 = any research course).
      const children = slot.children.filter(Boolean)
      const named = (child) => Boolean(child.eligible?.query?.subjectCode)
      const taken = new Map([...children.filter(named), ...children.filter((child) => !named(child))]
        .map((child) => [child, takeSlot(child)]))
      part.children = children.map((child) => taken.get(child))
      part.keys = part.children.flatMap((child) => child.keys)
      part.value = cap(part.children.reduce((sum, child) => sum + child.value, 0))
      return part
    }
    let taken = 0
    for (const { facts, key } of courses) {
      if (limit.credits !== undefined && taken >= limit.credits) break
      if (limit.count !== undefined && part.keys.length >= limit.count) break
      if (used.has(key) || !eligible(slot.eligible, facts)) continue
      const contribution = amount(measure, facts)
      if (!contribution) continue
      used.add(key)
      part.keys.push(key)
      taken += contribution
    }
    part.value = cap(taken)
    return part
  }
  const parts = scope.map((item) => (item.kind === 'slot'
    ? takeSlot(item.slot)
    : takeSlot({ eligible: item.eligible }, item.name, item.note)))
  return { value: parts.reduce((sum, part) => sum + part.value, 0), keys: [...used], parts }
}

function measureRule(measure, scope, courses) {
  // The total-credit rule has no scope: it counts every course.
  if (!scope.length) {
    return {
      value: courses.reduce((sum, { facts }) => sum + amount(measure, facts), 0),
      keys: courses.filter(({ facts }) => amount(measure, facts) > 0).map(({ key }) => key),
    }
  }
  return measureScope(scope, measure, courses)
}

export const courseKey = (semester, course) => `${semester.id}:${course.id ?? course.code}`

// 개별연구, 졸업연구, 세미나 (course numbers from 90000) can be taken for credit more than once.

function entriesForPlan(semesters, prefixes, completedCodes) {
  const unique = new Map()
  for (const semester of [...semesters].sort(compareTerms)) {
    for (const course of semester.courses) {
      const code = identity(course.code)
      if (course.placeholder || !code || completedCodes.has(code) || unique.has(code)
          || (normalizeGrade(course.grade) !== null && !earnsCredit(course.grade))) continue
      unique.set(code, { key: courseKey(semester, course), facts: courseFacts(course, prefixes, semester) })
    }
  }
  return [...unique.values()]
}

// Course codes a scope names one by one, such as the single lab a check asks for.
function namedCodes(scope = []) {
  const fromQuery = (query) => list(query?.subjectCode ?? [])
    .map((item) => (typeof item === 'string' ? item : item?.subjectCode)).filter(Boolean)
  const fromSlot = (slot) => (slot.children
    ? slot.children.filter(Boolean).flatMap(fromSlot)
    : fromQuery(slot.eligible?.query))
  return [...new Set(scope.flatMap((item) => (item.kind === 'slot' ? fromSlot(item.slot) : fromQuery(item.eligible?.query))))]
}

// A count requirement that names exactly as many courses as it needs: the ones not yet taken or planned
// are required courses in the sense of FR-4.6 (uniquely determined).
function missingCourses(measure, max, scope, counted, codeOf) {
  if (measure !== 'count') return []
  const names = namedCodes(scope)
  if (!names.length || names.length > max) return []
  const covered = new Set(counted.map((key) => identity(codeOf.get(key) ?? '')))
  return names.filter((code) => !covered.has(identity(code)))
}

// Slot-by-slot breakdown, so the panel can show what each part of a rule took and its cap.
function slotProgress(before = [], after = []) {
  return after.map((part, i) => ({
    name: part.name,
    note: part.note,
    limit: part.limit,
    done: before[i]?.value ?? 0,
    planned: Math.max(0, part.value - (before[i]?.value ?? 0)),
    courses: part.keys,
    ...(part.children && { children: slotProgress(before[i]?.children, part.children) }),
  }))
}

function progress(measure, max, scope, done, all) {
  const before = measureRule(measure, scope, done)
  const after = measureRule(measure, scope, all)
  return {
    measure,
    required: max,
    done: before.value,
    planned: Math.max(0, after.value - before.value),
    courses: after.keys,
    slots: slotProgress(before.parts, after.parts),
  }
}

// Totals such as "전공과목 합계" add up courses other rules in the category already counted.
const isTotal = (rule) => !rule.scope.length || rule.title.endsWith('합계')

// Progress for each rule: done counts completed courses, planned is what the planned semesters add on top.
// Within a category a course counts toward one rule only (기초필수 or 기초선택, 전공필수 or 전공선택).
// usage maps a course key to where the student wants it used (오리랑's 과목 사용처):
// a track category title such as "복수전공 (전산학부)" keeps the course out of every other track,
// and 'none' leaves it only in the total-credit rule, as a free elective.
export const isTrackCategory = (title) => /^.+ \(.+\)$/.test(title)

export function evaluate(profile, history, semesters, data, catalog = [], usage = {}) {
  const prefixes = prefixDepartments(catalog)
  // completedAttempts keeps every passing attempt of research and seminar courses, and the latest attempt of others.
  const done = completedAttempts(history)
    .map(({ semester, course }) => ({ key: courseKey(semester, course), facts: courseFacts(course, prefixes, semester) }))
  const doneCodes = new Set(done.map(({ facts }) => identity(facts.code)))
  const planned = entriesForPlan(semesters, prefixes, doneCodes)
  const all = [...done, ...planned]
  const codeOf = new Map(all.map(({ key, facts }) => [key, facts.code]))
  return requirementsFor(profile, data).map((category) => {
    const used = new Set()
    const free = (courses) => courses.filter(({ key }) => !used.has(key))
    const track = isTrackCategory(category.title)
    const allowed = (rule) => ({ key }) => {
      const choice = usage[key]
      if (!choice) return true
      if (choice === 'none') return !rule.scope.length
      return !track || choice === category.title
    }
    return {
      title: category.title,
      rules: category.rules.map((rule) => {
        const ok = allowed(rule)
        const [ruleDone, ruleAll] = (isTotal(rule) ? [done, all] : [free(done), free(all)])
          .map((courses) => courses.filter(ok))
        const measured = progress(rule.measure, rule.max, rule.scope, ruleDone, ruleAll)
        const result = {
          title: rule.title,
          note: rule.note,
          ...measured,
          missingCourses: missingCourses(rule.measure, rule.max, rule.scope, measured.courses, codeOf),
          checks: rule.checks.map((check) => {
            const checked = progress(check.measure, check.max, check.scope, ruleDone, ruleAll)
            return {
              label: check.label,
              note: check.note,
              ...checked,
              missingCourses: missingCourses(check.measure, check.max, check.scope, checked.courses, codeOf),
            }
          }),
        }
        if (!isTotal(rule)) result.courses.forEach((key) => used.add(key))
        return result
      }),
    }
  })
}

// Which track rules each course counts toward, for the labels on course cards.
// Common and general-education rules are left out because almost every course would carry one.
export function recognitions(categories) {
  const labels = new Map()
  for (const category of categories) {
    const track = category.title.match(/^(.+?) \((.+)\)$/)
    if (!track) continue
    // Totals repeat what the narrower rules already say, so they get a label only when nothing else did.
    const narrow = category.rules.filter((rule) => !rule.title.endsWith('합계'))
    const counted = new Set(narrow.flatMap((rule) => rule.courses))
    for (const rule of category.rules) {
      const total = rule.title.endsWith('합계')
      const name = total ? '전공' : rule.title
      for (const key of rule.courses) {
        if (total && counted.has(key)) continue
        const list = labels.get(key) ?? []
        list.push(`${track[2]} ${track[1].replace('주전공 + ', '')} ${name}`)
        labels.set(key, list)
      }
    }
  }
  return labels
}

// Tracks the profile picked that have no rules for its admission year.
export function unavailableTracks(profile, data) {
  const primary = profile.tracks.find((item) => item.id.startsWith('primary-major.'))
  return profile.tracks.filter((item) => {
    if (item === primary) return data.primary[primaryKey(profile, primary)] === undefined
    return data.other[[keyFor(item, primary), profile.admissionYear].join('|')] === undefined
  })
}

// The saved academic profile keeps one extra track for the rest of the app (recommendations, GPA),
// plus the full track list used here. Older profiles without the list are converted from the single track.
const PROFILE_KINDS = {
  'double-major': 'double', minor: 'minor', 'intensive-major': 'advanced',
  'special-designated-major': 'special', 'interdisciplinary-major': 'fusion',
}

export function fromAcademicProfile(profile, tracks) {
  if (!profile) return null
  if (profile.tracks?.length) return { admissionYear: profile.admissionYear, special: profile.special === true, tracks: profile.tracks }
  const find = (kind, name) => tracks.find((track) => track.kind === kind && DEPARTMENTS[track.departmentCode] === name)
  const primary = find('primary-major', profile.major)
  if (!primary) return null
  const extra = {
    double: find('double-major', profile.secondaryMajor),
    minor: find('minor', profile.secondaryMajor),
    advanced: find('intensive-major', profile.major),
  }[profile.track]
  const withSettings = (track) => {
    const settings = defaultSettings(track)
    return settings ? { id: track.id, settings } : { id: track.id }
  }
  return { admissionYear: profile.admissionYear, special: false, tracks: [primary, extra].filter(Boolean).map(withSettings) }
}

export function toAcademicProfile(graduation, tracks) {
  const byId = new Map(tracks.map((track) => [track.id, track]))
  const chosen = graduation.tracks.map((item) => byId.get(item.id)).filter(Boolean)
  const primary = chosen.find((track) => track.kind === 'primary-major')
  const extra = chosen.find((track) => track.kind === 'double-major') ?? chosen.find((track) => track.kind !== 'primary-major')
  const track = extra ? PROFILE_KINDS[extra.kind] : 'none'
  return {
    admissionYear: graduation.admissionYear,
    major: DEPARTMENTS[primary.departmentCode],
    track,
    secondaryMajor: ['double', 'minor'].includes(track) ? DEPARTMENTS[extra.departmentCode] : null,
    tracks: graduation.tracks,
    ...(graduation.special && { special: true }),
  }
}

// Required courses (named one by one in the bulletin) that are neither completed nor planned.
export function requiredMissing(categories) {
  return [...new Set(categories.flatMap((category) => category.rules.flatMap((rule) => [
    ...rule.missingCourses, ...rule.checks.flatMap((check) => check.missingCourses),
  ])))]
}

// What the planned changes add, rule by rule, comparing two evaluations of the same profile.
// Totals are left out when a narrower rule of the same category already moved; 공통 only shows its total.
export function changesBetween(before, after) {
  return after.flatMap((category, i) => {
    const moved = category.rules.map((rule, j) => ({ rule, previous: before[i].rules[j] }))
      .filter(({ rule, previous }) => rule.done + rule.planned > previous.done + previous.planned)
    if (category.title === '공통') return []
    const narrow = moved.filter(({ rule }) => !rule.title.endsWith('합계'))
    const track = category.title.match(/^(.+?) \((.+)\)$/)
    return (narrow.length ? narrow : moved).map(({ rule, previous }) => ({
      name: `${track ? `${track[2]} ` : ''}${rule.title}`,
      unit: { credits: '학점', count: '과목', activityUnits: 'AU' }[rule.measure],
      filled: Math.min(rule.required, rule.done + rule.planned) - Math.min(rule.required, previous.done + previous.planned),
      reached: Math.min(rule.required, rule.done + rule.planned),
      required: rule.required,
      left: Math.max(0, rule.required - rule.done - rule.planned),
    })).filter((change) => change.filled > 0)
  })
}
