import { useState } from 'react'
import { cn } from 'cn'
import { Button } from '@/components/ui/button'
import ConstraintForm from './ConstraintForm.jsx'
import TimetableCompare from './TimetableCompare.jsx'
import WeekGrid from './WeekGrid.jsx'
import { recommend, summarize } from './timetable.js'
import { DEFAULT_FORM, courseOptions, sectionOptions, toOptions } from './timetableForm.js'
import './timetable.css'

const STATUS_TEXT = {
  none: { title: '조건에 맞는 시간표 못 찾음', hint: '조건 하나를 빼고 다시 찾기' },
  limit: { title: '10초 안에 시간표를 다 확인하지 못함', hint: '가능한 시간표가 없다는 뜻은 아님 · 조건을 좁히거나 다시 찾기' },
}

// FR-10.6: 총 학점, 졸업요건 기여(구분별 학점), 선호 충족
function TimetableOption({ name, timetable, selected, onSelect }) {
  const { credits, note } = summarize(timetable.sections)
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={cn(
        'flex w-full flex-col gap-1 rounded-lg border p-3.5 text-left leading-[1.45]',
        selected ? 'border-primary bg-accent' : 'bg-card',
      )}
    >
      <span className="flex w-full justify-between text-sm font-semibold">
        {name}
        <span>{timetable.credits}학점</span>
      </span>
      <span className="text-xs text-(--neutral-700)">{credits}</span>
      {note && <span className="text-xs text-muted-foreground">{note}</span>}
    </button>
  )
}

// FR-10.5: 시간이 안 나온 과목은 시간표에 넣지 않고 따로 보여줌
function ProvisionalCourses({ sections }) {
  return (
    <div className="flex w-full flex-col gap-1.5 rounded-lg border border-dashed px-3.5 py-3 leading-[1.45]">
      <p className="text-xs font-semibold text-muted-foreground">시간 미정 {sections.length}과목</p>
      {sections.map((s) => (
        <div key={s.code + s.section}>
          <p className="text-sm font-medium">{s.name}</p>
          <p className="text-xs text-muted-foreground">{s.code} · 시간표 공개 후 다시 생성</p>
        </div>
      ))}
    </div>
  )
}

export default function TimetablePage({
  planName,
  term,
  sections,
  initialForm = DEFAULT_FORM,
  onBack,
  onPreview,
  onApply,
}) {
  const termLabel = `${term.year} ${term.semester}`
  const [form, setForm] = useState({ ...initialForm, term: termLabel })
  // 결과는 [다시 만들기]를 눌렀을 때의 조건 기준. 폼만 바꾸고 안 누르면 그대로
  const [applied, setApplied] = useState(() => toOptions(initialForm))
  const [result, setResult] = useState(() => recommend(sections, applied))
  const [pick, setPick] = useState(0)
  const [comparing, setComparing] = useState(false)

  const current = result.timetables[pick]

  function run() {
    const options = toOptions(form)
    setApplied(options)
    setResult(recommend(sections, options))
    setPick(0)
    setComparing(false)
  }

  function choose(i) {
    setPick(i)
    setComparing(false)
  }

  return (
    <main className="timetable-page flex flex-col gap-5 pt-8 pr-8 pb-10 pl-7 text-left">
      <div className="flex flex-col items-start gap-1">
        <button type="button" onClick={onBack} className="text-xs leading-[1.45] font-semibold text-primary">
          ← 플래너로 돌아가기
        </button>
        <h1 className="text-[28px] leading-[1.3] font-bold tracking-[-0.01em]">시간표 추천</h1>
        {/* 3.6.2: 시연용 데이터를 쓰면 화면에 표시 */}
        <p className="text-base text-muted-foreground">{[planName, termLabel, '시연용 데이터'].filter(Boolean).join(' · ')}</p>
      </div>

      <ConstraintForm
        form={form}
        onChange={setForm}
        terms={[{ value: termLabel, label: termLabel }]}
        courses={courseOptions(sections)}
        sections={sectionOptions(sections)}
        onSubmit={run}
      />

      {result.status !== 'ok' && (
        <div className="w-full rounded-lg bg-destructive/10 px-4 py-3 text-sm">
          <p className="font-semibold text-destructive">{STATUS_TEXT[result.status].title}</p>
          <p className="text-destructive">{STATUS_TEXT[result.status].hint}</p>
          {result.reasons.map((r) => (
            <p key={r} className="mt-1">· {r}</p>
          ))}
        </div>
      )}

      {current && comparing && (
        <TimetableCompare timetables={result.timetables} pick={pick} mandatory={applied.mandatory} onPick={choose} />
      )}

      {current && !comparing && (
        <div className="flex w-full items-start gap-4">
          <div className="flex w-65 shrink-0 flex-col gap-2.5">
            {result.timetables.map((t, i) => (
              <TimetableOption
                key={i}
                name={`시간표 ${String.fromCharCode(65 + i)}`}
                timetable={t}
                selected={i === pick}
                onSelect={() => setPick(i)}
              />
            ))}
            <Button variant="outline" size="lg" className="w-full bg-card" onClick={() => setComparing(true)}>
              나란히 비교
            </Button>
            {result.provisional.length > 0 && <ProvisionalCourses sections={result.provisional} />}
          </div>

          <div className="min-w-0 flex-1 overflow-hidden rounded-lg border bg-card">
            <WeekGrid
              sections={current.sections}
              blocked={applied.blocked}
              mandatory={applied.mandatory}
              locked={applied.locked}
            />
            <div className="flex justify-end gap-2 border-t px-4 py-3">
              <Button variant="outline" size="lg" className="bg-card" onClick={() => onPreview?.(current)}>미리보기</Button>
              <Button size="lg" onClick={() => onApply?.(current)}>{termLabel}에 적용</Button>
            </div>
          </div>
        </div>
      )}
    </main>
  )
}
