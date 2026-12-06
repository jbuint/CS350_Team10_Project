import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { isAcademicProfile } from '../../../shared/academicProfile.js'
import { ACADEMIC_DEPARTMENTS, requiresSecondaryMajor, TRACK_LABELS } from './academicRequirements.js'

const latestYear = new Date().getFullYear() + 1

export default function AcademicProfileDialog({ profile, initialSetup, onClose, onSave, onSignOut }) {
  const [year, setYear] = useState(profile?.admissionYear ?? '')
  const [major, setMajor] = useState(profile?.major ?? '')
  const [track, setTrack] = useState(profile?.track ?? 'undecided')
  const [secondary, setSecondary] = useState(profile?.secondaryMajor ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const needsDepartment = requiresSecondaryMajor(track)
  const draft = { admissionYear: Number(year), major, track, secondaryMajor: needsDepartment ? secondary : null }

  async function submit(event) {
    event.preventDefault()
    if (saving || !isAcademicProfile(draft) || draft.admissionYear > latestYear) return
    setSaving(true)
    setError('')
    const result = await onSave(draft)
    if (result !== 'saved') {
      setError('프로필을 저장하지 못했어요. 다시 시도해 주세요.')
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !saving && !initialSetup) onClose() }}>
      <DialogContent className="planner-dialog" showCloseButton={false}>
        <DialogTitle>학사 프로필</DialogTitle>
        <DialogDescription>입학년도와 전공을 기준으로 졸업요건을 계산합니다.</DialogDescription>
        <form className="planner-form" onSubmit={submit}>
          <label className="planner-field">
            입학년도
            <Input type="number" min="1971" max={latestYear} required placeholder="예 2023"
              value={year} onChange={(event) => setYear(event.target.value)} />
          </label>
          <div className="planner-field">
            <label htmlFor="academic-major">주전공</label>
            <select id="academic-major" className="academic-select" required value={major} onChange={(event) => {
              setMajor(event.target.value)
              if (secondary === event.target.value) setSecondary('')
            }}>
              <option value="">주전공 선택</option>
              {ACADEMIC_DEPARTMENTS.map((name) => <option key={name}>{name}</option>)}
            </select>
          </div>
          <div className="planner-field">
            <label htmlFor="academic-track">추가전공 유형</label>
            <select id="academic-track" className="academic-select" value={track} onChange={(event) => setTrack(event.target.value)}>
              {Object.entries(TRACK_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </div>
          {needsDepartment && (
            <div className="planner-field">
              <label htmlFor="academic-secondary">추가전공 학과</label>
              <select id="academic-secondary" className="academic-select" required value={secondary} onChange={(event) => setSecondary(event.target.value)}>
                <option value="">학과 선택</option>
                {ACADEMIC_DEPARTMENTS.filter((name) => name !== major).map((name) => <option key={name}>{name}</option>)}
              </select>
            </div>
          )}
          {error && <p className="planner-warning" role="alert">{error}</p>}
          <div className="flex justify-end gap-2">
            {initialSetup && onSignOut && <Button type="button" variant="outline" onClick={onSignOut} disabled={saving}>로그아웃</Button>}
            {!initialSetup && <Button type="button" variant="outline" onClick={onClose} disabled={saving}>취소</Button>}
            <Button type="submit" disabled={saving || !isAcademicProfile(draft)}>{saving ? '저장 중…' : '저장'}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
