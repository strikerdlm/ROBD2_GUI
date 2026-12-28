import { interruption } from '../services/quality.ts'
import type { Timeline } from '../services/review.ts'
import type { Metric } from '../types/index.ts'

export interface Series {
  values: (number | null)[]
  times: number[]
  shift: number
  broken: (i: number) => boolean
}

export function channel(line: Timeline, key: Metric, shift = 0): Series {
  return {
    values: line.samples.map(s => s[key]), times: line.times, shift,
    broken: i => !!interruption(line.samples[i - 1], line.samples[i]),
  }
}

export function extent(series: Series[], end: number) {
  let lo = Infinity, hi = -Infinity
  for (const { values, times, shift } of series) {
    for (const [i, value] of values.entries()) {
      if (value == null || times[i] + shift < 0 || times[i] + shift > end) continue
      lo = Math.min(lo, value)
      hi = Math.max(hi, value)
    }
  }
  return { lo, hi, y: (value: number) => hi === lo ? 50 : 85 - 70 * ((value - lo) / (hi - lo)) }
}

// Keep first, last and extrema per horizontal bin on long recordings.
// Never decimate across a missing reading, sequence break or clock reset.
export function geometry(series: Series, end: number, y: (v: number) => number) {
  const { values, times, shift } = series
  const paths: { line: string; start: number; stop: number; lastY: number }[] = []
  const gaps: { x: number; width: number }[] = []
  const x = (i: number) => +(1200 * ((times[i] + shift) / Math.max(1, end))).toFixed(3)
  let start = -1, missing: number | null = null
  function finish(last: number) {
    if (start < 0) return
    let line = ''
    for (let i = start; i <= last;) {
      const bin = Math.floor(x(i))
      let low = i, high = i, j = i + 1
      while (j <= last && Math.floor(x(j)) === bin) {
        if (values[j]! < values[low]!) low = j
        if (values[j]! > values[high]!) high = j
        j++
      }
      const indices = new Set([i, Math.min(low, high), Math.max(low, high), j - 1])
      for (const index of indices) {
        line += (line ? 'L' : 'M') + x(index) + ' ' + y(values[index]!).toFixed(2)
      }
      i = j
    }
    paths.push({ line, start: x(start), stop: x(last), lastY: y(values[last]!) })
    start = -1
  }

  for (let i = 0; i < times.length; i++) {
    if (times[i] + shift < 0) continue
    if (times[i] + shift > end) { finish(i - 1); break }
    if (i && series.broken(i)) {
      finish(i - 1)
      missing ??= Math.max(0, x(i - 1))
    }
    if (values[i] == null) {
      finish(i - 1)
      missing ??= x(i)
    } else {
      if (missing != null) {
        gaps.push({ x: missing, width: Math.max(1, x(i) - missing) })
        missing = null
      }
      if (start < 0) start = i
    }
  }
  finish(times.length - 1)
  if (missing != null) gaps.push({ x: missing, width: Math.max(1, 1200 - missing) })
  return { paths, gaps }
}
