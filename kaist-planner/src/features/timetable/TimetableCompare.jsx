import MiniWeekGrid from './MiniWeekGrid.jsx'
import { formatClock, summarize } from './timetable.js'

// UI-8: compare the alternatives side by side and pick one.
export default function TimetableCompare({ timetables, pick, mandatory, onPick }) {
  return (
    <div className="timetable-compare">
      {timetables.map((timetable, index) => {
        const { freeDays, first, last, note } = summarize(timetable.sections)
        const selected = index === pick
        return (
          <section key={index} className="compare-card" data-selected={selected} aria-label={`시간표 ${String.fromCharCode(65 + index)}`}>
            <p className="option-title">
              <span>시간표 {String.fromCharCode(65 + index)}</span>
              <span>{timetable.credits}학점</span>
            </p>
            {note && <p className="option-note">{note}</p>}
            <MiniWeekGrid sections={timetable.sections} mandatory={mandatory} />
            <dl>
              <div><dt>공강</dt><dd>{freeDays.length ? freeDays.join('·') : '-'}</dd></div>
              <div><dt>첫 수업 / 마지막</dt><dd>{formatClock(first)} / {formatClock(last)}</dd></div>
            </dl>
            <button type="button" className="compare-pick" onClick={() => onPick(index)}>
              {selected ? '✓ 선택됨' : '이걸로 고르기'}
            </button>
          </section>
        )
      })}
    </div>
  )
}
