import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { catalog, categoryName, normalizeCode } from '../planner/plannerData.js'

const ALL = 'all'
const MAX_RESULTS = 40
const CATEGORY_ORDER = ['전공필수', '전공선택', '기초필수', '기초선택', '인문사회', '자유선택', '교양필수']

const CATEGORIES = [...new Set(catalog.map((course) => categoryName(course.category)))]
  .sort((a, b) => {
    const left = CATEGORY_ORDER.indexOf(a)
    const right = CATEGORY_ORDER.indexOf(b)
    return (left < 0 ? 99 : left) - (right < 0 ? 99 : right) || a.localeCompare(b)
  })
const DEPARTMENTS = [...new Set(catalog.map((course) => course.department))].sort((a, b) => a.localeCompare(b))

export function filterCatalog(rows, { query, category = ALL, department = ALL, usedCodes = [] }) {
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  if (tokens.length === 0 && category === ALL && department === ALL) return []
  const used = new Set(usedCodes)
  return rows.filter((course) => (
    !used.has(normalizeCode(course.code))
    && (category === ALL || categoryName(course.category) === category)
    && (department === ALL || course.department === department)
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
  const [chosen, setChosen] = useState(null)
  const [amount, setAmount] = useState('3')
  const [unit, setUnit] = useState('credits')
  const [passFail, setPassFail] = useState(false)

  const matches = useMemo(
    () => filterCatalog(catalog, { query, category, department, usedCodes }),
    [query, category, department, usedCodes],
  )
  const quantity = Number(amount)
  const ready = chosen && amount !== '' && Number.isFinite(quantity) && quantity > 0 && quantity <= 30
  const searching = query.trim() !== '' || category !== ALL || department !== ALL

  function choose(course) {
    setChosen(course)
    setAmount('3')
    setUnit('credits')
    setPassFail(false)
  }

  function submit(event) {
    event.preventDefault()
    if (!ready) return
    onAdd({
      ...chosen,
      credits: unit === 'credits' ? quantity : 0,
      au: unit === 'au' ? quantity : 0,
      passFail: passFail || unit === 'au',
    })
    setChosen(null)
    setQuery('')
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
        <Filter label="구분" allLabel="전체" items={CATEGORIES} value={category} onChange={(next) => { setCategory(next); setChosen(null) }} />
        <Filter label="학과" allLabel="전체" items={DEPARTMENTS} value={department} onChange={(next) => { setDepartment(next); setChosen(null) }} />
      </div>

      {chosen && (
        <form onSubmit={submit} className="flex flex-col gap-2 rounded-lg border border-border bg-card p-3">
          <div className="flex flex-col">
            <strong className="text-[14px] leading-[1.45] font-bold">{chosen.title}</strong>
            <span className="text-[12px] leading-[1.45] text-muted-foreground">{chosen.code} · {chosen.category} · {chosen.department}</span>
          </div>
          <p className="text-[12px] leading-[1.45] text-muted-foreground">과목 목록에 학점이 없어요. 과목의 실제 학점 또는 AU를 입력해 주세요.</p>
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
            <Button type="submit" disabled={!ready}>담기</Button>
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
                <small className="text-[12px] leading-[1.45] text-muted-foreground">{course.code} · {course.category} · {course.department}</small>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
