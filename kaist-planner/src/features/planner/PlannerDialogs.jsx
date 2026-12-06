import { findCatalogCourse } from '../../lib/courseCodes.js'
import { useRef, useState } from 'react'
import { CircleAlert, Search, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog, DialogContent, DialogDescription, DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  catalog, categoryName, ENGLISH_TESTS, findDesignCourse, normalizeCode, termLabel,
} from './plannerData.js'
import { flattenCourses } from './plannerMath.js'
import { readTranscript } from './transcript.js'

function FormButtons({ close, label, disabled = false }) {
  return (
    <div className="planner-form-buttons">
      <Button type="button" variant="outline" size="lg" onClick={close}>취소</Button>
      <Button type="submit" size="lg" disabled={disabled}>{label}</Button>
    </div>
  )
}

function NewPlanForm({ plan, defaultName, submit, close }) {
  const [name, setName] = useState(defaultName)
  const [mode, setMode] = useState('copy')
  return (
    <form className="planner-form" onSubmit={(event) => {
      event.preventDefault()
      if (name.trim()) submit(name.trim(), mode === 'copy')
    }}>
      <label className="planner-field">
        <span>플랜 이름</span>
        <Input autoComplete="off" required maxLength={60} value={name} onChange={(event) => setName(event.target.value)} />
      </label>
      <div className="planner-field">
        <span id="planner-start-label">어디서 시작할까요?</span>
        <RadioGroup value={mode} onValueChange={setMode} aria-labelledby="planner-start-label">
          <label className="planner-plan-option" data-selected={mode === 'copy'}>
            <RadioGroupItem value="copy" />
            <span>지금 플랜({plan.name}) 복사<small>담아둔 과목 그대로</small></span>
          </label>
          <label className="planner-plan-option" data-selected={mode === 'history'}>
            <RadioGroupItem value="history" />
            <span>이수 기록만<small>계획 과목 없이 시작</small></span>
          </label>
        </RadioGroup>
      </div>
      <FormButtons close={close} label="만들기" disabled={!name.trim()} />
    </form>
  )
}

function EnglishForm({ value, submit, close }) {
  const [test, setTest] = useState(value?.test ?? 'TOEIC')
  const [score, setScore] = useState(value?.score ?? '')
  const max = ENGLISH_TESTS[test]

  return (
    <form className="planner-form" onSubmit={(event) => {
      event.preventDefault()
      if (score !== '' && Number(score) >= 0 && Number(score) <= max) submit({ test, score: Number(score) })
    }}>
      <div className="planner-field">
        <label id="planner-english-test-label" htmlFor="planner-english-test">시험</label>
        <Select value={test} onValueChange={(next) => { if (next) setTest(next) }}>
          <SelectTrigger id="planner-english-test" aria-labelledby="planner-english-test-label" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>{Object.keys(ENGLISH_TESTS).map((name) => <SelectItem key={name} value={name}>{name}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <label className="planner-field">
        <span>점수</span>
        <Input type="number" min="0" max={max} step={test === 'IELTS' ? 0.5 : 1} required
          value={score} onChange={(event) => setScore(event.target.value)}
        />
      </label>
      <FormButtons close={close} label="저장" />
    </form>
  )
}

function UploadForm({ submit, close, setBusy }) {
  const [file, setFile] = useState(null)
  const [error, setError] = useState('')
  const [reading, setReading] = useState(false)
  const input = useRef(null)

  function choose(next) {
    setError('')
    setFile(next ?? null)
  }

  async function upload(event) {
    event.preventDefault()
    if (!file || reading) return
    setReading(true)
    setBusy(true)
    setError('')
    try {
      const history = await readTranscript(file)
      const status = await submit(history)
      if (status !== 'saved') throw new Error('성적표를 읽었지만 저장에 실패했어요. 다시 올리기를 눌러 주세요.')
    } catch (error) {
      setError(error instanceof Error ? error.message : '파일을 읽을 수 없어요.')
      setReading(false)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="planner-form" onSubmit={upload}>
      <div className="planner-file-drop" onDragOver={(event) => event.preventDefault()} onDrop={(event) => {
        event.preventDefault()
        if (!reading) choose(event.dataTransfer.files[0])
      }}>
        <Upload className="size-6 text-primary" aria-hidden="true" />
        <p>{file?.name ?? '파일을 여기로 끌어오기'}</p>
        <input ref={input} type="file" accept=".xlsx,.xlsm" hidden onChange={(event) => choose(event.target.files[0])} />
        <Button type="button" variant="outline" disabled={reading} onClick={() => input.current.click()}>파일 선택</Button>
        <small className="form-hint">5MB 이하의 .xlsx 또는 .xlsm 파일</small>
      </div>
      <p className="planner-required-alert">이수 기록을 새 파일의 기록으로 교체해요. 계획 과목은 그대로 유지돼요.</p>
      {error && <p className="planner-warning" role="alert"><CircleAlert className="size-4" aria-hidden="true" /> {error}</p>}
      <FormButtons close={close} label={reading ? '읽는 중…' : '올리기'} disabled={!file || reading} />
    </form>
  )
}

function CourseSearchForm({ plan, dialog, submit, close }) {
  const required = dialog.requiredCode ? (findDesignCourse(dialog.requiredCode) ?? findCatalogCourse(dialog.requiredCode)) : null
  const [term, setTerm] = useState(dialog.semesterId ?? plan.semesters[0]?.id)
  const [query, setQuery] = useState(dialog.requiredCode && !required ? dialog.requiredCode : '')
  const [chosen, setChosen] = useState(required)
  const [amount, setAmount] = useState(required?.credits ?? dialog.slot?.credits ?? '')
  const [passFail, setPassFail] = useState(false)
  const [unit, setUnit] = useState('credits')
  const used = new Set(flattenCourses(plan.semesters).map((course) => normalizeCode(course.code)))
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const matches = catalog.filter((course) => (
    !used.has(normalizeCode(course.code))
    && (!dialog.slot || categoryName(course.category) === dialog.slot.category)
    && tokens.every((token) => [course.title, course.code, course.previousCode, course.category, course.department,
      normalizeCode(course.code)].some((field) => String(field ?? '').toLowerCase().includes(token)))
  ))
  const quantity = Number(amount)
  const ready = chosen && term && amount !== '' && Number.isFinite(quantity) && quantity > 0 && quantity <= 30

  function select(course) {
    setChosen(course)
    setAmount(course.credits ?? dialog.slot?.credits ?? '')
    setUnit('credits')
    setPassFail(false)
  }

  return (
    <form className="planner-form" onSubmit={(event) => {
      event.preventDefault()
      if (ready) submit(term, {
        ...chosen,
        credits: unit === 'credits' ? quantity : 0,
        au: unit === 'au' ? quantity : 0,
        passFail: passFail || unit === 'au',
      }, dialog.slot?.id)
    }}>
      {(!dialog.semesterId || required) && (
        <div className="planner-field">
          <label htmlFor="planner-course-term">담을 학기</label>
          <Select
            items={plan.semesters.map((semester) => ({ value: semester.id, label: termLabel(semester) }))}
            value={term}
            onValueChange={(next) => { if (next) setTerm(next) }}
          >
            <SelectTrigger id="planner-course-term" className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              {plan.semesters.map((semester) => <SelectItem value={semester.id} key={semester.id}>{termLabel(semester)}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      )}
      {!chosen && (
        <>
          <label className="planner-field">
            <span>{dialog.slot ? `${dialog.slot.category} 과목 검색` : '과목 검색'}</span>
            <span className="planner-search-input">
              <Search className="size-4" aria-hidden="true" />
              <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="과목명, 과목번호, 구분, 학과" />
            </span>
          </label>
          <ul className="planner-results" aria-label="과목 검색 결과">
            {matches.slice(0, 40).map((course, index) => (
              <li key={`${course.code}-${course.department}-${index}`}>
                <button type="button" onClick={() => select(course)}>
                  <strong>{course.title}</strong>
                  <small>{course.code} · {course.category} · {course.department}</small>
                </button>
              </li>
            ))}
            {!matches.length && <li className="form-hint p-2">조건에 맞는 과목이 없어요.</li>}
          </ul>
          {matches.length > 40 && <p className="form-hint">{matches.length}개 중 40개 표시 · 검색어로 좁혀 보세요.</p>}
        </>
      )}
      {chosen && (
        <>
          <div className="planner-selected-course">
            <div><strong>{chosen.title}</strong><small>{chosen.code} · {chosen.category}</small></div>
            {!required && <Button type="button" variant="outline" onClick={() => setChosen(null)}>다시 검색</Button>}
          </div>
          <div className="grid grid-cols-[1fr_110px] items-end gap-2">
            <label className="planner-field">
              <span>{unit === 'au' ? '활동 단위 (AU)' : '학점'}</span>
              <Input type="number" min="0.5" max="30" step="0.5" required value={amount} onChange={(event) => setAmount(event.target.value)} />
            </label>
            <Select
              items={[{ value: 'credits', label: '학점' }, { value: 'au', label: 'AU' }]}
              value={unit}
              onValueChange={(next) => { if (next) setUnit(next) }}
            >
              <SelectTrigger className="w-full" aria-label="이수 단위"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="credits">학점</SelectItem><SelectItem value="au">AU</SelectItem></SelectContent>
            </Select>
          </div>
          {unit === 'credits' && (
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={passFail} onChange={(event) => setPassFail(event.target.checked)} />
              S/U 과목 (평점 제외)
            </label>
          )}
          {chosen.credits === undefined && <p className="form-hint">과목 목록에 학점이 없어요. 과목의 실제 학점 또는 AU를 입력해 주세요.</p>}
        </>
      )}
      <FormButtons close={close} label="담기" disabled={!ready} />
    </form>
  )
}

export function PlannerDialog({ dialog, close, plan, defaultName, english, actions }) {
  const [busy, setBusy] = useState(false)
  function cancel() {
    if (!busy) close()
  }

  const titles = {
    'new-plan': '새 플랜 만들기',
    english: '영어 점수 넣기',
    upload: '성적 파일 다시 올리기',
    search: '과목 추가',
    'delete-term': '학기 삭제',
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) cancel() }}>
      <DialogContent className="planner-dialog" showCloseButton={false}>
        <DialogTitle>{titles[dialog.kind]}</DialogTitle>
        <DialogDescription className="sr-only">{titles[dialog.kind]} 양식</DialogDescription>
        {dialog.kind === 'new-plan' && <NewPlanForm plan={plan} defaultName={defaultName} submit={actions.createPlan} close={cancel} />}
        {dialog.kind === 'english' && <EnglishForm value={english} submit={actions.saveEnglish} close={cancel} />}
        {dialog.kind === 'upload' && <UploadForm submit={actions.replaceHistory} close={cancel} setBusy={setBusy} />}
        {dialog.kind === 'search' && <CourseSearchForm plan={plan} dialog={dialog} submit={actions.addCourse} close={cancel} />}
        {dialog.kind === 'delete-term' && (
          <form className="planner-form" onSubmit={(event) => {
            event.preventDefault()
            actions.confirmDelete(dialog.semester.id)
          }}>
            <p>{termLabel(dialog.semester)} 학기와 담아둔 과목 {dialog.semester.courses.length}개를 삭제할까요?</p>
            <FormButtons close={cancel} label="삭제" />
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
