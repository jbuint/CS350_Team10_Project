import { cn } from 'cn'

const DAYS = ['월', '화', '수', '목', '금']
const LABEL_WIDTH = 44

// 요일 칸의 왼쪽 위치와 너비. 시간 라벨 칸을 뺀 나머지를 5등분
function column(day, inset = 0) {
  return {
    left: `calc(${LABEL_WIDTH}px + (100% - ${LABEL_WIDTH}px) * ${day} / 5 + ${inset}px)`,
    width: `calc((100% - ${LABEL_WIDTH}px) / 5 - ${inset * 2}px)`,
  }
}

function ClassBlock({ section, tag, required, style, compact }) {
  return (
    <div
      className={cn(
        'absolute overflow-hidden rounded-md leading-[1.45] whitespace-nowrap',
        compact ? 'px-1 pt-0.5 text-[10px]' : 'px-2 pt-1.5 text-xs',
        required ? 'bg-primary text-primary-foreground' : 'border border-(--brand-100) bg-accent',
      )}
      style={style}
    >
      <p className={cn('font-semibold', !required && 'text-primary')}>{section.name}</p>
      {!compact && (
        <p className={cn(!required && 'text-(--neutral-700)')}>
          {section.code} {section.section} · {section.credits}학점{tag && ` · ${tag}`}
        </p>
      )}
    </div>
  )
}

// FR-10.4 · FR-10.6: 불가능 시간은 회색, 필수 과목은 진한 남색, 고정 분반은 표시
export default function WeekGrid({
  sections = [],
  blocked = [],
  mandatory = [],
  locked = {},
  compact = false,
  startHour = 9,
  endHour = 18,
}) {
  const rowHeight = compact ? 24 : 48
  const hours = Array.from({ length: endHour - startHour }, (_, i) => startHour + i)
  const blockedDays = new Set(blocked.map((b) => b.day))

  // 분 → 그리드 안 y 좌표. 표시 범위를 벗어나면 잘라냄
  const y = (minutes) => {
    const clamped = Math.min(Math.max(minutes, startHour * 60), endHour * 60)
    return ((clamped - startHour * 60) / 60) * rowHeight
  }

  const tagOf = (s) => {
    if (mandatory.includes(s.code)) return '필수'
    if (locked[s.code] === s.section) return '분반 고정'
    return ''
  }

  return (
    <div>
      <div className="flex">
        <div className="shrink-0" style={{ width: LABEL_WIDTH }} />
        {DAYS.map((d, i) => (
          <div
            key={d}
            className={cn(
              'flex h-9 flex-1 items-center justify-center border-b border-l text-sm leading-[1.45] font-semibold',
              blockedDays.has(i) && 'text-muted-foreground',
            )}
          >
            {d}
          </div>
        ))}
      </div>

      <div className="relative" style={{ height: hours.length * rowHeight }}>
        {hours.map((h, i) => (
          <div key={h} className="absolute inset-x-0 h-px bg-muted" style={{ top: i * rowHeight }}>
            {!compact && <span className="absolute top-1 left-3 text-xs leading-[1.45] text-muted-foreground">{h}</span>}
          </div>
        ))}
        {DAYS.map((d, i) => (
          <div key={d} className="absolute inset-y-0 w-px bg-border" style={{ left: column(i).left }} />
        ))}

        {blocked.map((b, i) => (
          <div
            key={`blocked-${i}`}
            className="absolute bg-(--blocked)"
            style={{ top: y(b.start), height: y(b.end) - y(b.start), ...column(b.day, 0.5) }}
          />
        ))}

        {sections.flatMap((s) =>
          s.times.map((t, i) => (
            <ClassBlock
              key={`${s.code}-${s.section}-${i}`}
              section={s}
              tag={tagOf(s)}
              required={mandatory.includes(s.code)}
              compact={compact}
              style={{ top: y(t.start) + 3, height: y(t.end) - y(t.start) - 6, ...column(t.day, 4) }}
            />
          )),
        )}
      </div>
    </div>
  )
}
