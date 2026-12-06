import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { findCatalogCourse } from '../../lib/courseCodes.js'
import { isRetake } from '../../lib/gpa.js'
import { AP_CREDIT_TOTAL_CODE, GRADE_POINTS, TERM_NAMES, categoryName } from './plannerData.js'
import { manualCourse } from './manualHistory.js'

const categories = ['', '교양필수', '인문사회', '기초필수', '기초선택', '전공필수', '전공선택', '자유선택', '연구']
const grades = Object.keys(GRADE_POINTS).concat(['S', 'U', 'P', 'NP', 'AP', 'R', 'W', 'I', 'NR', 'S/U'])
const statusText = {
  duplicate: '해당 학기에 이미 이 과목이 있어요. GPA 탭에서 해당 기록을 수정해 주세요.',
  stale: '이 기록이 다른 탭에서 바뀌었어요. 현재 이수 기록을 확인해 주세요.',
  failed: '저장하지 못했어요. 입력한 내용을 확인하고 다시 시도해 주세요.',
}

export default function ManualGradeDialog({ currentTerm, record, onSave, onClose }) {
  const course = record?.course
  const [fields, setFields] = useState({
    year: record?.semester.year || currentTerm.year,
    term: record?.semester.term ?? currentTerm.term,
    code: course?.code ?? '', title: course?.title ?? '', category: categoryName(course?.category),
    amount: course?.au || course?.credits || (course ? 0 : ''), unit: course?.au ? 'au' : 'credits',
    grade: course?.grade ?? '', retake: isRetake(course?.retake) ? 'R' : '',
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const mounted = useRef(false)
  const matched = findCatalogCourse(fields.code)
  const entry = manualCourse(fields)
  const specialTerm = ['prior', 'unassigned'].includes(fields.term)

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  function change(key, value) {
    setError('')
    setFields((previous) => ({
      ...previous, [key]: value,
      ...(key === 'term' && value === 'prior' ? { grade: 'AP', retake: '' } : {}),
    }))
  }

  async function save(entryToSave) {
    if (saving) return
    setSaving(true)
    setError('')
    const previous = record ? { semesterId: record.semester.id, courseId: course.id } : undefined
    const status = await onSave(entryToSave, previous)
    if (!mounted.current) return
    setSaving(false)
    if (status === 'saved') onClose()
    else setError(statusText[status] ?? statusText.failed)
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !saving) onClose() }}>
      <DialogContent className="planner-dialog academic-scroll-dialog" showCloseButton={false}>
        <DialogTitle>{course ? '이수 성적 수정' : '성적 직접 입력'}</DialogTitle>
        <DialogDescription>입력한 성적을 계정의 이수 기록과 GPA에 반영합니다.</DialogDescription>
        <form className="planner-form" onSubmit={(event) => {
          event.preventDefault()
          if (entry) void save(entry)
        }}>
          <div className="grid grid-cols-2 gap-3">
            {!specialTerm && (
              <label className="planner-field">수강년도
                <Input type="number" required min={1900} max={2200} value={fields.year} onChange={(event) => change('year', event.target.value)} />
              </label>
            )}
            <div className="planner-field">
              <label htmlFor="manual-term">학기</label>
              <select id="manual-term" className="academic-select" value={fields.term} onChange={(event) => change('term', event.target.value)}>
                {Object.entries(TERM_NAMES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                <option value="prior">입학 전 기이수</option>
                {record?.semester.term === 'unassigned' && <option value="unassigned">학기 정보 없음</option>}
              </select>
            </div>
          </div>
          <label className="planner-field">과목번호
            <Input required value={fields.code} onChange={(event) => change('code', event.target.value)} placeholder="예: CS.20006" />
          </label>
          <label className="planner-field">과목명
            <Input required={!matched} value={fields.title} onChange={(event) => change('title', event.target.value)} placeholder={matched?.title ?? '과목명 입력'} />
          </label>
          <div className="planner-field">
            <label htmlFor="manual-category">이수 구분</label>
            <select id="manual-category" className="academic-select" value={fields.category} onChange={(event) => change('category', event.target.value)}>
              <option value="">{matched?.category || '미지정'}</option>
              {[...new Set([...categories.filter(Boolean), fields.category].filter(Boolean))].map((item) => <option key={item}>{item}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="planner-field">학점 또는 AU
              <Input type="number" min="0" max={fields.code === AP_CREDIT_TOTAL_CODE ? 220 : 30} step="0.5" required value={fields.amount} onChange={(event) => change('amount', event.target.value)} />
            </label>
            <div className="planner-field">
              <label htmlFor="manual-unit">단위</label>
              <select id="manual-unit" className="academic-select" value={fields.unit} onChange={(event) => change('unit', event.target.value)}>
                <option value="credits">학점</option><option value="au">AU</option>
              </select>
            </div>
          </div>
          <div className="planner-field">
            <label htmlFor="manual-grade">성적</label>
            <select id="manual-grade" className="academic-select" required disabled={fields.term === 'prior'} value={fields.grade} onChange={(event) => change('grade', event.target.value)}>
              <option value="">성적 선택</option>
              {grades.map((item) => <option key={item}>{item}</option>)}
            </select>
          </div>
          {fields.term !== 'prior' && fields.grade !== 'R' && (
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={fields.retake === 'R'} onChange={(event) => change('retake', event.target.checked ? 'R' : '')} />
              재수강 최종 성적
            </label>
          )}
          {error && <p className="planner-warning" role="alert">{error}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            {course && <Button type="button" variant="destructive" disabled={saving} onClick={() => void save(null)}>이 기록 삭제</Button>}
            <Button type="button" variant="outline" disabled={saving} onClick={onClose}>취소</Button>
            <Button type="submit" disabled={saving || !entry}>{saving ? '저장 중…' : '저장'}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
