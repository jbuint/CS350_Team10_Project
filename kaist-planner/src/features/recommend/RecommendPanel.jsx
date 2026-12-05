import { useEffect, useMemo, useState } from 'react'
import { Plus, TriangleAlert, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import CourseSearch from './CourseSearch.jsx'
import DirectAddDialog from './DirectAddDialog.jsx'
import { normalizeCode, termLabel } from '../planner/plannerData.js'
import { flattenCourses as flattenPlanCourses } from '../planner/plannerMath.js'
import data from './recommendCourses.json'
import { flattenCourses, recommend } from './recommend.js'
import {
  addCourseToPlan, addPlaceholderToPlan, afterAddingText, buildContext, findPlan, futureSemesters, isRequiredMissing, loadSnapshot,
} from './recommendStore.js'

const ALL_COURSES = flattenCourses(data)
const SLOT_CATEGORIES = ['전공선택', '전공필수', '인문사회', '자유선택', '기초필수']
const SAVE_ERRORS = {
  duplicate: '이미 이 플랜에 담은 과목이에요.',
  'no-semester': '담을 학기를 찾지 못했어요.',
  storage: '이 브라우저에 저장하지 못했어요.',
}
const DEPARTMENTS = Object.keys(data).filter((name) => name !== '요약')
const SHORT_REQUIREMENT = { 기초필수: '기필', 전공필수: '전필', 전공선택: '전선', 인문사회: '인선' }

const CREDIT_OPTIONS = [
  { value: '9-15', label: '9 ~ 15', min: 9, max: 15 },
  { value: '12-18', label: '12 ~ 18', min: 12, max: 18 },
  { value: '15-21', label: '15 ~ 21', min: 15, max: 21 },
  { value: 'none', label: '제한 없음' },
]
const SEASONAL_OPTIONS = [{ value: 'exclude', label: '포함 안 함' }, { value: 'include', label: '포함' }]
const RETAKE_OPTIONS = [{ value: 'exclude', label: '포함 안 함' }, { value: 'include', label: '포함' }]
const INTEREST_OPTIONS = [{ value: 'none', label: '선택 안 함' }, ...DEPARTMENTS.map((name) => ({ value: name, label: name }))]

const labelOf = (options, value) => options.find((option) => option.value === value)?.label ?? ''
const titleOf = (code) => ALL_COURSES.find((course) => course.code === code)?.title ?? code

function Field({ label, items, value, onChange }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="text-[12px] leading-[1.45] text-muted-foreground">{label}</span>
      <Select items={items} value={value} onValueChange={(next) => { if (next) onChange(next) }}>
        <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
        <SelectContent>
          {items.map((item) => <SelectItem value={item.value} key={item.value}>{item.label}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  )
}

function CoursePicker({ label, codes, blocked, onChange }) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const matches = tokens.length === 0 ? [] : ALL_COURSES.filter((course) => (
    !codes.includes(course.code) && !blocked.includes(course.code)
    && tokens.every((token) => `${course.title} ${course.code}`.toLowerCase().includes(token))
  )).slice(0, 6)

  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[12px] leading-[1.45] text-muted-foreground">{label}</span>
      <div className="flex flex-wrap gap-1.5">
        {codes.map((code) => (
          <span key={code} className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2 py-1 text-[12px] font-medium">
            {titleOf(code)} · {code}
            <button type="button" aria-label={`${titleOf(code)} 빼기`} onClick={() => onChange(codes.filter((item) => item !== code))}>
              <X className="size-3" aria-hidden="true" />
            </button>
          </span>
        ))}
        <Button type="button" size="sm" variant="outline" onClick={() => setOpen((value) => !value)}>
          <Plus aria-hidden="true" /> 과목 검색
        </Button>
      </div>
      {open && (
        <div className="flex flex-col gap-1 rounded-md border border-border bg-card p-2">
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="과목명, 학수번호"
            aria-label={`${label} 검색`}
            className="h-8 rounded-md border border-border px-2 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          {tokens.length > 0 && matches.length === 0 && <p className="px-1 text-[12px] text-muted-foreground">맞는 과목이 없어요.</p>}
          {matches.map((course) => (
            <button
              key={course.code}
              type="button"
              onClick={() => { onChange([...codes, course.code]); setQuery(''); setOpen(false) }}
              className="flex flex-col rounded-md px-2 py-1 text-left hover:bg-muted"
            >
              <span className="text-[13px] font-medium">{course.title}</span>
              <span className="text-[12px] text-muted-foreground">{course.code} · {course.department}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function Skeleton() {
  return (
    <ul aria-hidden="true" className="flex flex-col gap-2">
      {[0, 1, 2].map((index) => (
        <li key={index} className="flex flex-col gap-2 rounded-lg border border-border bg-card p-4">
          <span className="h-2 w-1/2 rounded bg-muted" />
          <span className="h-2 w-full rounded bg-muted" />
          <span className="h-2 w-2/3 rounded bg-muted" />
        </li>
      ))}
    </ul>
  )
}

export default function RecommendPanel({ context, demo = false, onClose, onAdded }) {
  const [run, setRun] = useState({ n: 0, silent: false })
  const snapshot = useMemo(() => loadSnapshot(demo), [demo, run])
  const plan = findPlan(snapshot, context?.planId)
  const semesters = futureSemesters(plan, demo)
  const firstTarget = semesters.find((item) => item.id === context?.slot?.semesterId)?.id
    ?? semesters.find((item) => item.year === context?.year && item.term === context?.term)?.id
    ?? semesters[0]?.id ?? ''

  const [draft, setDraft] = useState({
    target: firstTarget, seasonal: 'exclude', credits: '9-15', interest: 'none', retake: 'exclude', include: [], exclude: [],
  })
  const [applied, setApplied] = useState(draft)
  const [slot, setSlot] = useState(context?.slot ?? null)
  const [editing, setEditing] = useState(false)
  const [directOpen, setDirectOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [outcome, setOutcome] = useState(null)
  const set = (key) => (value) => setDraft((previous) => ({ ...previous, [key]: value }))

  useEffect(() => {
    if (!applied.target) {
      setLoading(false)
      return undefined
    }
    if (!run.silent) setLoading(true)
    const timer = setTimeout(() => {
      const ctx = buildContext(snapshot, plan.id, applied.target, DEPARTMENTS, undefined, slot)
      const range = CREDIT_OPTIONS.find((option) => option.value === applied.credits) ?? {}
      const result = recommend({
        data,
        completed: ctx.completed,
        planned: ctx.planned,
        needs: ctx.needs,
        include: applied.include,
        exclude: applied.exclude,
        credits: { min: range.min, max: range.max },
        plannedCredits: Math.max(0, ctx.plannedCredits - (slot?.credits ?? 0)),
      })
      setOutcome({ ctx, result })
      setLoading(false)
    }, run.silent ? 0 : 300)
    return () => clearTimeout(timer)
  }, [run])

  function search() {
    setApplied(draft)
    setEditing(false)
    setRun((previous) => ({ n: previous.n + 1, silent: false }))
  }

  function commit(course, semesterId, closeDirect = false) {
    const saved = addCourseToPlan({ demo, planId: plan.id, semesterId, course, slotId: slot?.id })
    if (!saved.ok) {
      toast(SAVE_ERRORS[saved.reason])
      return
    }
    toast(`${course.title}을(를) ${termLabel(semesters.find((item) => item.id === semesterId))}에 담았어요.`)
    if (closeDirect) setDirectOpen(false)
    if (slot) setSlot(null)
    onAdded?.(course)
    setRun((previous) => ({ n: previous.n + 1, silent: true }))
  }

  const add = (item) => commit(item, applied.target)

  function addSlot(category) {
    const saved = addPlaceholderToPlan({ demo, planId: plan.id, semesterId: applied.target, category })
    if (!saved.ok) {
      toast(SAVE_ERRORS[saved.reason])
      return
    }
    toast(`${category} 자리를 ${termLabel(semesters.find((item) => item.id === applied.target))}에 만들었어요.`)
    onAdded?.()
    setRun((previous) => ({ n: previous.n + 1, silent: true }))
  }

  const usedCodes = useMemo(
    () => flattenPlanCourses(plan.semesters).filter((course) => course.code).map((course) => normalizeCode(course.code)),
    [plan],
  )
  const targetSemester = semesters.find((item) => item.id === applied.target)
  const summary = [
    targetSemester ? termLabel(targetSemester) : '학기 없음',
    `계절학기 ${applied.seasonal === 'include' ? '포함' : '제외'}`,
    applied.credits === 'none' ? '학점 제한 없음' : `${labelOf(CREDIT_OPTIONS, applied.credits).replace(/ /g, '')}학점`,
    applied.interest === 'none' ? null : `관심 ${applied.interest}`,
    `재수강 ${applied.retake === 'include' ? '포함' : '제외'}`,
  ].filter(Boolean).join(' · ')
  const result = outcome?.result

  return (
    <section
      aria-label="과목 추천"
      onKeyDown={(event) => { if (event.key === 'Escape' && !directOpen) onClose() }}
      className="fixed top-0 right-0 z-40 flex h-dvh w-[460px] max-w-full flex-col border-l border-border bg-card text-foreground shadow-[0_8px_24px_rgba(13,26,51,0.12)] [word-break:keep-all]"
    >
      <header className="flex shrink-0 items-center justify-between px-6 pt-6 pb-3">
        <div className="flex flex-col">
          <h2 className="text-[20px] leading-[1.4] font-bold">{targetSemester ? `${termLabel(targetSemester)}에 ${slot ? '과목 고르기' : '담을 과목'}` : '과목 추천'}</h2>
          <p className="text-[12px] leading-[1.45] text-muted-foreground">{plan.name} · {slot ? `${slot.category} ${slot.credits}학점 자리에 맞는 순서예요` : '남은 요건에 맞는 순서예요'}</p>
        </div>
        <button type="button" onClick={onClose} aria-label="과목 추천 닫기" className="flex size-6 items-center justify-center rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <X className="size-5" aria-hidden="true" />
        </button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-6 pb-6">
        {semesters.length === 0 && (
          <p className="rounded-lg bg-muted px-3 py-3 text-[14px] leading-[1.45]">추천할 다음 학기가 플랜에 없어요. 플래너에서 학기를 먼저 추가해 주세요.</p>
        )}

        {semesters.length > 0 && editing && (
          <div className="flex flex-col gap-3 rounded-lg bg-muted p-3">
            <div className="grid grid-cols-2 gap-3">
              <Field label="목표 학기" items={semesters.map((item) => ({ value: item.id, label: termLabel(item) }))} value={draft.target} onChange={set('target')} />
              <Field label="계절학기" items={SEASONAL_OPTIONS} value={draft.seasonal} onChange={set('seasonal')} />
              <Field label="학점 범위" items={CREDIT_OPTIONS} value={draft.credits} onChange={set('credits')} />
              <Field label="관심 학과" items={INTEREST_OPTIONS} value={draft.interest} onChange={set('interest')} />
              <Field label="재수강" items={RETAKE_OPTIONS} value={draft.retake} onChange={set('retake')} />
            </div>
            <CoursePicker label="넣을 과목" codes={draft.include} blocked={draft.exclude} onChange={set('include')} />
            <CoursePicker label="뺄 과목" codes={draft.exclude} blocked={draft.include} onChange={set('exclude')} />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => { setDraft(applied); setEditing(false) }}>닫기</Button>
              <Button type="button" onClick={search}>다시 추천</Button>
            </div>
          </div>
        )}

        {semesters.length > 0 && !editing && (
          <div className="flex items-center justify-between gap-2 rounded-lg bg-muted px-3 py-2">
            <span className="min-w-0 text-[12px] leading-[1.45]">{summary}</span>
            <button type="button" onClick={() => setEditing(true)} className="shrink-0 text-[12px] font-bold text-primary underline">조건 바꾸기</button>
          </div>
        )}

        {loading && semesters.length > 0 && (
          <>
            <p role="status" className="text-[12px] leading-[1.45] text-muted-foreground">추천 찾는 중</p>
            <Skeleton />
          </>
        )}

        {!loading && result && result.status !== 'ok' && (
          <div role="status" className="flex items-center justify-between gap-2 rounded-lg bg-[#f8e7e3] px-3 py-3 text-[14px] font-medium text-[#c2412d]">
            <span className="flex items-center gap-2">
              <TriangleAlert className="size-4 shrink-0" aria-hidden="true" />
              {result.status === 'empty' ? '조건에 맞는 추천 과목이 없어요' : `조건에 맞는 과목 ${result.results.length}개`}
            </span>
            <button type="button" onClick={() => setEditing(true)} className="shrink-0 font-bold underline">조건 바꾸기</button>
          </div>
        )}
        {!loading && result?.status === 'empty' && <p className="text-[12px] leading-[1.45] text-muted-foreground">{result.message}</p>}

        {!loading && result && result.results.length > 0 && (
          <ul className="flex flex-col gap-2">
            {result.results.map((item) => {
              const after = afterAddingText(outcome.ctx.progress, item)
              return (
                <li key={item.code} className="flex items-start justify-between gap-3 rounded-lg border border-border bg-card p-3">
                  <div className="flex min-w-0 flex-col gap-1">
                    <strong className="text-[14px] leading-[1.45] font-bold">{item.title}</strong>
                    <p className="text-[12px] leading-[1.45] text-muted-foreground">
                      {item.code} · {SHORT_REQUIREMENT[item.requirement] ?? item.requirement} · {item.credits}학점 · {item.offering}
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {item.reasons.map((reason) => (
                        <span key={reason} className="rounded-md bg-muted px-2 py-0.5 text-[12px] font-medium">{reason}</span>
                      ))}
                      {isRequiredMissing(outcome.ctx.progress, item) && (
                        <span className="rounded-md bg-muted px-2 py-0.5 text-[12px] font-medium">계획에 없는 필수 과목</span>
                      )}
                    </div>
                    {after && <p className="text-[12px] leading-[1.45] font-semibold text-[#0a6b3d]">{after}</p>}
                    <p className="text-[12px] leading-[1.45] text-muted-foreground">{item.department} · {item.source}</p>
                  </div>
                  <Button type="button" onClick={() => add(item)} aria-label={`${item.title} 담기`}>담기</Button>
                </li>
              )
            })}
          </ul>
        )}

        {semesters.length > 0 && (
          <div className="flex flex-col gap-2">
            <h3 className="text-[12px] leading-[1.45] font-semibold text-muted-foreground">검색</h3>
            <CourseSearch usedCodes={usedCodes} onAdd={(course) => commit(course, applied.target)} />
          </div>
        )}

        {semesters.length > 0 && (
          <div className="flex flex-col gap-2">
            <h3 className="text-[12px] leading-[1.45] font-semibold text-muted-foreground">과목 미정으로 자리만 만들기</h3>
            <div className="flex flex-wrap gap-1.5">
              {SLOT_CATEGORIES.map((category) => (
                <Button key={category} type="button" variant="outline" size="sm" onClick={() => addSlot(category)}>
                  + {category} 3
                </Button>
              ))}
            </div>
          </div>
        )}

        {semesters.length > 0 && (
          <button type="button" onClick={() => setDirectOpen(true)} className="self-start text-[14px] font-bold text-primary underline">직접 추가하기</button>
        )}

        {!loading && result && result.notes.length > 0 && (
          <ul className="flex flex-col gap-1">
            {result.notes.map((note) => <li key={note} className="text-[12px] leading-[1.45] text-muted-foreground">{note}</li>)}
          </ul>
        )}
      </div>
      {directOpen && (
        <DirectAddDialog
          semesters={semesters}
          defaultSemesterId={applied.target}
          onSubmit={({ course, semesterId }) => commit(course, semesterId, true)}
          onClose={() => setDirectOpen(false)}
        />
      )}
    </section>
  )
}
