import type { Marker, Metric, Sample, Session } from '../types/index.ts'
import { interruption, assess } from './quality.ts'
import { eventIntervals, taskSummary } from './training.ts'
import { metrics, stats } from './telemetry.ts'

export const keys: Metric[] = ['altitude', 'o2', 'spo2', 'pulse', 'pressure']
export const sourceLabel = { demo: 'Demo mode', device: 'Serial device', emulator: 'Emulator' } as const
export const quickEvents = {
  cue: 'Task cue', response: 'Response marked', observation: 'Observation', equipment: 'Equipment check',
  recognition: 'Spontaneous report', prompt: 'Instructor prompt', prompted: 'Prompted report',
  action: 'Action started', verified: 'Completion verified', recovery: 'Recovery review',
  baseline: 'Baseline noted', signal: 'Probe problem', override: 'Manual override',
} as const

export type Moment = {
  at: number
  label: string
  kind: 'marker' | 'review' | 'phase' | 'gap' | 'signal' | 'external'
  custom?: boolean
  number?: number
}

export function eventLabel(marker: Marker) {
  return marker.kind && marker.kind in quickEvents
    ? quickEvents[marker.kind as keyof typeof quickEvents]
    : marker.label
}

export function newPhase(before: Sample, next: Sample) {
  if (next.program !== before.program || interruption(before, next)) return true
  // In flight simulator mode the target and step clock can reset every second.
  if (next.program === 99 || next.program === 0) return false
  return before.target !== next.target || (next.elapsed ?? 0) < (before.elapsed ?? 0)
}

export function timeline(session: Session) {
  const { samples, markers } = session
  const times = [0]
  const phases: number[] = []
  const events: Moment[] = []
  const bySeq = new Map<number, number>()
  let clockReset = false
  for (const [i, after] of samples.entries()) {
    bySeq.set(after.seq, i)
    const before = samples[i - 1]
    const gap = before && interruption(before, after)
    if (before) {
      const delta = after.ts - before.ts
      // Preserve acquisition order on a reversed UTC clock. Flag the fallback
      // explicitly and disable cross-device alignment in this case.
      if (delta <= 0) clockReset = true
      times.push(times[i - 1] + (delta > 0 ? delta : 2000))
    }
    const at = times[i]
    if (!before || newPhase(before, after)) {
      phases.push(i)
      if (!gap) events.push({ at, kind: 'phase', label: i ? 'Phase change' : 'Recording begins', number: phases.length })
    }
    if (gap) events.push({ at, kind: 'gap', label: gap })
    const missing = after.spo2 == null || after.pulse == null
    if (!before ? missing : (before.spo2 == null || before.pulse == null) !== missing) {
      events.push({ at, kind: 'signal', label: missing ? 'Oximeter data missing' : 'Oximeter data resumes' })
    }
  }
  const annotations = markers.map((m): Moment => {
    const index = bySeq.get(m.seq) ?? 0
    const offset = m.ts - (samples[index]?.ts ?? m.ts)
    const at = times[index] + (clockReset ? 0 : Math.max(0, offset))
    return { at, label: eventLabel(m), custom: !m.kind || m.kind === 'live' || m.kind === 'review',
      kind: m.kind === 'review' ? 'review' : 'marker' }
  })
  events.push(...annotations)
  events.sort((a, b) => a.at - b.at)
  const end = Math.max(times.at(-1) ?? 0, events.at(-1)?.at ?? 0)
  return { times, phases, events, annotations, end, clockReset, samples }
}

export type Timeline = ReturnType<typeof timeline>

// Return the latest real point at/before the cursor, never a future value.
export function floorIndex(times: number[], at: number) {
  let left = 0, right = times.length
  while (left < right) {
    const mid = (left + right) >>> 1
    if (times[mid] > at) right = mid
    else left = mid + 1
  }
  return left - 1
}

export function pointAt(line: Timeline, at: number) {
  const i = floorIndex(line.times, at)
  if (i < 0 || at > line.end || at - line.times[i] > 3500) return undefined
  return line.samples[i]
}

export function phases(line: Timeline) {
  return line.phases.map((index, i) => {
    const rows = line.samples.slice(index, line.phases[i + 1])
    const first = rows[0]
    const means = Object.fromEntries(keys.map(key => [key, stats(rows, key)?.mean ?? null]))
    return {
      start: line.times[index], stop: line.times[index + rows.length - 1],
      program: first.program, target: first.program === 99 ? null : first.target,
      count: rows.length, means, paired: assess(rows).paired,
    }
  })
}

export function patterns(samples: Sample[]) {
  let repeated = 0, missing = 0, longest = 0, consecutive = 0
  for (const [i, row] of samples.entries()) {
    if (row.deviceTime === samples[i - 1]?.deviceTime) repeated++
    if (row.spo2 == null || row.pulse == null) {
      missing++
      longest = Math.max(longest, ++consecutive)
    } else consecutive = 0
  }
  return { repeated, missing, longest }
}

export function researchDataset(sessions: Session[], full: boolean) {
  return {
    schema: 'robd2.research/1',
    exportedUTC: new Date().toISOString(), includesNamesAndRawReplies: full, includesStudyCodes: true,
    columns: { ...Object.fromEntries(Object.entries(metrics).map(([key, metric]) => [key, metric.unit])),
      elapsed: 's', remaining: 's', time_s: 's since first sample UTC',
      ...(full && { ts: 'UTC epoch ms', deviceTime: 'Instrument clock, time zone unknown' }) },
    serial: { baud: 9600, mode: '8N1', nominalPeriodSeconds: 2 },
    sessions: sessions.map(({ samples, markers, details, started, source, name, port, status }, i) => {
      const { paired, longest, breaks } = assess(samples)
      return {
        index: i + 1, source, status,
        study: details?.study, subject: details?.subject, tags: details?.tags,
        version: details?.version, count: samples.length, paired, longestIntervalMs: longest,
        breaks: breaks.map(({ after, reason }) => ({ seq: after.seq, reason })),
        patterns: patterns(samples),
        timing: eventIntervals(markers, samples),
        tasks: details?.tasks?.map(run => ({ phase: run.phase, version: run.version, input: run.input, ...taskSummary(run) })),
        ...(full && { name, port, started, details }),
        markers: markers.map(m => ({ kind: m.kind ?? 'live', seq: m.seq,
          time_s: (m.ts - started) / 1000, ...(full && m) })),
        // Keep the reduced schema an allowlist as the recorder gains fields.
        samples: samples.map(s => ({
          seq: s.seq, time_s: (s.ts - started) / 1000, program: s.program, altitude: s.altitude,
          target: s.target, o2: s.o2, pressure: s.pressure, elapsed: s.elapsed,
          remaining: s.remaining, spo2: s.spo2, pulse: s.pulse,
          ...(full && { ts: s.ts, deviceTime: s.deviceTime, raw: s.raw }),
        })),
      }
    }),
  }
}
