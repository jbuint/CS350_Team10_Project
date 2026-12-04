import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './styles/planner-theme.css'
import TimetablePage from './features/timetable/TimetablePage.jsx'
import { DEFAULT_FORM } from './features/timetable/timetableForm.js'
import sample from './features/timetable/sections.sample.json'

// 피그마 07과 같은 조건으로 시작: 데이타구조 필수, 전산망 개론 A 고정, 금 오후 불가
const figmaForm = { ...DEFAULT_FORM, must: 'CS.20006', lock: 'CS.30401|A', blocked: 'fri-pm' }

createRoot(document.getElementById('timetable')).render(
  <StrictMode>
    <TimetablePage planName="플랜 A" term={sample.term} sections={sample.sections} initialForm={figmaForm} />
  </StrictMode>,
)
