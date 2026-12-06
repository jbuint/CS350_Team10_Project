import { DAYS } from '../../../shared/meetingTimes.js'

export function dayColumn(day, labelWidth, inset = 0) {
  return {
    left: `calc(${labelWidth}px + (100% - ${labelWidth}px) * ${day} / ${DAYS.length} + ${inset}px)`,
    width: `calc((100% - ${labelWidth}px) / ${DAYS.length} - ${inset * 2}px)`,
  }
}

export function hourBounds(sections, firstHour, lastHour) {
  const meetings = sections.flatMap((section) => section.times ?? [])
  return [
    Math.min(firstHour, ...meetings.map((time) => Math.floor(time.start / 60))),
    Math.max(lastHour, ...meetings.map((time) => Math.ceil(time.end / 60))),
  ]
}

export function clockLabel(minutes) {
  const hour = Math.floor(minutes / 60)
  return `${String(hour).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}
