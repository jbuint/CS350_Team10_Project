import { dayColumn } from './gridLayout.js'

const DAYS = ['월', '화', '수', '목', '금']
const LABEL_WIDTH = 44
const ROW_HEIGHT = 48

function sectionTag(section, mandatory, locked) {
  if (mandatory.includes(section.code)) return '필수'
  if (locked[section.code] === section.section) return '분반 고정'
  return ''
}

export default function WeekGrid({ sections, blocked = [], mandatory = [], locked = {}, startHour = 9, endHour = 18 }) {
  const hours = Array.from({ length: endHour - startHour }, (_, index) => startHour + index)
  const blockedDays = new Set(blocked.map((range) => range.day))
  const top = (minutes) => {
    const clamped = Math.min(Math.max(minutes, startHour * 60), endHour * 60)
    return ((clamped - startHour * 60) / 60) * ROW_HEIGHT
  }

  return (
    <div className="week-grid">
      <div className="week-head">
        <span />
        {DAYS.map((day, index) => <span key={day} data-blocked={blockedDays.has(index)}>{day}</span>)}
      </div>
      <div className="week-body" style={{ height: hours.length * ROW_HEIGHT }}>
        {hours.map((hour, index) => (
          <div key={hour} className="week-hour" style={{ top: index * ROW_HEIGHT }}><span>{hour}</span></div>
        ))}
        {DAYS.map((day, index) => (
          <div key={day} className="week-column" style={{ left: dayColumn(index, LABEL_WIDTH).left }} />
        ))}
        {blocked.map((range, index) => (
          <div
            key={`blocked-${index}`} className="week-blocked"
            style={{ top: top(range.start), height: top(range.end) - top(range.start), ...dayColumn(range.day, LABEL_WIDTH, 0.5) }}
          />
        ))}
        {sections.flatMap((section) => section.times.map((time, index) => {
          const tag = sectionTag(section, mandatory, locked)
          return (
            <div
              key={`${section.code}-${section.section}-${index}`} className="class-block"
              data-required={mandatory.includes(section.code)}
              style={{ top: top(time.start) + 3, height: top(time.end) - top(time.start) - 6, ...dayColumn(time.day, LABEL_WIDTH, 4) }}
            >
              <strong>{section.name}</strong>
              <small>{section.code} {section.section} · {section.credits}학점{tag && ` · ${tag}`}</small>
            </div>
          )
        }))}
      </div>
    </div>
  )
}
