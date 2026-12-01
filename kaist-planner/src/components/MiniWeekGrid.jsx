import { cn } from 'cn'

const DAYS = ['월', '화', '수', '목', '금']
const LABEL_WIDTH = 22
const HEADER_HEIGHT = 18
const ROW_HEIGHT = 20

function column(day, inset = 0) {
  return {
    left: `calc(${LABEL_WIDTH}px + (100% - ${LABEL_WIDTH}px) * ${day} / 5 + ${inset}px)`,
    width: `calc((100% - ${LABEL_WIDTH}px) / 5 - ${inset * 2}px)`,
  }
}

// 비교 화면용 작은 주간 시간표. 과목명만 보여주고, 수업 없는 요일은 회색으로 칠함
export default function MiniWeekGrid({ sections, mandatory = [], startHour = 9, endHour = 18 }) {
  const hours = Array.from({ length: endHour - startHour }, (_, i) => startHour + i)
  const busy = new Set(sections.flatMap((s) => s.times.map((t) => t.day)))

  const y = (minutes) => {
    const clamped = Math.min(Math.max(minutes, startHour * 60), endHour * 60)
    return HEADER_HEIGHT + ((clamped - startHour * 60) / 60) * ROW_HEIGHT
  }

  return (
    <div className="relative w-80 overflow-hidden" style={{ height: HEADER_HEIGHT + hours.length * ROW_HEIGHT }}>
      {DAYS.map((d, i) => (
        <span key={d} className="absolute top-0.5 text-center text-[10px] font-semibold text-muted-foreground" style={column(i)}>
          {d}
        </span>
      ))}
      {DAYS.map((d, i) =>
        busy.has(i) ? null : (
          <div key={d} className="absolute bottom-0 bg-muted" style={{ top: HEADER_HEIGHT, ...column(i) }} />
        ),
      )}

      {hours.map((h, i) => (
        <div key={h} className="absolute inset-x-0 h-px bg-muted" style={{ top: HEADER_HEIGHT + i * ROW_HEIGHT }}>
          <span className="absolute top-0.5 left-0.5 text-[9px] text-muted-foreground">{h}</span>
        </div>
      ))}
      {[...DAYS, ''].map((d, i) => (
        <div key={i} className="absolute bottom-0 w-px bg-muted" style={{ top: HEADER_HEIGHT, left: column(i).left }} />
      ))}

      {sections.flatMap((s) =>
        s.times.map((t, i) => {
          const required = mandatory.includes(s.code)
          return (
            <div
              key={`${s.code}-${s.section}-${i}`}
              className={cn(
                'absolute overflow-hidden rounded-[3px] px-0.75 pt-0.5 text-[8px] font-semibold',
                required ? 'bg-primary text-primary-foreground' : 'bg-(--brand-100) text-primary',
              )}
              style={{ top: y(t.start) + 1, height: y(t.end) - y(t.start) - 2, ...column(t.day, 1.5) }}
            >
              {s.name}
            </div>
          )
        }),
      )}
    </div>
  )
}
