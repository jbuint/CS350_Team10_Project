import { dayColumn } from './gridLayout.js'
import { DAYS, HOURS, cellKey } from './timetableForm.js'
import { componentOf } from './timetable.js'

const LABEL_WIDTH = 44
const ROW_HEIGHT = 48
const START = HOURS[0] * 60
const END = (HOURS.at(-1) + 1) * 60

function sectionTag(section, mandatory, locked) {
  if (mandatory.includes(section.code)) return '필수'
  if (locked[section.code] === section.section) return '분반 고정'
  return ''
}

const top = (minutes) => ((Math.min(Math.max(minutes, START), END) - START) / 60) * ROW_HEIGHT

export default function WeekGrid({ sections = [], blocked = [], mandatory = [], locked = {}, onToggleCell }) {
  return (
    <div className="week-grid">
      <div className="week-head">
        <span />
        {DAYS.map((day, index) => (
          <span key={day} data-blocked={HOURS.every((hour) => blocked.includes(cellKey(index, hour)))}>{day}</span>
        ))}
      </div>
      <div className="week-body" style={{ height: HOURS.length * ROW_HEIGHT }}>
        {HOURS.map((hour, index) => (
          <div key={hour} className="week-hour" style={{ top: index * ROW_HEIGHT }}><span>{hour}</span></div>
        ))}
        {DAYS.map((day, index) => (
          <div key={day} className="week-column" style={{ left: dayColumn(index, LABEL_WIDTH).left }} />
        ))}
        {DAYS.flatMap((day, dayIndex) => HOURS.map((hour, hourIndex) => {
          const on = blocked.includes(cellKey(dayIndex, hour))
          return (
            <button
              key={cellKey(dayIndex, hour)} type="button" className="week-cell" data-blocked={on}
              aria-label={`${day} ${hour}시 불가능 시간 ${on ? '풀기' : '지정'}`} aria-pressed={on}
              disabled={!onToggleCell} onClick={() => onToggleCell(cellKey(dayIndex, hour))}
              style={{ top: hourIndex * ROW_HEIGHT, height: ROW_HEIGHT, ...dayColumn(dayIndex, LABEL_WIDTH) }}
            />
          )
        }))}
        {sections.flatMap((section) => section.times.map((time, index) => {
          const tag = sectionTag(section, mandatory, locked)
          const component = componentOf(section)
          return (
            <div
              key={`${section.code}-${component}-${section.section}-${index}`} className="class-block"
              data-required={mandatory.includes(section.code)}
              style={{ top: top(time.start) + 3, height: top(time.end) - top(time.start) - 6, ...dayColumn(time.day, LABEL_WIDTH, 4) }}
            >
              <strong>{section.name}{component !== '강의' && ` ${component}`}</strong>
              <small>{section.code} {section.section} · {section.credits ? `${section.credits}학점` : component}{tag && ` · ${tag}`}</small>
            </div>
          )
        }))}
      </div>
    </div>
  )
}
