import { useEffect, useRef, useState } from 'react'
import { Plus, TriangleAlert, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import CourseSearch from './CourseSearch.jsx'
import DirectAddDialog from './DirectAddDialog.jsx'
import { catalog, normalizeCode, termLabel } from '../planner/plannerData.js'
import { flattenCourses as flattenPlanCourses } from '../planner/plannerMath.js'
import useTermOffering from '../planner/useTermOffering.js'
import { otlLink } from './otl.js'
import { afterAddingText, CREDIT_OPTIONS, futureSemesters, isRequiredMissing, recommendationsForTerm, RECOMMEND_DEPARTMENTS } from './recommendStore.js'

const ALL_COURSES = catalog
const SLOT_CATEGORIES = ['전공선택', '전공필수', '인문사회', '자유선택', '기초필수']
const SAVE_ERRORS = {
  duplicate: '이미 이 플랜에 담은 과목이에요.',
  'no-semester': '담을 학기를 찾지 못했어요.',
  failed: '플랜 저장 실패 · 다시 시도',
  stale: '플랜이 바뀌었어요. 변경 내용을 다시 확인해 주세요.',
}
const SHORT_REQUIREMENT = { 기초필수: '기필', 전공필수: '전필', 전공선택: '전선', 인문사회: '인선' }

const SEASONAL_OPTIONS = [{ value: 'exclude', label: '포함 안 함' }, { value: 'include', label: '포함' }]
const RETAKE_OPTIONS = [{ value: 'exclude', label: '포함 안 함' }, { value: 'include', label: '포함' }]
const INTEREST_OPTIONS = [{ value: 'none', label: '선택 안 함' }, ...RECOMMEND_DEPARTMENTS.map((name) => ({ value: name, label: name }))]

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

export default function RecommendPanel({ snapshot, context, requirements, academicProfile, demo = false, onClose, onCommit, onSavePreferences }) {
  const plan = snapshot.plans.find((item) => item.id === context.planId)
  const allSemesters = futureSemesters(plan, demo)
    .filter((semester) => !context.slot || semester.id === context.slot.semesterId)
  const selectedTerm = allSemesters.find((item) => item.year === context.year && item.term === context.term)
  const selectedSeasonal = selectedTerm && ['summer', 'winter'].includes(selectedTerm.term)
  const firstTarget = context.slot?.semesterId ?? selectedTerm?.id ?? allSemesters[0]?.id ?? ''
  const [draft, setDraft] = useState({
    seasonal: selectedSeasonal ? 'include' : 'exclude',
    credits: '9-15', interest: 'none', retake: 'exclude', include: [], exclude: [],
    ...plan.recommendationPreferences, target: firstTarget,
    ...(selectedSeasonal ? { seasonal: 'include' } : {}),
  })
  const [applied, setApplied] = useState(draft)
  const [slot, setSlot] = useState(context.slot ?? null)
  const [editing, setEditing] = useState(false)
  const [directOpen, setDirectOpen] = useState(false)
  const [preview, setPreview] = useState(null)
  const [saving, setSaving] = useState(false)
  const panelRef = useRef(null)
  const closeRef = useRef(null)

  useEffect(() => {
    const opener = document.activeElement
    const panel = panelRef.current
    closeRef.current?.focus()
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected
          && (panel?.contains(document.activeElement) || document.activeElement === document.body)) opener.focus()
    }
  }, [])

  useEffect(() => {
    if (directOpen || preview || saving) return
    function escape(event) {
      if (event.key !== 'Escape' || event.defaultPrevented || event.repeat) return
      const childOverlay = document.querySelector('[role="dialog"][data-open], [role="listbox"][data-open], [role="menu"][data-open]')
      if (childOverlay) return
      event.preventDefault()
      onClose()
    }
    document.addEventListener('keydown', escape)
    return () => document.removeEventListener('keydown', escape)
  }, [directOpen, onClose, preview, saving])
  const set = (key) => (value) => setDraft((previous) => ({ ...previous, [key]: value }))

  const semesters = allSemesters.filter((term) => applied.seasonal === 'include' || !['summer', 'winter'].includes(term.term))
  const draftSemesters = allSemesters.filter((term) => draft.seasonal === 'include' || !['summer', 'winter'].includes(term.term))
  const targetSemester = semesters.find((item) => item.id === applied.target)
  const offering = useTermOffering(targetSemester, demo)
  const { context: ctx, result, rows } = targetSemester && !offering?.loading && !offering?.error
    ? recommendationsForTerm(snapshot, plan.id, targetSemester, requirements, applied, slot, offering, false, academicProfile)
    : {}

  function search() {
    const next = { ...draft, target: draftSemesters.some((item) => item.id === draft.target) ? draft.target : draftSemesters[0]?.id ?? '' }
    setDraft(next)
    setApplied(next)
    setEditing(false)
    const preferences = { ...next }
    delete preferences.target
    onSavePreferences(preferences)
  }

  async function commit(course, semesterId, { placeholder = false, expected, closeDirect = false } = {}) {
    if (saving) return
    setSaving(true)
    try {
      const status = await onCommit({
        planId: plan.id, semesterId, course, placeholder, expected,
        slotId: placeholder ? undefined : slot?.id,
      })
      if (status !== 'saved') {
        toast(SAVE_ERRORS[status] ?? SAVE_ERRORS.failed)
        if (status === 'stale') setPreview(null)
        return false
      }
      toast(placeholder ? '과목 미정 자리를 추가했습니다.' : `${course.title} · 플랜에 추가`)
      setPreview(null)
      if (closeDirect) setDirectOpen(false)
      if (!placeholder && slot) setSlot(null)
      return true
    } finally {
      setSaving(false)
    }
  }

  const usedCodes = flattenPlanCourses(plan.semesters).filter((course) => course.code).map((course) => normalizeCode(course.code))
  const summary = [
    targetSemester ? termLabel(targetSemester) : '학기 없음',
    `계절학기 ${applied.seasonal === 'include' ? '포함' : '제외'}`,
    applied.credits === 'none' ? '학점 제한 없음' : `${labelOf(CREDIT_OPTIONS, applied.credits).replace(/ /g, '')}학점`,
    applied.interest === 'none' ? null : `관심 ${applied.interest}`,
    `재수강 ${applied.retake === 'include' ? '포함' : '제외'}`,
  ].filter(Boolean).join(' · ')

  return (
    <section
      aria-label="과목 추천"
      ref={panelRef}
      className="fixed top-0 right-0 z-40 flex h-dvh w-[460px] max-w-full flex-col border-l border-border bg-card text-foreground shadow-[0_8px_24px_rgba(13,26,51,0.12)] [word-break:keep-all]"
    >
      <header className="flex shrink-0 items-center justify-between px-6 pt-6 pb-3">
        <div className="flex flex-col">
          <h2 className="text-[20px] leading-[1.4] font-bold">{targetSemester ? `${termLabel(targetSemester)}에 ${slot ? '과목 고르기' : '담을 과목'}` : '과목 추천'}</h2>
          <p className="text-[12px] leading-[1.45] text-muted-foreground">{plan.name} · {slot ? `${slot.category} ${slot.credits}학점 자리에 맞는 순서예요` : '남은 요건에 맞는 순서예요'}</p>
        </div>
        <button ref={closeRef} type="button" onClick={onClose} aria-label="과목 추천 닫기" className="flex size-6 items-center justify-center rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring">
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
              <Field label="목표 학기" items={draftSemesters.map((item) => ({ value: item.id, label: termLabel(item) }))} value={draft.target} onChange={set('target')} />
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

        {offering?.loading && <p role="status">개설 자료 불러오는 중…</p>}
        {offering?.error && (
          <div role="alert">
            <p>개설 자료를 읽지 못했어요.</p>
            <Button type="button" variant="outline" onClick={offering.retry}>다시 시도</Button>
          </div>
        )}
        {result && result.status !== 'ok' && (
          <div role="status" className="flex items-center justify-between gap-2 rounded-lg bg-[#f8e7e3] px-3 py-3 text-[14px] font-medium text-[#c2412d]">
            <span className="flex items-center gap-2">
              <TriangleAlert className="size-4 shrink-0" aria-hidden="true" />
              {result.status === 'empty' ? '조건에 맞는 추천 과목이 없어요' : `조건에 맞는 과목 ${result.results.length}개`}
            </span>
            <button type="button" onClick={() => setEditing(true)} className="shrink-0 font-bold underline">조건 바꾸기</button>
          </div>
        )}
        {result?.status === 'empty' && <p className="text-[12px] leading-[1.45] text-muted-foreground">{result.message}</p>}

        {result && result.results.length > 0 && (
          <ul className="flex flex-col gap-2">
            {result.results.map((item) => {
              const after = item.after !== undefined ? item.after : afterAddingText(ctx.progress, item)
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
                      {isRequiredMissing(ctx, item) && !item.reasons.includes('계획에 없는 필수 과목') && (
                        <span className="rounded-md bg-muted px-2 py-0.5 text-[12px] font-medium">계획에 없는 필수 과목</span>
                      )}
                    </div>
                    {item.warnings.length > 0 && <p className="text-xs text-muted-foreground">{item.warnings.join(' · ')}</p>}
                    {after && <p className="text-[12px] leading-[1.45] font-semibold text-[#0a6b3d]">{after}</p>}
                    <p className="text-[12px] leading-[1.45] text-muted-foreground">
                      {item.department} · {item.source} ·{' '}
                      <a
                        className="underline" href={otlLink(item.code).href} target="_blank" rel="noreferrer"
                        aria-label={`${item.title} OTL 강의평 (새 창)`}
                      >
                        {otlLink(item.code).exact ? 'OTL 강의평' : `OTL 강의평 (${item.code} 검색)`}
                      </a>
                    </p>
                  </div>
                  <Button type="button" onClick={() => setPreview({ item, semesterId: applied.target, expected: snapshot })} aria-label={`${item.title} 담기`}>담기</Button>
                </li>
              )
            })}
          </ul>
        )}

        {targetSemester && (
          <div className="flex flex-col gap-2">
            <h3 className="text-[12px] leading-[1.45] font-semibold text-muted-foreground">검색</h3>
            <CourseSearch rows={rows ?? []} usedCodes={usedCodes} onAdd={(course) => commit(course, applied.target)} />
          </div>
        )}

        {targetSemester && (
          <div className="flex flex-col gap-2">
            <h3 className="text-[12px] leading-[1.45] font-semibold text-muted-foreground">과목 미정으로 자리만 만들기</h3>
            <div className="flex flex-wrap gap-1.5">
              {SLOT_CATEGORIES.map((category) => (
                <Button key={category} type="button" variant="outline" size="sm" disabled={saving || Boolean(slot)} onClick={() => commit({ category, credits: 3 }, applied.target, { placeholder: true })}>
                  + {category} 3
                </Button>
              ))}
            </div>
          </div>
        )}

        {targetSemester && (
          <button type="button" onClick={() => setDirectOpen(true)} className="self-start text-[14px] font-bold text-primary underline">직접 추가하기</button>
        )}

        {result && result.notes.length > 0 && (
          <ul className="flex flex-col gap-1">
            {result.notes.map((note) => <li key={note} className="text-[12px] leading-[1.45] text-muted-foreground">{note}</li>)}
          </ul>
        )}
      </div>
      {preview && (
        <Dialog open onOpenChange={(open) => { if (!open && !saving) setPreview(null) }}>
          <DialogContent className="planner-dialog" showCloseButton={false}>
            <DialogTitle>과목 추가 미리보기</DialogTitle>
            <p>{preview.item.title} · {preview.item.code} · {preview.item.credits}학점</p>
            <p>대상 학기 · {targetSemester && termLabel(targetSemester)}</p>
            {ctx && <p>{preview.item.after !== undefined ? preview.item.after : afterAddingText(ctx.progress, preview.item)}</p>}
            <div className="planner-form-buttons">
              <Button type="button" variant="outline" disabled={saving} onClick={() => setPreview(null)}>취소</Button>
              <Button type="button" disabled={saving} onClick={() => commit(preview.item, preview.semesterId, { expected: preview.expected })}>추가 확인</Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
      {directOpen && (
        <DirectAddDialog academicProfile={academicProfile}
          semesters={semesters}
          defaultSemesterId={applied.target}
          onSubmit={({ course, semesterId }) => commit(course, semesterId, { closeDirect: true })}
          onClose={() => setDirectOpen(false)}
        />
      )}
    </section>
  )
}
