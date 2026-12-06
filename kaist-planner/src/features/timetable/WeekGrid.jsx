import { clockLabel, dayColumn, hourBounds } from './gridLayout.js'
import { DAYS, HOURS, cellKey } from './timetableForm.js'
import { componentOf } from './timetable.js'

const LABEL_WIDTH = 44
const ROW_HEIGHT = 48

function sectionTag(section, mandatory, locked) {
  if (mandatory.includes(section.code)) return '필수'
  if (locked[section.code] === section.section) return '분반 고정'
  return ''
}


export default function WeekGrid({ sections = [], blocked = [], mandatory = [], locked = {}, onToggleCell }) {
  const [first, last] = hourBounds(sections, 8, 24)
  const hours = HOURS.filter((hour) => hour >= first && hour < last)
  const top = (minutes) => (minutes / 60 - first) * ROW_HEIGHT

  return (
    <div className="week-grid-scroll">
      <div className="week-grid">
        <div className="week-head">
          <span />
          {DAYS.map((day, index) => (
            <span key={day} data-blocked={hours.every((hour) => blocked.includes(cellKey(index, hour)))}>{day}</span>
          ))}
        </div>
        <div className="week-body" style={{ height: hours.length * ROW_HEIGHT }}>
          {hours.map((hour, index) => (
            <div key={hour} className="week-hour" style={{ top: index * ROW_HEIGHT }}><span>{String(hour).padStart(2, '0')}:00</span></div>
          ))}
          {DAYS.map((day, index) => (
            <div key={day} className="week-column" style={{ left: dayColumn(index, LABEL_WIDTH).left }} />
          ))}
          {DAYS.flatMap((day, dayIndex) => hours.map((hour, hourIndex) => {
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
            const clock = `${clockLabel(time.start)}–${clockLabel(time.end)}`
            return (
              <div
                key={`${section.sectionId ?? `${section.code}-${component}-${section.section}`}-${index}`} className="class-block"
                title={`${section.name} ${section.section} · ${DAYS[time.day]} ${clock}`}
                data-required={mandatory.includes(section.code)}
                style={{ top: top(time.start) + 3, height: top(time.end) - top(time.start) - 6, ...dayColumn(time.day, LABEL_WIDTH, 4) }}
              >
                <strong>{section.name}{component !== '강의' && ` ${component}`}</strong>
                <small>{clock} · {section.section}{tag && ` · ${tag}`}</small>
              </div>
            )
          }))}
        </div>
      </div>
    </div>
  )
}
