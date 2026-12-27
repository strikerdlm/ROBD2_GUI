import type { Sample, Source } from '../types/index.ts'
import { csv } from './telemetry.ts'

// Preserve acquisition order and actual UTC timestamps. Count each break once,
// even if the interval is long and the sample sequence also jumps.
export function interruption(before: Sample, after: Sample) {
  if (after.ts <= before.ts) return 'Clock repeated or reversed'
  if (after.seq !== before.seq + 1) return 'Sequence break'
  if (after.ts - before.ts > 3500) return 'Long interval'
  return null
}

export function assess(samples: Sample[]) {
  const breaks: { before: Sample; after: Sample; reason: string }[] = []
  let longest: number | null = null
  let paired = 0
  for (const [i, after] of samples.entries()) {
    if (after.spo2 != null && after.pulse != null) paired++
    if (!i) continue
    const before = samples[i - 1]
    const delta = after.ts - before.ts
    if (delta > 0) longest = Math.max(longest ?? 0, delta)
    const reason = interruption(before, after)
    if (reason) breaks.push({ before, after, reason })
  }
  return { breaks, longest, paired, count: samples.length }
}

export type Quality = ReturnType<typeof assess>

export function breakCsv({ breaks }: Quality, source: Source) {
  return csv([
    ['source', 'previous_sequence', 'next_sequence', 'previous_utc', 'next_utc', 'interval_ms', 'reason'],
    ...breaks.map(({ before, after, reason }) => [
      source, before.seq, after.seq, new Date(before.ts).toISOString(),
      new Date(after.ts).toISOString(), after.ts - before.ts, reason,
    ]),
  ])
}
