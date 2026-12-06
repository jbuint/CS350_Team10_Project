import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { termLabel } from '../planner/plannerData.js'

const KINDS = [
  { value: 'basic', label: '기초필수', category: '기초필수' },
  { value: 'major-required', label: '전공필수', category: '전공필수' },
  { value: 'major-elective', label: '전공선택', category: '전공선택' },
  { value: 'humanities', label: '인문사회', category: '인문사회' },
  { value: 'free', label: '자유선택', category: '자유선택' },
]

function Row({ label, htmlFor, children, className = '' }) {
  return (
    <div className={`flex min-w-0 flex-col gap-1.5 ${className}`}>
      <label htmlFor={htmlFor} className="text-[14px] leading-[1.45] font-semibold">{label}</label>
      {children}
    </div>
  )
}

export default function DirectAddDialog({ semesters, defaultSemesterId, academicProfile, onSubmit, onClose }) {
  const [title, setTitle] = useState('')
  const [code, setCode] = useState('')
  const [credits, setCredits] = useState('3')
  const [kind, setKind] = useState('major-elective')
  const [semesterId, setSemesterId] = useState(defaultSemesterId ?? semesters[0]?.id ?? '')

  const amount = Number(credits)
  const ready = title.trim() && code.trim() && semesterId && credits !== '' && Number.isFinite(amount) && amount > 0 && amount <= 30
  const secondary = academicProfile?.secondaryMajor
  const kinds = [
    ...KINDS.map((item) => item.value.startsWith('major-') ? { ...item, department: academicProfile?.major } : item),
    ...(secondary ? [
      { value: 'second-required', label: `전공필수 (${secondary})`, category: '전공필수', department: secondary },
      { value: 'second-elective', label: `전공선택 (${secondary})`, category: '전공선택', department: secondary },
    ] : []),
  ]
  const kindItems = kinds.map(({ value, label }) => ({ value, label }))
  const semesterItems = semesters.map((item) => ({ value: item.id, label: termLabel(item) }))

  function submit(event) {
    event.preventDefault()
    if (!ready) return
    const picked = kinds.find((item) => item.value === kind)
    onSubmit({
      semesterId,
      course: {
        title: title.trim(),
        code: code.trim(),
        credits: amount,
        category: picked.category,
        department: picked.department,
      },
    })
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent showCloseButton={false}>
        <DialogTitle>과목 직접 추가</DialogTitle>
        <DialogDescription className="sr-only">목록에 없는 과목을 직접 입력해서 담는 양식</DialogDescription>
        <form onSubmit={submit} className="grid gap-4">
          <Row label="과목 이름" htmlFor="direct-add-title">
            <Input id="direct-add-title" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="예: 특수주제: 인간-AI 상호작용" />
          </Row>
          <div className="grid grid-cols-[1fr_96px] gap-3">
            <Row label="학수번호" htmlFor="direct-add-code">
              <Input id="direct-add-code" value={code} onChange={(event) => setCode(event.target.value)} placeholder="예: CS.49000" />
            </Row>
            <Row label="학점" htmlFor="direct-add-credits">
              <Input id="direct-add-credits" type="number" min="1" max="30" step="1" value={credits} onChange={(event) => setCredits(event.target.value)} />
            </Row>
          </div>
          <Row label="이수 구분" htmlFor="direct-add-kind">
            <Select items={kindItems} value={kind} onValueChange={(next) => { if (next) setKind(next) }}>
              <SelectTrigger id="direct-add-kind" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                {kindItems.map((item) => <SelectItem value={item.value} key={item.value}>{item.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </Row>
          <Row label="넣을 학기" htmlFor="direct-add-semester">
            <Select items={semesterItems} value={semesterId} onValueChange={(next) => { if (next) setSemesterId(next) }}>
              <SelectTrigger id="direct-add-semester" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                {semesterItems.map((item) => <SelectItem value={item.value} key={item.value}>{item.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </Row>
          <div className="mt-1 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>취소</Button>
            <Button type="submit" disabled={!ready}>추가</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
