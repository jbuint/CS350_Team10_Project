import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import BasicAcademicProfileDialog from './BasicAcademicProfileDialog.jsx'
import { GraduationForm } from '../requirements/GraduationForm.jsx'
import { fromAcademicProfile, toAcademicProfile } from '../requirements/requirements.js'
import ruleData from '../requirements/rules.json'

// The first term on the uploaded transcript is usually the admission year; the student confirms it.
function suggestedAdmissionYear(history = []) {
  const years = history.map((semester) => semester.year).filter((year) => year >= 2016 && year <= 2026)
  return years.length ? Math.min(...years) : undefined
}

export default function AcademicProfileDialog({ profile, history, initialSetup, onClose, onSave, onSignOut }) {
  const graduation = fromAcademicProfile(profile, ruleData.tracks)
  const supported = graduation && typeof graduation.admissionYear === 'number'
    && graduation.admissionYear >= 2016 && graduation.admissionYear <= 2026
  const [basic, setBasic] = useState(Boolean(profile && !supported))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function submit(graduation) {
    if (saving) return
    setSaving(true)
    setError('')
    const result = await onSave(toAcademicProfile(graduation, ruleData.tracks))
    if (result !== 'saved') {
      setError('프로필을 저장하지 못했어요. 다시 시도해 주세요.')
      setSaving(false)
    }
  }

  if (basic) return (
    <BasicAcademicProfileDialog profile={profile} initialSetup={initialSetup} onClose={onClose}
      onSave={onSave} onSignOut={onSignOut} onBulletin={() => setBasic(false)} />
  )

  const cancel = initialSetup
    ? onSignOut && <Button type="button" variant="outline" size="lg" onClick={onSignOut} disabled={saving}>로그아웃</Button>
    : <Button type="button" variant="outline" size="lg" onClick={onClose} disabled={saving}>취소</Button>

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !saving && !initialSetup) onClose() }}>
      <DialogContent className="planner-dialog" showCloseButton={false}>
        <DialogTitle>학사 프로필</DialogTitle>
        <DialogDescription>입학년도와 전공을 기준으로 졸업요건을 계산합니다.</DialogDescription>
        <GraduationForm
          suggestedYear={suggestedAdmissionYear(history)}
          value={supported ? graduation : null} tracks={ruleData.tracks}
          submit={submit} cancel={cancel} saving={saving} error={error}
        />
        {!profile?.tracks?.length && <button type="button" className="planner-text-button underline self-start"
          onClick={() => setBasic(true)} disabled={saving}>입학년도·전공이 목록에 없어요</button>}
      </DialogContent>
    </Dialog>
  )
}
