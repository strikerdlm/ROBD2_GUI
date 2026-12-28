import type { Session } from '../types/index.ts'
import { simulate } from './simulator.ts'

// Ephemeral examples with different marker times and a deliberate dropout.
// They never become device sessions or produce automatic backups.
export function example(second = false): Session {
  const started = Date.UTC(2026, 0, second ? 2 : 1, 10)
  const cue = second ? 306 : 284
  const samples = Array.from({ length: 301 }, (_, i) => {
    const ts = started + i * 2000
    const s = simulate(i + (second ? 42 : 1), ts)
    const time = i * 2
    const height = second ? 11750 : 12500
    const reach = second ? 222 : 196
    const descend = second ? 452 : 428
    const climb = time < reach
    const level = !climb && time < descend
    s.altitude = Math.round(height * Math.min(1, time / reach, (600 - time) / (600 - descend)))
    s.target = climb || level ? height : 0
    s.elapsed = climb ? time : level ? time - reach : time - descend
    s.remaining = (climb ? reach : level ? descend : 600) - time
    s.o2 = +(20.85 - s.altitude * .00065 + .08 * Math.sin(time / 8)).toFixed(2)
    if (!second && time >= 390 && time < 414) s.pulse = s.spo2 = null
    s.seq = i + 1
    s.raw = [s.deviceTime, s.program, s.altitude, s.target, s.o2, s.pressure, s.elapsed, s.remaining, s.spo2, s.pulse].join(',')
    return s
  })
  return {
    id: 'example-' + (second ? 'b' : 'a'), source: 'demo', name: second ? 'Demo B' : 'Demo A',
    samples, started, ended: started + 600000, status: 'complete', count: samples.length, port: null,
    markers: [
      { ts: started + cue * 1000, seq: cue / 2 + 1, kind: 'cue', label: 'Task cue' },
      { ts: started + (cue + 32) * 1000, seq: cue / 2 + 17, kind: 'response', label: 'Response marked' },
    ],
  }
}
