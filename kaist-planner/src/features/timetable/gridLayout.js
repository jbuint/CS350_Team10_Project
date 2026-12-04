// Left offset and width of a weekday column, after the hour labels.
export function dayColumn(day, labelWidth, inset = 0) {
  return {
    left: `calc(${labelWidth}px + (100% - ${labelWidth}px) * ${day} / 5 + ${inset}px)`,
    width: `calc((100% - ${labelWidth}px) / 5 - ${inset * 2}px)`,
  }
}
