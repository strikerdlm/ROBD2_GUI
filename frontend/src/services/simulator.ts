import type { Sample } from '../types/index.ts'
import { clock } from './telemetry.ts'

// Deterministic synthetic telemetry for exploring the interface. Not a
// physiology model. A new simulator includes ten minutes of example history.
export function simulate(seq: number, ts: number): Sample {
  const n = seq + 39
  const wave = (period: number) => Math.sin(n / period)
  const noise = (seed: number) => Math.sin(seed * n * n)
  const round = (value: number, places = 1) => Number(value.toFixed(places))
  const step = Math.floor((seq - 1) / 180) % 4
  const elapsed = ((seq - 1) % 180) * 2
  const target = [12500, 12500, 8000, 8000][step]
  const altitude = step % 2 ? target : Math.round(target + (step === 0 ? -4500 : 4500) * (1 - elapsed / 360))
  const d = new Date(ts)
  const deviceTime = [d.getUTCMonth() + 1, d.getUTCDate(), d.getUTCFullYear() % 100]
    .map(v => String(v).padStart(2, '0')).join('-') + ' ' + clock(ts)
  const spo2 = round(95.5 + 1.25 * wave(9) + .72 * wave(3.6) + .44 * wave(1.8) + .26 * noise(7))
  const pulse = Math.round(78 + 4 * wave(7) - 2.7 * wave(3.1) + 1.9 * wave(1.4) + 1.5 * noise(4))
  const pressure = round(1.24 + 0.1 * wave(4) + .08 * wave(1.7) + .08 * noise(1), 2)
  const o2 = round(20.94 - altitude * .00065 + 0.07 * wave(5) + .06 * wave(2.1) + .04 * noise(5), 2)
  const remaining = 360 - elapsed
  const raw = [deviceTime, 3, altitude, target, o2, pressure, elapsed, remaining, spo2, pulse].join(',')
  return { seq, ts, deviceTime, program: 3, altitude, target, o2, pressure, elapsed, remaining, spo2, pulse, raw }
}

export function demoReply(sample: Sample, command: string): string {
  const replies: Record<string, string | number | null> = {
    'GET INFO': 'ROBD2 • SIMULATOR', 'GET STATUS': 0, 'GET O2 STATUS': 1,
    'GET RUN ALL': sample.raw, 'GET RUN ALT': sample.altitude, 'GET RUN FINALALT': sample.target,
    'GET RUN O2CONC': sample.o2, 'GET RUN BLPRESS': sample.pressure,
    'GET RUN SPO2': sample.spo2, 'GET RUN PULSE': sample.pulse,
    'GET RUN ELTIME': sample.elapsed, 'GET RUN REMTIME': sample.remaining,
    'GET ADC 12': 0.47,
  }
  return String(replies[command] ?? '—')
}
