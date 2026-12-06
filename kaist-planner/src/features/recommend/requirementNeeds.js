import { catalog } from '../planner/plannerData.js'
import { changesBetween, evaluate, fromAcademicProfile } from '../requirements/requirements.js'
import ruleData from '../requirements/rules.json' with { type: 'json' }

const POOL = '__candidates__'
const BTM = '기술경영학부'
const KINDS = [[/^전공필수/, '전공필수'], [/^전공선택/, '전공선택'], [/^기초필수$/, '기초필수'], [/^인문사회/, '인문사회']]

const kindOf = (title) => KINDS.find(([pattern]) => pattern.test(title))?.[1] ?? null
const missingOf = (item) => Math.max(0, item.required - item.done - item.planned)
const poolCodes = (item) => item.courses.filter((key) => key.startsWith(`${POOL}:`)).map((key) => key.slice(POOL.length + 1))

export function requirementNeeds({ academicProfile, history, semesters, target, rows }) {
  const graduation = fromAcademicProfile(academicProfile, ruleData.tracks)
  if (!graduation) return null
  const own = evaluate(graduation, history, semesters, ruleData, catalog)
  if (!own.length) return null
  const pool = {
    id: POOL, year: target.year, term: target.term,
    courses: rows.map((row) => ({
      id: row.code, code: row.code, title: row.title, category: row.category, department: row.department,
      credits: row.credits, au: row.au ?? 0, courseProcess: '학사',
    })),
  }
  const withPool = evaluate(graduation, history, [...semesters, pool], ruleData, catalog)
  const credits = new Map(rows.map((row) => [row.code, Number(row.credits) || 0]))
  const creditsOf = (code) => credits.get(code) ?? 0
  const lateElective = academicProfile.major === BTM && academicProfile.admissionYear >= 2026
  const needs = []
  own.forEach((category, i) => {
    const match = category.title.match(/^(.+?) \((.+)\)$/)
    category.rules.forEach((rule, j) => {
      const category2 = kindOf(rule.title)
      if (!category2 || rule.title.endsWith('합계')) return
      const base = {
        category: category2, label: match?.[1], dept: match?.[2],
        ...(rule.title !== category2 && { name: rule.title }),
        ...(lateElective && match?.[1] === '주전공' && rule.title === '전공선택' && { late: true }),
      }
      const ranked = withPool[i].rules[j]
      // Credits the rule still lacks that its own checks will already fill, so the rule does not ask for them twice.
      let coveredByChecks = 0
      rule.checks.forEach((check, k) => {
        const missing = missingOf(check)
        const codes = poolCodes(ranked.checks[k])
        if (missing > 0 && codes.length) {
          needs.push({ ...base, name: check.label, missing, codes, ...(check.measure === 'count' && { count: missing }) })
          coveredByChecks += check.measure === 'count' ? missing * Math.min(...codes.map(creditsOf)) : missing
        }
      })
      const missing = missingOf(rule) - coveredByChecks
      const codes = poolCodes(ranked)
      if (rule.measure === 'credits' && missing > 0 && codes.length) needs.push({ ...base, missing, codes })
    })
  })
  return needs
}

// What adding one course to the target term changes in the bulletin requirements, e.g. "전산학부 전공필수 18/19".
export function afterAddingCourse({ academicProfile, history, semesters, target, course, usage }) {
  const graduation = fromAcademicProfile(academicProfile, ruleData.tracks)
  if (!graduation) return null
  const added = { id: `preview:${course.code}`, code: course.code, title: course.title, category: course.category,
    department: course.department, credits: course.credits, au: course.au ?? 0, courseProcess: '학사' }
  const withCourse = semesters.some((semester) => semester.id === target.id)
    ? semesters.map((semester) => (semester.id === target.id ? { ...semester, courses: [...semester.courses, added] } : semester))
    : [...semesters, { ...target, courses: [...(target.courses ?? []), added] }]
  const changes = changesBetween(
    evaluate(graduation, history, semesters, ruleData, catalog, usage),
    evaluate(graduation, history, withCourse, ruleData, catalog, usage),
  ).map((change) => `${change.name} ${change.reached}/${change.required}`)
  return changes.length ? `담으면 ${changes.join(' · ')}` : null
}
