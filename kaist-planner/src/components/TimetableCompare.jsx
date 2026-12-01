import { cn } from 'cn'
import MiniWeekGrid from '@/components/MiniWeekGrid'
import { formatClock, summarize } from '@/lib/timetable'

function Row({ label, value }) {
  return (
    <div className="flex w-full py-1.5 text-xs">
      <span className="flex-1 text-muted-foreground">{label}</span>
      <span className="font-semibold">{value}</span>
    </div>
  )
}

// UI-8: 대안 시간표를 나란히 비교하고 하나를 고름
export default function TimetableCompare({ timetables, pick, mandatory, onPick }) {
  return (
    <div className="grid w-full grid-cols-3 items-start gap-4">
      {timetables.map((t, i) => {
        const { freeDays, first, last, note } = summarize(t.sections)
        const selected = i === pick
        return (
          <section
            key={i}
            className={cn(
              'flex flex-col gap-2 rounded-lg border bg-card p-3 leading-[1.45]',
              selected && 'border-primary',
            )}
          >
            <div className="flex w-full text-sm font-semibold">
              <span className="flex-1">시간표 {String.fromCharCode(65 + i)}</span>
              <span>{t.credits}학점</span>
            </div>
            {note && <p className="text-xs text-muted-foreground">{note}</p>}
            <MiniWeekGrid sections={t.sections} mandatory={mandatory} />
            <div className="w-full">
              <Row label="공강" value={freeDays.length > 0 ? freeDays.join('·') : '-'} />
              <Row label="첫 수업 / 마지막" value={`${formatClock(first)} / ${formatClock(last)}`} />
            </div>
            <button
              type="button"
              onClick={() => onPick(i)}
              className={cn('self-start pt-2 text-sm font-semibold', selected && 'text-primary')}
            >
              {selected ? '✓ 선택됨' : '이걸로 고르기'}
            </button>
          </section>
        )
      })}
    </div>
  )
}
