export const DAYS = ['월', '화', '수', '목', '금', '토', '일']

export function isMeeting(time) {
  return time && Number.isInteger(time.day) && time.day >= 0 && time.day < DAYS.length
    && Number.isInteger(time.start) && Number.isInteger(time.end)
    && time.start >= 0 && time.start < time.end && time.end <= 24 * 60
}

export function overlaps(a, b, gap = 0) {
  if (a.day !== b.day) return false
  if (a.dates && b.dates && (a.dates.end < b.dates.start || b.dates.end < a.dates.start)) return false
  return a.start < b.end + gap && b.start < a.end + gap
}

export function plannedTimesConflict(courses) {
  const occupied = []
  for (const course of courses) {
    if (!course.meetings) continue
    if (course.meetings.some((time) => occupied.some((other) => overlaps(time, other)))) return true
    occupied.push(...course.meetings)
  }
  return false
}
