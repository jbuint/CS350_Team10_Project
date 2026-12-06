import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { GraduationForm } from '../requirements/GraduationForm.jsx'
import { fromAcademicProfile, toAcademicProfile } from '../requirements/requirements.js'
import ruleData from '../requirements/rules.json'

export default function AcademicProfileDialog({ profile, initialSetup, onClose, onSave, onSignOut }) {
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

  const cancel = initialSetup
    ? onSignOut && <Button type="button" variant="outline" size="lg" onClick={onSignOut} disabled={saving}>로그아웃</Button>
    : <Button type="button" variant="outline" size="lg" onClick={onClose} disabled={saving}>취소</Button>

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !saving && !initialSetup) onClose() }}>
      <DialogContent className="planner-dialog" showCloseButton={false}>
        <DialogTitle>학사 프로필</DialogTitle>
        <DialogDescription>입학년도와 전공을 기준으로 졸업요건을 계산합니다.</DialogDescription>
        <GraduationForm
          value={fromAcademicProfile(profile, ruleData.tracks)} tracks={ruleData.tracks}
          submit={submit} cancel={cancel} saving={saving} error={error}
        />
      </DialogContent>
    </Dialog>
  )
}
