import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { catalog, categoryName, normalizeCode } from '../planner/plannerData.js'
import { flattenCourses } from './recommend.js'
import publishedCourses from './recommendCourses.json'

const ALL = 'all'
const MAX_RESULTS = 40
const knownCredits = new Map()
for (const course of flattenCourses(publishedCourses)) {
  const code = normalizeCode(course.code)
  const previous = knownCredits.get(code)
  if (Number.isFinite(course.credits)) {
    knownCredits.set(code, previous === undefined || previous === course.credits ? course.credits : null)
  }
}
const SEARCH_ROWS = catalog.map((course) => ({ ...course, referenceCredits: knownCredits.get(normalizeCode(course.code)) }))
const CREDIT_CHOICES = [...new Set([...knownCredits.values()].filter(Number.isFinite))].sort((a, b) => a - b)
  .map((credit) => `${credit}학점`)
const CATEGORY_ORDER = ['전공필수', '전공선택', '기초필수', '기초선택', '인문사회', '자유선택', '교양필수']

const CATEGORIES = [...new Set(catalog.map((course) => categoryName(course.category)))]
  .sort((a, b) => {
    const left = CATEGORY_ORDER.indexOf(a)
    const right = CATEGORY_ORDER.indexOf(b)
    return (left < 0 ? 99 : left) - (right < 0 ? 99 : right) || a.localeCompare(b)
  })
const DEPARTMENTS = [...new Set(catalog.map((course) => course.department))].sort((a, b) => a.localeCompare(b))

function filterCatalog(rows, { query, category = ALL, department = ALL, credit = ALL, usedCodes = [] }) {
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  if (tokens.length === 0 && category === ALL && department === ALL && credit === ALL) return []
  const used = new Set(usedCodes)
  return rows.filter((course) => (
    !used.has(normalizeCode(course.code))
    && (category === ALL || categoryName(course.category) === category)
    && (department === ALL || course.department === department)
    && (credit === ALL || `${course.referenceCredits}학점` === credit)
    && tokens.every((token) => [course.title, course.code, course.previousCode, course.category, course.department,
      normalizeCode(course.code)].some((field) => String(field ?? '').toLowerCase().includes(token)))
  )).slice(0, MAX_RESULTS)
}

function Filter({ label, allLabel, items, value, onChange }) {
  const options = [{ value: ALL, label: `${label}: ${allLabel}` }, ...items.map((item) => ({ value: item, label: item }))]
  return (
    <Select items={options} value={value} onValueChange={(next) => { if (next) onChange(next) }}>
      <SelectTrigger size="sm" className="w-auto max-w-[170px]" aria-label={`${label} 필터`}><SelectValue /></SelectTrigger>
      <SelectContent>
        {options.map((option) => <SelectItem value={option.value} key={option.value}>{option.label}</SelectItem>)}
      </SelectContent>
    </Select>
  )
}

export default function CourseSearch({ usedCodes, onAdd }) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState(ALL)
  const [department, setDepartment] = useState(ALL)
  const [credit, setCredit] = useState(ALL)
  const [submitting, setSubmitting] = useState(false)
  const [chosen, setChosen] = useState(null)
  const [amount, setAmount] = useState('3')
  const [unit, setUnit] = useState('credits')
  const [passFail, setPassFail] = useState(false)

  const matches = useMemo(
    () => filterCatalog(SEARCH_ROWS, { query, category, department, credit, usedCodes }),
    [query, category, department, credit, usedCodes],
  )
  const quantity = Number(amount)
  const ready = chosen && amount !== '' && Number.isFinite(quantity) && quantity > 0 && quantity <= 30
  const searching = query.trim() !== '' || category !== ALL || department !== ALL || credit !== ALL

  function choose(course) {
    setChosen(course)
    setAmount(course.referenceCredits == null ? '' : String(course.referenceCredits))
    setUnit('credits')
    setPassFail(false)
  }

  async function submit(event) {
    event.preventDefault()
    if (!ready || submitting) return
    setSubmitting(true)
    try {
      const { code, previousCode, title, category, department, courseProcess } = chosen
      if (await onAdd({
        code, previousCode, title, category, department, courseProcess,
        credits: unit === 'credits' ? quantity : 0,
        au: unit === 'au' ? quantity : 0,
        passFail: passFail || unit === 'au',
      })) {
        setChosen(null)
        setQuery('')
      }
    } finally {
      setSubmitting(false)
    }
  }

  const unitItems = [{ value: 'credits', label: '학점' }, { value: 'au', label: 'AU' }]

  return (
    <div className="flex flex-col gap-2">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input
          value={query}
          onChange={(event) => { setQuery(event.target.value); setChosen(null) }}
          placeholder="과목명, 학수번호"
          aria-label="과목 검색"
          className="h-10 pl-9"
        />
      </div>
      <div className="flex flex-wrap gap-1.5">
        <Filter label="학점" allLabel="전체" items={CREDIT_CHOICES} value={credit} onChange={(next) => { setCredit(next); setChosen(null) }} />
        <Filter label="구분" allLabel="전체" items={CATEGORIES} value={category} onChange={(next) => { setCategory(next); setChosen(null) }} />
        <Filter label="학과" allLabel="전체" items={DEPARTMENTS} value={department} onChange={(next) => { setDepartment(next); setChosen(null) }} />
      </div>

      {chosen && (
        <form onSubmit={submit} className="flex flex-col gap-2 rounded-lg border border-border bg-card p-3">
          <div className="flex flex-col">
            <strong className="text-[14px] leading-[1.45] font-bold">{chosen.title}</strong>
            <span className="text-[12px] leading-[1.45] text-muted-foreground">{chosen.code} · {chosen.category} · {chosen.department}</span>
          </div>
          <p className="text-[12px] leading-[1.45] text-muted-foreground">{chosen.referenceCredits == null ? '학점 자료 없음 · 실제 학점 또는 AU 입력' : '2025–2026 학점 자료 기준 · 이번 학기의 학점을 확인해 주세요.'}</p>
          <div className="flex items-center gap-2">
            <Input
              type="number" min="1" max="30" step="1" value={amount} aria-label="학점 또는 AU"
              onChange={(event) => setAmount(event.target.value)} className="w-20"
            />
            <Select items={unitItems} value={unit} onValueChange={(next) => { if (next) setUnit(next) }}>
              <SelectTrigger className="w-24" aria-label="단위"><SelectValue /></SelectTrigger>
              <SelectContent>
                {unitItems.map((item) => <SelectItem value={item.value} key={item.value}>{item.label}</SelectItem>)}
              </SelectContent>
            </Select>
            {unit === 'credits' && (
              <label className="flex items-center gap-1.5 text-[12px] leading-[1.45]">
                <input type="checkbox" checked={passFail} onChange={(event) => setPassFail(event.target.checked)} />
                S/U(P/F) 과목
              </label>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setChosen(null)}>다른 과목 고르기</Button>
            <Button type="submit" disabled={!ready || submitting}>담기</Button>
          </div>
        </form>
      )}

      {!chosen && !searching && <p className="text-[12px] leading-[1.45] text-muted-foreground">과목명이나 학수번호를 입력하거나 필터를 골라 보세요.</p>}
      {!chosen && searching && matches.length === 0 && <p className="text-[12px] leading-[1.45] text-muted-foreground">맞는 과목이 없어요.</p>}
      {!chosen && matches.length > 0 && (
        <ul className="flex max-h-72 flex-col overflow-y-auto rounded-lg border border-border">
          {matches.map((course, index) => (
            <li key={`${course.code}-${course.department}-${index}`} className="border-b border-border last:border-b-0">
              <button type="button" onClick={() => choose(course)} className="flex w-full flex-col px-3 py-2 text-left hover:bg-muted">
                <strong className="text-[14px] leading-[1.45] font-bold">{course.title}</strong>
                <small className="text-[12px] leading-[1.45] text-muted-foreground">{course.code} · {course.category} · {course.department}{course.referenceCredits == null ? '' : ` · ${course.referenceCredits}학점`}</small>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
