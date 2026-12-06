import { useState } from 'react'
import { CircleAlert, Plus, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { defaultSettings, profileProblems, TRACK_KINDS, trackLabel, trackName } from './requirements.js'

const YEARS = Array.from({ length: 11 }, (_, index) => String(2016 + index))
const EXTRA_KINDS = ['double-major', 'minor', 'intensive-major', 'special-designated-major', 'interdisciplinary-major']
const MAX_EXTRAS = 5
const YEAR_ITEMS = YEARS.map((value) => ({ value, label: `${value}학번` }))
const KIND_ITEMS = EXTRA_KINDS.map((value) => ({ value, label: TRACK_KINDS[value] }))
const byName = (left, right) => trackName(left).localeCompare(trackName(right), 'ko')
const toItems = (tracks) => tracks.map((track) => ({ value: track.id, label: trackName(track) }))

function TrackSettings({ item, track, onChange }) {
  return Object.entries(track.settings ?? {}).map(([key, options]) => (
    <Select
      key={key} value={item.settings?.[key]} items={options}
      onValueChange={(value) => { if (value) onChange({ ...item.settings, [key]: value }) }}
    >
      <SelectTrigger className="w-full" aria-label={`${trackLabel(track)} 요건 버전`}><SelectValue /></SelectTrigger>
      <SelectContent>
        {options.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
      </SelectContent>
    </Select>
  ))
}

export function GraduationForm({ value, tracks, submit, cancel, saving = false, error = '', suggestedYear }) {
  const [year, setYear] = useState(String(value?.admissionYear ?? suggestedYear ?? 2023))
  const [chosen, setChosen] = useState(value?.tracks ?? [])
  const [kind, setKind] = useState('double-major')
  const [adding, setAdding] = useState('')
  const byId = new Map(tracks.map((track) => [track.id, track]))
  const primary = chosen.find((item) => byId.get(item.id)?.kind === 'primary-major')
  const extras = chosen.filter((item) => item !== primary)
  const primaryTrack = primary && byId.get(primary.id)
  const sameDepartment = (track) => track.departmentCode === primaryTrack?.departmentCode
  // Only tracks that can go with the current primary major are offered.
  const options = (trackKind) => tracks.filter((track) => track.kind === trackKind)
    .filter((track) => !chosen.some((item) => item.id === track.id))
    .filter((track) => {
      if (!primaryTrack) return true
      if (trackKind === 'intensive-major') return sameDepartment(track)
      if (trackKind === 'double-major' || trackKind === 'minor') return !sameDepartment(track)
      return true
    })
    .sort(byName)
  const primaryItems = toItems(tracks.filter((track) => track.kind === 'primary-major').sort(byName))
  const addItems = toItems(options(kind))
  const draft = { admissionYear: Number(year), special: value?.special === true, tracks: chosen }
  const problems = profileProblems(draft, tracks)

  const withSettings = (id) => {
    const settings = defaultSettings(byId.get(id))
    return settings ? { id, settings } : { id }
  }
  const replace = (item, next) => setChosen((items) => items.map((entry) => (entry === item ? next : entry)))
  function choosePrimary(id) {
    if (!id || id === primary?.id) return
    const next = byId.get(id)
    // Drop extra tracks the new primary major rules out.
    const fits = (item) => {
      const track = byId.get(item.id)
      if (track?.kind === 'intensive-major') return track.departmentCode === next.departmentCode
      if (track?.kind === 'double-major' || track?.kind === 'minor') return track.departmentCode !== next.departmentCode
      return true
    }
    setChosen((items) => [withSettings(id), ...items.filter((item) => item !== primary && fits(item))])
  }
  function addTrack() {
    if (!adding || chosen.some((item) => item.id === adding) || extras.length >= MAX_EXTRAS) return
    setChosen((items) => [...items, withSettings(adding)])
    setAdding('')
  }

  return (
    <form className="planner-form" onSubmit={(event) => {
      event.preventDefault()
      if (!problems.length) submit(draft)
    }}>
      <div className="graduation-fields">
        <div className="planner-field">
          <span id="graduation-year-label">학번</span>
          <Select value={year} items={YEAR_ITEMS} onValueChange={(next) => { if (next) setYear(next) }}>
            <SelectTrigger className="w-full" aria-labelledby="graduation-year-label"><SelectValue /></SelectTrigger>
            <SelectContent>{YEARS.map((item) => <SelectItem key={item} value={item}>{item}학번</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="planner-field">
          <span id="graduation-primary-label">주전공</span>
          <Select value={primary?.id ?? ''} items={primaryItems} onValueChange={choosePrimary}>
            <SelectTrigger className="w-full" aria-labelledby="graduation-primary-label"><SelectValue placeholder="학과 고르기" /></SelectTrigger>
            <SelectContent>
              {primaryItems.map((item) => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}
            </SelectContent>
          </Select>
          {primary && <TrackSettings item={primary} track={byId.get(primary.id)} onChange={(settings) => replace(primary, { ...primary, settings })} />}
        </div>
      </div>

      <div className="planner-field">
        <span>추가 전공</span>
        {extras.length === 0 && <p className="form-hint">복수전공, 부전공, 심화전공 등을 더할 수 있어요.</p>}
        <ul className="graduation-tracks">
          {extras.map((item) => {
            const track = byId.get(item.id)
            return (
              <li key={item.id}>
                <div className="graduation-track">
                  <span>{track ? trackLabel(track) : item.id}</span>
                  <Button
                    type="button" variant="ghost" size="icon-sm" aria-label={`${track ? trackLabel(track) : item.id} 빼기`}
                    onClick={() => setChosen((items) => items.filter((entry) => entry !== item))}
                  >
                    <X className="size-4" aria-hidden="true" />
                  </Button>
                </div>
                {track && <TrackSettings item={item} track={track} onChange={(settings) => replace(item, { ...item, settings })} />}
              </li>
            )
          })}
        </ul>
        <div className="graduation-add">
          <Select value={kind} items={KIND_ITEMS} onValueChange={(next) => { if (next) { setKind(next); setAdding('') } }}>
            <SelectTrigger aria-label="추가할 과정 종류"><SelectValue /></SelectTrigger>
            <SelectContent>{KIND_ITEMS.map((item) => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}</SelectContent>
          </Select>
          <Select value={adding} items={addItems} onValueChange={(next) => setAdding(next ?? '')}>
            <SelectTrigger className="min-w-0 flex-1" aria-label="추가할 학과"><SelectValue placeholder="학과 고르기" /></SelectTrigger>
            <SelectContent>
              {addItems.map((item) => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}
            </SelectContent>
          </Select>
          <Button type="button" variant="outline" disabled={!adding || extras.length >= MAX_EXTRAS} onClick={addTrack}>
            <Plus className="size-4" aria-hidden="true" /> 추가
          </Button>
        </div>
      </div>

      {error && <p className="planner-warning" role="alert">{error}</p>}
      {problems.length > 0 && chosen.length > 0 && (
        <div className="graduation-problems" role="alert">
          {problems.map((problem) => (
            <p className="planner-warning" key={problem}><CircleAlert className="size-3" aria-hidden="true" /> {problem}</p>
          ))}
        </div>
      )}
      <p className="form-hint">KAIST 학사요람의 입학년도별 이수요건을 따라요.</p>
      <div className="planner-form-buttons">
        {cancel}
        <Button type="submit" size="lg" disabled={saving || problems.length > 0}>{saving ? '저장 중…' : '저장'}</Button>
      </div>
    </form>
  )
}
