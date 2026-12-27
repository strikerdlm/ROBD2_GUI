import type { Metric, Sample } from '../types/index.ts'
import { interruption } from '../services/quality.ts'

// Split on both missing channels and missed acquisitions. A single point
// remains visible even when there is no line to draw.
export function segments(samples: Sample[], key: Metric, x: (ts: number, index: number) => number, y: (v: number) => number) {
  const lines: { path: string; from: number; to: number; lastY: number }[] = []
  let last: Sample | undefined
  for (const [i, sample] of samples.entries()) {
    const value = sample[key]
    if (value == null) {
      last = undefined
      continue
    }
    const px = +x(sample.ts, i).toFixed(2)
    const py = +y(value).toFixed(2)
    if (!last || interruption(last, sample)) {
      lines.push({ path: 'M' + px + ' ' + py, from: px, to: px, lastY: py })
    } else {
      const line = lines[lines.length - 1]
      line.path += 'L' + px + ' ' + py
      line.to = px
      line.lastY = py
    }
    last = sample
  }
  return lines
}

const bounds = {
  spo2: [80, 100], pulse: [60, 120], o2: [10, 22],
  pressure: [0, 2], altitude: [0, 16000], target: [0, 16000],
}

export function scale(samples: Sample[], key: Metric) {
  let [low, high] = bounds[key]
  const step = (high - low) / 4
  for (const sample of samples) {
    const value = sample[key]
    if (value == null) continue
    low = Math.min(low, step * Math.floor(value / step))
    high = Math.max(high, step * Math.ceil(value / step))
  }
  return { low, high }
}
