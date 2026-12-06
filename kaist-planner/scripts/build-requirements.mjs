// Usage: node scripts/build-requirements.mjs <rules dump .json> [extra track rules .json ...]
// Turns the saved requirement rules into src/features/requirements/rules.json.
// Identical rule sets are stored once, and known differences from the KAIST bulletin are corrected here.
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const [file, ...extras] = process.argv.slice(2)
const dump = JSON.parse(readFileSync(file, 'utf8'))
// Extra files hold track rules saved separately (keyed like dump.other) and replace those entries.
for (const extra of extras) Object.assign(dump.other, JSON.parse(readFileSync(extra, 'utf8')))

// Checked against the 2026 bulletin (학사과정 교과목 이수요건, 항공우주공학과 이수요건).
const corrections = [
  {
    note: '2016~2022학번 졸업이수학점은 136학점 (138학점은 2023학번부터)',
    applies: ({ year }) => year <= 2022,
    fix: (categories) => setMax(categories, '공통', '졸업 이수 학점', 136),
  },
  {
    note: '항공우주공학과 2016학번 이후 전공필수 21학점, 전공선택 21학점',
    applies: ({ track }) => track === 'primary-major.ae',
    fix: (categories) => {
      setMax(categories, '주전공', '전공필수', 21)
      setMax(categories, '주전공', '전공선택', 21)
    },
  },
  {
    note: '항공우주공학과 복수전공 전공필수 21학점',
    applies: ({ track }) => track === 'double-major.ae',
    fix: (categories) => setMax(categories, '복수전공', '전공필수', 21),
  },
]

function setMax(categories, categoryPrefix, ruleTitle, max) {
  for (const category of categories) {
    if (!category.title.startsWith(categoryPrefix)) continue
    for (const rule of category.rules) if (rule.title === ruleTitle) rule.max = max
  }
}

// Rule sets repeat across years and tracks, so scopes, rules and sets are each stored once and referenced by index.
function pool() {
  const items = []
  const index = new Map()
  return {
    items,
    add(value) {
      const key = JSON.stringify(value)
      if (!index.has(key)) {
        index.set(key, items.length)
        items.push(value)
      }
      return index.get(key)
    },
  }
}
const scopes = pool()
const rules = pool()
const sets = pool()
const compact = (object) => Object.fromEntries(Object.entries(object).filter(([, value]) => value !== null && value !== undefined))
function store(categories) {
  return sets.add(categories.map((category) => compact({
    title: category.title,
    rules: category.rules.map((rule) => rules.add(compact({
      title: rule.title,
      note: rule.note,
      measure: rule.measure,
      max: rule.max,
      scope: scopes.add(rule.scope),
      checks: rule.checks.length ? rule.checks.map((check) => compact({
        label: check.label, note: check.note, measure: check.measure, max: check.max, scope: scopes.add(check.scope),
      })) : undefined,
    }))),
  })))
}

function corrected(categories, context) {
  for (const correction of corrections) if (correction.applies(context)) correction.fix(categories)
  return categories
}

const primary = {}
for (const [key, categories] of Object.entries(dump.primary)) {
  const [variant, year] = key.split('|')
  primary[key] = store(corrected(categories, { track: variant.split('#')[0], year: Number(year) }))
}
const other = {}
for (const [key, categories] of Object.entries(dump.other)) {
  const [variant, year] = key.split('|')
  other[key] = store(corrected(categories, { track: variant.split('#')[0], year: Number(year) }))
}

const out = {
  source: 'KAIST 학사요람 (bulletin.kaist.ac.kr)',
  years: [2016, 2026],
  tracks: dump.tracks,
  corrections: corrections.map(({ note }) => note),
  scopes: scopes.items,
  rules: rules.items,
  sets: sets.items,
  primary,
  other,
}
const target = fileURLToPath(new URL('../src/features/requirements/rules.json', import.meta.url))
writeFileSync(target, `${JSON.stringify(out)}\n`)
console.log(`${target}: ${sets.items.length} sets, ${rules.items.length} rules, ${scopes.items.length} scopes, ${Object.keys(primary).length + Object.keys(other).length} entries`)
