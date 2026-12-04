import { dayColumn } from './gridLayout.js'

const DAYS = ['월', '화', '수', '목', '금']
const LABEL_WIDTH = 22
const HEADER_HEIGHT = 18
const ROW_HEIGHT = 20

// Small week view for the comparison screen. Days without classes are shaded.
export default function MiniWeekGrid({ sections, mandatory = [], startHour = 9, endHour = 18 }) {
  const hours = Array.from({ length: endHour - startHour }, (_, index) => startHour + index)
  const busyDays = new Set(sections.flatMap((section) => section.times.map((time) => time.day)))
  const top = (minutes) => {
    const clamped = Math.min(Math.max(minutes, startHour * 60), endHour * 60)
    return HEADER_HEIGHT + ((clamped - startHour * 60) / 60) * ROW_HEIGHT
  }

  return (
    <div className="mini-week" style={{ height: HEADER_HEIGHT + hours.length * ROW_HEIGHT }}>
      {DAYS.map((day, index) => <span key={day} className="mini-day" style={dayColumn(index, LABEL_WIDTH)}>{day}</span>)}
      {DAYS.map((day, index) => !busyDays.has(index) && (
        <div key={day} className="mini-free" style={{ top: HEADER_HEIGHT, ...dayColumn(index, LABEL_WIDTH) }} />
      ))}
      {hours.map((hour, index) => (
        <div key={hour} className="mini-hour" style={{ top: HEADER_HEIGHT + index * ROW_HEIGHT }}><span>{hour}</span></div>
      ))}
      {[...DAYS.keys(), DAYS.length].map((index) => (
        <div key={index} className="mini-column" style={{ top: HEADER_HEIGHT, left: dayColumn(index, LABEL_WIDTH).left }} />
      ))}
      {sections.flatMap((section) => section.times.map((time, index) => (
        <div
          key={`${section.code}-${section.section}-${index}`} className="mini-block"
          data-required={mandatory.includes(section.code)}
          style={{ top: top(time.start) + 1, height: top(time.end) - top(time.start) - 2, ...dayColumn(time.day, LABEL_WIDTH, 1.5) }}
        >
          {section.name}
        </div>
      )))}
    </div>
  )
}
