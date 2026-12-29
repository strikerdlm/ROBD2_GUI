import type { CapturePlan, Marker, Sample, Session, TaskRun, Trial } from '../types/index.ts'
import { profile, verification } from './programs.ts'
import { assess, interruption } from './quality.ts'
import { csv } from './telemetry.ts'

export const reports = {
  recognition: 'Spontaneous report', prompted: 'Prompted report',
  ambiguous: 'Review prompt sequence', missing: 'No report marked',
}
export const taskInputs = { keys: 'Keyboard', pointer: 'Pointer', mixed: 'Mixed input', none: 'No response' }

export function taskSummary(run: TaskRun) {
  const times = run.trials.filter(r => r.target === r.response && r.ms != null).map(r => r.ms!).sort((a, b) => a - b)
  const n = times.length
  return {
    correct: n, total: run.trials.length, missed: run.trials.filter(r => !r.response).length,
    medianMs: n ? (times[Math.floor((n - 1) / 2)] + times[Math.floor(n / 2)]) / 2 : null,
  }
}

export function balancedTargets() {
  const sequence: Trial['target'][] = Array.from({ length: 12 }, (_, i) => i < 6 ? 'left' : 'right')
  for (let i = sequence.length - 1; i > 0; i--) {
    const pick = Math.floor(Math.random() * (i + 1))
    const value = sequence[i]
    sequence[i] = sequence[pick]
    sequence[pick] = value
  }
  return sequence
}

// Only an explicit report qualifies. A response, oximeter sample or task
// result is never substituted for a report. Keep independent missing spans.
export function eventIntervals(markers: Marker[], samples: Sample[]) {
  const events = markers.filter(m => m.kind !== 'review')
  const ri = events.findIndex(m => m.kind === 'recognition' || m.kind === 'prompted')
  const first = events[ri]
  const before = ri >= 0 ? events.slice(0, ri) : []
  const cue = before.slice().reverse().find(m => m.kind === 'cue')
  const priorPrompt = before.slice(cue ? before.indexOf(cue) : 0).some(m => m.kind === 'prompt')
  const report: keyof typeof reports = !first ? 'missing' :
    first.kind === 'prompted' ? 'prompted' : priorPrompt ? 'ambiguous' : 'recognition'
  const after = ri >= 0 ? events.slice(ri + 1) : []
  const next = after.findIndex(m => ['cue', 'recognition', 'prompted'].includes(m.kind ?? ''))
  const sequence = next < 0 ? after : after.slice(0, next)
  const action = sequence.find(m => m.kind === 'action')
  const complete = action && sequence.slice(sequence.indexOf(action) + 1).find(m => m.kind === 'verified')
  const gaps = assess(samples).breaks
  const clock = gaps.some(g => g.after.ts <= g.before.ts) || events.some((m, i) => i > 0 && m.ts < events[i - 1].ts)
  function span(a?: Marker, b?: Marker) {
    if (!a || !b || clock || report === 'ambiguous' || a.ts > b.ts ||
      !samples.length || a.ts < samples[0].ts || b.ts > samples.at(-1)!.ts + 3500 ||
      events.some(m => m.ts >= a.ts && m.ts <= b.ts && (m.timing === 'uncertain' || m.kind === 'override')) ||
      gaps.some(g => g.before.ts < b.ts && g.after.ts > a.ts)) return null
    return b.ts - a.ts
  }
  return { report, cueToReportMs: span(cue, first), reportToActionMs: span(first, action),
    actionToVerificationMs: span(action, complete) }
}

export function markerCsv(session: Session) {
  const utc = (ts?: number) => ts == null ? null : new Date(ts).toISOString()
  return csv([
    ['source', 'kind', 'label', 'event_utc', 'pressed_utc', 'received_utc', 'sample_utc', 'sequence', 'timing'],
    ...session.markers.map(m => [session.source, m.kind ?? 'live', m.label, utc(m.ts), utc(m.pressedAt),
      utc(m.receivedAt), utc(m.sampleAt), m.seq, m.timing ?? null]),
  ])
}

type Estimate = { index: number | null; reason: string }

// GET RUN ALL provides no step index. Only follow an uninterrupted run from
// its first row, using both the target and the two timer fields. Once lost,
// confidence cannot be recovered just by seeing a familiar target again.
export function estimateSteps(samples: Sample[], capture: CapturePlan, markers: Marker[]): Estimate[] {
  const { plan, readback } = capture
  const rows = plan ? profile(plan).rows : []
  const verified = verification(plan, readback) === 'Equivalent steps'
  const override = markers.find(m => m.kind === 'override')
  let blocked = '', step = -1
  const unknown = (reason: string) => ({ index: null, reason })
  return samples.map((s, i): Estimate => {
    const last = samples[i - 1]
    if (override && (override.seq <= s.seq || override.ts <= s.ts)) blocked = 'Manual override'
    if (s.program === 99) return unknown(blocked = 'Simulator tracking')
    if (blocked) return unknown(blocked)
    if (!verified) return unknown('Profile unverified')
    if (last && interruption(last, s)) return unknown(blocked = 'Timing break')
    if (!s.program) return unknown(step < 0 ? 'Idle' : (blocked = 'Program ended'))
    if (s.program !== plan?.slot || s.outsidePlan) return unknown(blocked = 'Program mismatch')
    const { elapsed, remaining } = s
    if (elapsed == null || remaining == null || s.target == null) return unknown(blocked = 'Missing step data')
    const change = step < 0 || !last || last.target !== s.target || elapsed < (last.elapsed ?? 0)
    if (change) {
      if (elapsed > 3 || (step >= 0 && (last.remaining ?? Infinity) > 3)) return unknown(blocked = 'Start or transition missed')
      step++
    } else if (Math.abs(elapsed - last.elapsed! - (s.ts - last.ts) / 1000) > 1.5)
      return unknown(blocked = 'Timer mismatch')
    const candidates = rows.filter(r => r.altitude === s.target && Math.abs(r.span - elapsed - remaining) <= 1)
    if (candidates.length > 1) return unknown(blocked = 'Ambiguous target')
    if (candidates[0]?.i !== step) return unknown(blocked = 'Step mismatch')
    return { index: step, reason: 'Estimated step' }
  })
}
